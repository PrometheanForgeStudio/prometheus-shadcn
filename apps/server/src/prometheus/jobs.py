"""Background jobs for long operations (minimal stub for the assistant)."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, Field

JobStatus = Literal["running", "succeeded", "failed"]


class JobOut(BaseModel):
    id: str
    title: str = ""
    status: JobStatus = "running"
    progress: dict[str, Any] = Field(default_factory=dict)
    """Shell-style command lines this job has run (and is running)."""
    commands: list[str] = Field(default_factory=list)


SSE_HEADERS = {"Cache-Control": "no-cache", "X-Accel-Buffering": "no"}
