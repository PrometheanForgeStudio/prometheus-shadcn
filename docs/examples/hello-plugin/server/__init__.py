"""The example's server part: a route that remembers how often it was asked."""

from prometheus.plugin_api import Authed, ServerPlugin


def register(plugin: ServerPlugin) -> None:
    @plugin.router.post("/greet")  # POST /api/plugins/hello/greet
    def greet(user: Authed) -> dict:
        file = plugin.data_dir / "greetings"
        times = int(file.read_text()) + 1 if file.exists() else 1
        file.write_text(str(times))
        return {"name": user.user.username, "times": times}
