"""docs/PLUGIN_STANDARD.md: the layout it says, and that the app loads it."""

import json
import shutil
from pathlib import Path

import pytest

from prometheus import plugin_check, plugin_paths
from prometheus.cli import main

EXAMPLE = Path(__file__).resolve().parents[3] / "docs/examples/hello-plugin"


@pytest.fixture
def plugin(tmp_path: Path) -> Path:
    """The example, with its web code as if built."""
    folder = tmp_path / "hello"
    shutil.copytree(EXAMPLE, folder, ignore=shutil.ignore_patterns("__pycache__", "dist"))
    (folder / "web/dist").mkdir()
    for name in ("index.js", "index.css"):
        (folder / "web/dist" / name).write_text("")
    return folder


def test_the_example_follows_the_standard_and_loads(plugin: Path) -> None:
    (plugin / "tests").mkdir()
    (plugin / "tests/__init__.py").write_text("")
    assert plugin_check.layout(plugin) == []
    assert plugin_check.load([plugin]) == []
    assert main(["check-plugin", str(plugin)]) == 0


def test_the_flat_layout_loads_but_is_refused(
    plugin: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    (plugin / "server/hello_server").rename(plugin / "hello_server")
    (plugin / "server").rmdir()
    assert plugin_check.load([plugin]) == []
    assert main(["check-plugin", str(plugin)]) == 1
    assert "hello_server is not in server/" in capsys.readouterr().err


def test_names_files_and_versions_are_held_to(plugin: Path) -> None:
    (plugin / "LICENSE").unlink()
    manifest = json.loads((plugin / "plugin.json").read_text())
    manifest["version"] = "1.0.1"
    manifest["server"]["package"] = "helpers"
    (plugin / "server/hello_server").rename(plugin / "server/helpers")
    (plugin / "plugin.json").write_text(json.dumps(manifest))
    assert plugin_check.layout(plugin) == [
        "There is no LICENSE",
        "CHANGELOG.md has no heading for 1.0.1",
        "server.package is helpers, not hello_server",
        "helpers: a package's name starts with hello",
    ]


def test_another_process_finds_packages_in_server(plugin: Path, tmp_path: Path) -> None:
    assert plugin_paths.folders(plugin, tmp_path, "hello") == [str(plugin / "server")]
