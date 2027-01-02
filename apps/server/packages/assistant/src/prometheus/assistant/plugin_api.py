"""What a plugin's server code may use of the assistant. With `prometheus.plugin_api`."""

from __future__ import annotations

from sqlmodel import Session

from prometheus.api.ai_settings import load_ai_settings
from prometheus.assistant.knowledge import read_skill_file, skill_folders
from prometheus.assistant.skill_jobs import passed_over, unlisted

__all__ = ["disabled_skills", "passed_over", "read_skill_file", "skill_folders", "unlisted"]


def disabled_skills(db: Session) -> list[str]:
    """The skills the admin has switched off."""
    return list(load_ai_settings(db).disabled_skills)
