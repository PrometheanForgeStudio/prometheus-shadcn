"""The capability manifest: what this host can do, as reported to the UI and assistant."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, computed_field

OsName = Literal["linux", "darwin", "windows"]

Status = Literal["ready", "stopped", "missing", "unsupported", "needs_privilege"]
Action = Literal["start", "setup"]


class Capability(BaseModel):
    id: str
    label: str
    status: Status
    provider: str | None = None
    detail: str | None = None
    endpoint: str | None = None
    actions: list[Action] = []
    elevation: Literal["password", "system"] | None = None

    @computed_field
    @property
    def available(self) -> bool:
        return self.status == "ready"


class CapabilityManifest(BaseModel):
    os: OsName
    os_version: str
    arch: str
    detected_at: datetime
    capabilities: list[Capability]

    def get(self, capability_id: str) -> Capability | None:
        return next((c for c in self.capabilities if c.id == capability_id), None)
