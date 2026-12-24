"""Container runtime stub."""

from typing import Any


class Runtime:
    """A container engine connection (stub)."""

    def command(self, *args: str) -> list[str]:
        return list(args)


class RuntimeUnavailableError(RuntimeError):
    """The container engine is not available."""


def runtime_from(*_args: Any, **_kwargs: Any) -> Runtime:
    """Build a Runtime from settings (stub)."""
    return Runtime()


class ContainerError(RuntimeError):
    """A container operation failed."""

