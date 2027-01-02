"""An app's own MCP server is started with the arguments the app gave."""

import asyncio

from prometheus.assistant import integrations
from prometheus.tooling import LocalMcp


def test_the_assistant_starts_the_server_with_its_arguments(monkeypatch) -> None:
    given: list = []

    def transport(command, args, **kwargs):
        given.append((command, args))
        raise OSError("not a real server")

    monkeypatch.setattr(integrations, "StdioTransport", transport)
    server = LocalMcp("draw", "/x/draw", ("run",), args=("mcp", "--allow", "/y"))
    ready, failed = asyncio.run(integrations.local_toolsets([server]))
    assert (ready, failed) == ([], ["draw"])
    assert given == [("/x/draw", ["mcp", "--allow", "/y"])]
