"""File path helpers stub."""

from pathlib import Path


class FileError(Exception):
    """A file operation failed."""


def resolve(root: Path, path: str) -> Path:
    """Resolve `path` inside `root` (stub: returns root/path)."""
    return root / path


def root_of(path: str) -> str:
    """The location id for `path` (stub: whole string)."""
    return path

