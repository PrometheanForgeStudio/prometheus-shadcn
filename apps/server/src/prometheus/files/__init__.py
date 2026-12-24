"""File locations for the assistant (minimal stub)."""

from typing import Any

MAX_TEXT = 20_000


class OnConflict(str):
    """How to handle an existing file when writing one."""


class locations:
    """The folders the assistant can browse (stub: none configured)."""

    @staticmethod
    def all() -> list[dict[str, Any]]:
        return []
