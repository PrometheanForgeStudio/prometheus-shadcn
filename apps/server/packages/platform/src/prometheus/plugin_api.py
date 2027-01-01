"""What a plugin's server code builds with. Import from here, not from the app's internals.

    from prometheus.plugin_api import AdminUser, ServerPlugin

    def register(plugin: ServerPlugin) -> None:
        @plugin.router.get("/hello")
        def hello() -> str:
            return "hello"

Every route needs a signed-in person, and every write their CSRF token. Ask for more with
`AdminUser`. A change that breaks plugins raises `prometheus.plugins.SDK`.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import Path

from fastapi import APIRouter

from prometheus.auth.deps import AdminUser, Authed, CurrentUser, DbSession, SettingsStore

__all__ = ["AdminUser", "Authed", "CurrentUser", "DbSession", "ServerPlugin", "SettingsStore"]


@dataclass
class ServerPlugin:
    """What `register` is given."""

    name: str
    data_dir: Path
    """The plugin's own folder for what it saves. It stays when the plugin is removed."""
    router: APIRouter = field(default_factory=APIRouter)
    """Served under /api/plugins/<name>/."""
