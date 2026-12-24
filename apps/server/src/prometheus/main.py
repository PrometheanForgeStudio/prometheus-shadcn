"""FastAPI application: the Prometheus API under /api."""

from __future__ import annotations

import contextlib
import logging
from collections.abc import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from prometheus import __version__
from prometheus import crypto
from prometheus.api import ai, auth
from prometheus.api.assistant_lazy import LazyAssistantRouter
from prometheus.api.settings import router as settings_router
from prometheus.api.update import router as update_router
from prometheus.auth.deps import AdminUser, require_admin, require_user
from prometheus.config import Settings as SettingsConfig
from prometheus.db import create_database
from prometheus.settings_file import SettingsFile

log = logging.getLogger(__name__)


@contextlib.asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    app.state.login_throttle = LoginThrottle()
    yield


def create_app(settings: SettingsConfig | None = None) -> FastAPI:
    config = settings or SettingsConfig()

    app = FastAPI(
        title="Prometheus",
        version=__version__,
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    db = create_database(config)
    db.migrate()

    app.state.settings = config
    app.state.db = db
    app.state.settings_file = SettingsFile.load(config.data_dir / "prometheus.json")
    app.state.secret_box = crypto.SecretBox(config.data_dir)
    from prometheus.assistant.providers import ModelCache

    app.state.model_cache = ModelCache()
    from prometheus.assistant.turns import Turns

    app.state.assistant_turns = Turns()

    # Public: setup, login, status, logout.
    app.include_router(auth.router, prefix="/api")
    # Requires a signed-in session.
    app.include_router(settings_router, prefix="/api", dependencies=[require_user])
    app.include_router(update_router, prefix="/api", dependencies=[require_user])
    # Conversations require a session; providers are admin only.
    app.include_router(ai.router, prefix="/api", dependencies=[require_user])
    # The AI assistant (admin only; lazy-loaded on first request).
    lazy_assistant = LazyAssistantRouter(app)
    from fastapi import APIRouter

    assistant_router = APIRouter(prefix="/api/assistant")
    for route in lazy_assistant.routes:
        assistant_router.add_api_route(
            route.path,
            route.endpoint,
            methods=route.methods,
            name=route.name,
            include_in_schema=route.include_in_schema,
            status_code=route.status_code,
            response_model=route.response_model,
            dependencies=route.dependencies,
        )
    app.include_router(assistant_router, dependencies=[require_user])
    app.mount("/api/assistant", lazy_assistant)

    return app
