"""Host-wide settings file for the AI settings section.

Provides a minimal `SettingsFile` interface so `prometheus.assistant.settings`
can read and persist the `ai` section without pulling in Athena's full
settings-file machinery.
"""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any, TypeVar

from pydantic import BaseModel

log = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)


class SettingsFile:
    """A JSON settings file with typed sections."""

    def __init__(self, path: Path, data: dict[str, Any] | None = None) -> None:
        self.path = path
        self._data: dict[str, Any] = dict(data or {})

    @classmethod
    def load(cls, path: Path) -> "SettingsFile":
        if path.is_file():
            try:
                data = json.loads(path.read_text())
            except (OSError, ValueError) as exc:
                log.warning("Can't read settings file %s: %s", path, exc)
                data = {}
        else:
            data = {}
        return cls(path, data)

    def section(self, key: str) -> dict[str, Any]:
        """Return the stored section as a plain dict (may be empty)."""
        return dict(self._data.get(key) or {})

    def save(self, key: str, value: Any) -> None:
        """Persist a section (a pydantic model or dict) under `key`."""
        if isinstance(value, BaseModel):
            self._data[key] = value.model_dump()
        else:
            self._data[key] = dict(value)
        try:
            self.path.parent.mkdir(parents=True, exist_ok=True)
            self.path.write_text(json.dumps(self._data, indent=2) + "\n")
        except OSError as exc:
            log.warning("Can't write settings file %s: %s", self.path, exc)
