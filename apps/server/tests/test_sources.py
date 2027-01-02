import json
import subprocess
from pathlib import Path

import pytest

from prometheus import plugins, sources


def git(repo: Path, *args: str) -> str:
    who = ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false"]
    done = subprocess.run(["git", *who, *args], cwd=repo, check=True, capture_output=True)
    return done.stdout.decode()


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    """One repository with two plugins and a file that is neither's."""
    path = tmp_path / "many"
    for name in ("script", "comics"):
        folder = path / "plugins" / name
        folder.mkdir(parents=True)
        manifest = {"name": name, "title": name.title(), "version": "1.0.0"}
        (folder / "plugin.json").write_text(json.dumps(manifest))
    (path / "big.txt").write_text("not a plugin's")
    git(path, "init", "--quiet")
    git(path, "config", "uploadpack.allowFilter", "true")  # as GitHub does
    git(path, "add", "-A")
    git(path, "commit", "--quiet", "-m", "v1")
    git(path, "tag", "v1")
    return path


def files(root: Path) -> list[str]:
    return sorted(p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file())


def test_only_the_folder_is_taken(repo: Path, tmp_path: Path) -> None:
    into = tmp_path / "files"
    commit, ref = sources.fetch(f"{repo}#plugins/script", "v1", into)
    assert (commit, ref) == (git(repo, "rev-parse", "v1").strip(), "v1")
    assert files(into) == ["plugin.json"]
    assert not (tmp_path / "files.repo").exists()


def test_other_files_are_not_downloaded(
    repo: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(sources, "remove", lambda path: None)  # keeps the clone to look at
    sources.fetch(f"{repo.as_uri()}#plugins/script", "v1", tmp_path / "files")
    held = git(tmp_path / "files.repo", "cat-file", "--batch-all-objects", "--batch-check")
    assert sum(" blob " in line for line in held.splitlines()) == 1


def test_a_branch_and_a_commit_work(repo: Path, tmp_path: Path) -> None:
    commit = git(repo, "rev-parse", "HEAD").strip()
    address = f"{repo}#plugins/comics/"
    assert sources.fetch(address, commit, tmp_path / "a")[0] == commit
    (tmp_path / "b").mkdir()  # an empty folder may be there already
    branch = git(repo, "branch", "--show-current").strip()
    assert sources.fetch(address, "", tmp_path / "b", branches=True) == (commit, branch)
    assert files(tmp_path / "b") == ["plugin.json"]
    assert sources.latest(address, "v1", tmp_path) == (commit, "v1")


@pytest.mark.parametrize("folder", ["", "nowhere", "big.txt", "../x", "/plugins", "plugins/./x"])
def test_what_is_not_a_folder_of_it_is_refused(repo: Path, tmp_path: Path, folder: str) -> None:
    with pytest.raises(sources.SourceError):
        sources.fetch(f"{repo}#{folder}", "v1", tmp_path / "files")


def test_a_repository_with_a_hash_in_its_path(repo: Path) -> None:
    named = repo.rename(repo.parent / "c#")
    assert sources.split(str(named)) == (str(named), "")


def test_each_plugin_of_a_repository_installs_by_itself(repo: Path, tmp_path: Path) -> None:
    data = tmp_path / "data"
    for name in ("script", "comics"):
        plan = plugins.inspect(data, f"{repo}#plugins/{name}", "v1")
        assert (plan.name, plan.files) == (name, 1)
        assert plugins.install(data, plan.hash) == [name]
    assert sorted(p.name for p in plugins.installed(data)) == ["comics", "script"]


def test_a_version_tag_follows_only_its_own_plugin(repo: Path, tmp_path: Path) -> None:
    for tag in ("script-v1.0.0", "script-v1.1.0", "comics-v2.0.0", "v3.0.0"):
        git(repo, "commit", "--quiet", "--allow-empty", "-m", tag)
        git(repo, "tag", tag)
    address = f"{repo}#plugins/script"
    assert sources.latest(address, "script-v1.0.0", tmp_path)[1] == "script-v1.1.0"
    assert sources.latest(str(repo), "v1", tmp_path)[1] == "v1"
    assert sources.latest(str(repo), "v3.0.0", tmp_path)[1] == "v3.0.0"


def test_a_folder_plugin_is_required_by_its_own_tag(repo: Path, tmp_path: Path) -> None:
    need = {"name": "script", "version": "1.0.0", "address": f"{repo}#plugins/script"}
    manifest = {"name": "comics", "title": "Comics", "version": "1.0.0", "requires": [need]}
    (repo / "plugins" / "comics" / "plugin.json").write_text(json.dumps(manifest))
    git(repo, "add", "-A")
    git(repo, "commit", "--quiet", "-m", "needs script")
    git(repo, "tag", "comics-v1.0.0")
    git(repo, "tag", "script-v1.0.0")
    plan = plugins.inspect(tmp_path / "data", f"{repo}#plugins/comics", "comics-v1.0.0")
    assert [(p.name, p.ref) for p in plan.also] == [("script", "script-v1.0.0")]
