"""The app's fixtures and test helpers. `conftest.py` takes them for the app's own tests, and a
plugin in the repository takes them the same way: `from app_fixtures import *  # noqa: F403`."""

import shutil
from pathlib import Path

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pydantic_ai import Tool

from prometheus import features, plugins
from prometheus.config import Settings
from prometheus.identity import APP
from prometheus.main import create_app

ADMIN = {"username": "admin", "password": "correct horse battery"}

__all__ = [
    "ADMIN",
    "add_user",
    "admin",
    "anon",
    "app",
    "default_data_dir",
    "deferred_tool",
    "say",
    "shipped_plugins",
    "user_id",
]


@pytest.fixture(autouse=True)
def default_data_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    """Whatever ignores the settings it is given lands here, never in real data."""
    path = tmp_path / "default-data"
    monkeypatch.setenv(f"{APP.env_prefix}DATA_DIR", str(path))
    return path


@pytest.fixture(scope="session")
def shipped_plugins(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """What app.json ships, fetched once for all the tests."""
    path = tmp_path_factory.mktemp("shipped-plugins")
    failed = plugins.bundled(path, APP.plugins)
    assert not failed, failed
    return path


@pytest.fixture
def app(tmp_path: Path, shipped_plugins: Path) -> FastAPI:
    shutil.copytree(shipped_plugins, tmp_path / "data", dirs_exist_ok=True)
    # Every feature's code is tested, whatever this app turns on.
    return create_app(Settings(data_dir=tmp_path / "data"), enabled=features.available())


@pytest.fixture
def anon(app: FastAPI):
    with TestClient(app) as client:
        yield client


@pytest.fixture
def admin(anon: TestClient) -> TestClient:
    """Signed in as the first admin, sending the CSRF header on every request."""
    res = anon.post("/api/auth/setup", json=ADMIN)
    assert res.status_code == 201, res.text
    anon.headers["X-CSRF-Token"] = res.json()["csrf_token"]
    return anon


def say(client: TestClient, url: str, **kwargs):
    """Posts to a chat and returns the reply's event stream, or the refusal."""
    res = client.post(url, **kwargs)
    if res.status_code != 202:
        return res
    return client.get(url.rsplit("/", 1)[0] + "/events")


def add_user(admin: TestClient, name: str = "alice", is_admin: bool = False) -> TestClient:
    """Create an account and return a client signed in as it."""
    password = "another long password"
    body = {"username": name, "password": password, "is_admin": is_admin}
    res = admin.post("/api/users", json=body)
    assert res.status_code == 201, res.text
    client = TestClient(admin.app)
    res = client.post("/api/auth/login", json={"username": name, "password": password})
    assert res.status_code == 200, res.text
    client.headers["X-CSRF-Token"] = res.json()["csrf_token"]
    return client


def user_id(admin: TestClient, name: str) -> int:
    return next(u["id"] for u in admin.get("/api/users").json() if u["username"] == name)


def deferred_tool() -> Tool:
    """Stands in for a tool an agent loads only when it looks for it."""

    def weigh_anchor() -> str:
        """Weigh the anchor."""
        return "Fine."

    return Tool(weigh_anchor, defer_loading=True)
