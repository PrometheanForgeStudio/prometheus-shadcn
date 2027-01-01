import json
import subprocess
from pathlib import Path

import pytest
from conftest import add_user
from fastapi.testclient import TestClient


def git(repo: Path, *args: str) -> None:
    who = ["-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "commit.gpgsign=false"]
    subprocess.run(["git", *who, *args], cwd=repo, check=True, capture_output=True)


def publish(repo: Path, tag: str, **manifest: object) -> None:
    repo.mkdir(exist_ok=True)
    if not (repo / ".git").exists():
        git(repo, "init", "--quiet")
    described = {"name": repo.name, "title": repo.name.title(), "version": "1.0.0", **manifest}
    (repo / "plugin.json").write_text(json.dumps(described))
    git(repo, "add", "-A")
    git(repo, "commit", "--quiet", "-m", tag)
    git(repo, "tag", tag)


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    path = tmp_path / "hello"
    publish(path, "v1", web={"script": "plugin.js"})
    return path


def inspect(client: TestClient, repo: Path, ref: str = "v1"):
    return client.post("/api/plugins/inspect", json={"address": str(repo), "ref": ref})


def add(client: TestClient, repo: Path, ref: str = "v1"):
    plan = inspect(client, repo, ref)
    assert plan.status_code == 200, plan.text
    return client.post("/api/plugins", json={"hash": plan.json()["hash"]})


def test_a_plugin_is_read_then_approved_and_removed(admin: TestClient, repo: Path) -> None:
    plan = inspect(admin, repo).json()
    assert (plan["name"], plan["version"], plan["files"]) == ("hello", "1.0.0", 1)
    assert (plan["installed_version"], plan["missing"]) == (None, [])
    assert admin.get("/api/plugins").json() == []  # looking installs nothing

    assert admin.post("/api/plugins", json={"hash": "0" * 64}).status_code == 409
    assert admin.post("/api/plugins", json={"hash": plan["hash"]}).status_code == 204
    [installed] = admin.get("/api/plugins").json()
    assert (installed["state"], installed["ref"], installed["commit"]) == (
        "approved",
        "v1",
        plan["commit"],
    )

    assert admin.delete("/api/plugins/hello").status_code == 204
    assert admin.get("/api/plugins").json() == []
    actions = [entry["action"] for entry in admin.get("/api/audit").json()]
    assert {"plugins.install", "plugins.remove"} <= set(actions)


def test_changed_files_are_off_until_approved_again(
    admin: TestClient, repo: Path, tmp_path: Path
) -> None:
    add(admin, repo)
    (tmp_path / "data" / "plugins" / "hello" / "extra.py").write_text("print('new')")
    [changed] = admin.get("/api/plugins").json()
    assert changed["state"] == "changed"
    url = "/api/plugins/hello/approve"
    assert admin.post(url, json={"hash": "0" * 64}).status_code == 409
    assert admin.post(url, json={"hash": changed["hash"]}).status_code == 204
    assert admin.get("/api/plugins").json()[0]["state"] == "approved"


def test_only_a_tag_or_a_commit_is_taken(admin: TestClient, repo: Path) -> None:
    branch = subprocess.run(
        ["git", "branch", "--show-current"], cwd=repo, capture_output=True, text=True
    ).stdout.strip()
    for ref in (branch, "v9", "-x"):
        assert inspect(admin, repo, ref).status_code == 409, ref
    address = {"address": "ext::sh -c id", "ref": "v1"}
    assert admin.post("/api/plugins/inspect", json=address).status_code == 409


def test_what_it_needs_comes_first(admin: TestClient, repo: Path, tmp_path: Path) -> None:
    game = tmp_path / "game"
    publish(game, "v1", requires=[{"name": "hello", "version": "1.1.0"}])
    assert inspect(admin, game).json()["missing"][0]["name"] == "hello"
    assert add(admin, game).status_code == 409
    add(admin, repo)
    assert add(admin, game).status_code == 409  # 1.0.0 is older than it asks for
    publish(repo, "v2", version="1.2.0")
    assert add(admin, repo, "v2").status_code == 204
    assert add(admin, game).status_code == 204
    refused = admin.delete("/api/plugins/hello")
    assert (refused.status_code, refused.json()["detail"]) == (409, "Game needs it")


def test_a_bad_manifest_says_why(admin: TestClient, tmp_path: Path) -> None:
    for name, extra, word in (("new", {"sdk": 2}, "SDK"), ("bad", {"version": "one"}, "version")):
        publish(tmp_path / name, "v1", **extra)
        answer = inspect(admin, tmp_path / name)
        assert answer.status_code == 409 and word in answer.json()["detail"]


def test_only_a_signed_in_admin(admin: TestClient, repo: Path) -> None:
    alice = add_user(admin, "alice")
    assert alice.get("/api/plugins").status_code == 403
    assert inspect(alice, repo).status_code == 403
