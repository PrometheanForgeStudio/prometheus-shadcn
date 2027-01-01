"""Installing and approving plugins (admins only). See prometheus.plugins."""

from __future__ import annotations

from collections.abc import Callable
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, status
from pydantic import BaseModel, Field

from prometheus import audit, plugins
from prometheus.auth.deps import AdminUser, CurrentUser, DbSession, SettingsStore

router = APIRouter(prefix="/plugins", tags=["plugins"])

PluginName = Annotated[str, Path(pattern=plugins.NAME)]


def person(user: AdminUser) -> CurrentUser:
    """Approval is a person's to give: an access token, as an agent holds, is not enough."""
    if not user.session.token_hash:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Sign in to the app to change plugins")
    return user


Person = Annotated[CurrentUser, Depends(person)]


class PluginSource(BaseModel):
    address: str = Field(min_length=1, max_length=2000)
    ref: str = Field(min_length=1, max_length=200)


class PluginApproval(BaseModel):
    hash: str = Field(pattern=r"^[0-9a-f]{64}$")


def _try[T](change: Callable[[], T]) -> T:
    try:
        return change()
    except plugins.PluginError as exc:
        raise HTTPException(status.HTTP_409_CONFLICT, str(exc)) from exc


@router.get("", operation_id="listPlugins")
def list_plugins(_user: AdminUser, config: SettingsStore) -> list[plugins.InstalledPlugin]:
    return plugins.installed(config.data_dir)


@router.post("/inspect", operation_id="inspectPlugin")
def inspect_plugin(
    source: PluginSource, _user: Person, config: SettingsStore
) -> plugins.PluginPlan:
    """Fetches a plugin to one side, to be read before it is approved."""
    return _try(lambda: plugins.inspect(config.data_dir, source.address.strip(), source.ref))


@router.post("", operation_id="installPlugin", status_code=status.HTTP_204_NO_CONTENT)
def install_plugin(
    body: PluginApproval, user: Person, db: DbSession, config: SettingsStore
) -> None:
    name = _try(lambda: plugins.install(config.data_dir, body.hash))
    audit.record(db, user.user.username, "plugins.install", name)


@router.post(
    "/{name}/approve", operation_id="approvePlugin", status_code=status.HTTP_204_NO_CONTENT
)
def approve_plugin(
    name: PluginName,
    body: PluginApproval,
    user: Person,
    db: DbSession,
    config: SettingsStore,
) -> None:
    _try(lambda: plugins.approve(config.data_dir, name, body.hash))
    audit.record(db, user.user.username, "plugins.approve", name)


@router.delete("/{name}", operation_id="removePlugin", status_code=status.HTTP_204_NO_CONTENT)
def remove_plugin(name: PluginName, user: Person, db: DbSession, config: SettingsStore) -> None:
    _try(lambda: plugins.remove(config.data_dir, name))
    audit.record(db, user.user.username, "plugins.remove", name)
