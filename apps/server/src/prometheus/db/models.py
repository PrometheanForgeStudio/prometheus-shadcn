"""Database tables. Every change here needs an Alembic migration in db/migrations/versions;
tests/test_db.py fails if the models and migrations drift apart."""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import DateTime, JSON
from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    return datetime.now(UTC)


class User(SQLModel, table=True):
    """An account. First account created is an admin."""

    __tablename__ = "users"

    id: int | None = Field(default=None, primary_key=True)
    username: str = Field(unique=True, index=True, max_length=64)
    password_hash: str
    is_admin: bool = True
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime(timezone=True))
    theme: str | None = None
    """UI theme id (light/dark/system or a named theme)."""
    language: str | None = None
    """UI language tag (e.g. "en", "de-DE")."""
    appearance: str | None = None
    """Per-user appearance settings as JSON (mode, base color, theme, fonts, …)."""


class AuthSession(SQLModel, table=True):
    """A signed-in browser. Only a SHA-256 of the cookie token is stored."""

    __tablename__ = "sessions"

    id: int | None = Field(default=None, primary_key=True)
    token_hash: str = Field(unique=True, index=True, max_length=64)
    user_id: int = Field(foreign_key="users.id", index=True, ondelete="CASCADE")
    csrf_token: str = Field(max_length=64)
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime(timezone=True))
    expires_at: datetime = Field(sa_type=DateTime(timezone=True))


class Setting(SQLModel, table=True):
    """Account-scoped or host-wide preferences, keyed per key (+ user)."""

    __tablename__ = "settings"

    key: str = Field(primary_key=True, max_length=64)
    value: str
    user_id: int | None = Field(foreign_key="users.id", index=True, ondelete="CASCADE")


class AiProvider(SQLModel, table=True):
    """An AI provider the assistant can use (server-wide)."""

    __tablename__ = "ai_providers"

    id: str = Field(primary_key=True, max_length=32)
    kind: str = Field(max_length=32)
    """Provider id, e.g. "anthropic", "openai", "ollama"."""
    name: str = Field(max_length=64)
    config: str = "{}"
    """Non-secret settings as JSON, e.g. {"base_url": "…"}."""
    secrets: str | None = None
    """Secret settings (API keys) as JSON, encrypted with prometheus.crypto.SecretBox."""
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime(timezone=True))


class AiConversation(SQLModel, table=True):
    """An assistant chat. `history` is the conversation as JSON."""

    __tablename__ = "ai_conversations"

    id: str = Field(primary_key=True, max_length=32)
    user_id: int = Field(foreign_key="users.id", index=True, ondelete="CASCADE")
    title: str = Field(default="New chat", max_length=200)
    provider_id: str | None = Field(default=None, max_length=32)
    model: str | None = Field(default=None, max_length=255)
    history: str | None = None
    transcript: str | None = None
    """Every message as the admin saw it, once compaction has shortened `history`
    (the model's view). None while the two are the same."""
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime(timezone=True))
    updated_at: datetime = Field(
        default_factory=utcnow,
        sa_type=DateTime(timezone=True),
        index=True,
    )


class AiIntegration(SQLModel, table=True):
    """A hosted tool integration the assistant can call (server-wide)."""

    __tablename__ = "ai_integrations"

    id: str = Field(primary_key=True, max_length=32)
    kind: str = Field(max_length=32)
    """Integration kind id, e.g. "mcp-filesystem"."""
    name: str = Field(max_length=64)
    transport: str = Field(default="{}")
    """JSON transport config: {"type": "stdio"|"http", "command": "…", "url": "…"}."""
    token_env: str | None = None
    """Env var name the integration reads its token from (stdio)."""
    token_header: str | None = None
    """HTTP header name the integration sends its token in (http)."""
    secrets: str | None = None
    """Secret token (API key) as JSON, encrypted with prometheus.crypto.SecretBox."""
    created_at: datetime = Field(default_factory=utcnow, sa_type=DateTime(timezone=True))


class AuditEntry(SQLModel, table=True):
    """Who did what to the host (docs/design/security.md). Never edited, only appended."""

    __tablename__ = "audit_log"

    id: int | None = Field(default=None, primary_key=True)
    at: datetime = Field(default_factory=utcnow, sa_type=DateTime(timezone=True), index=True)
    username: str = Field(max_length=64)
    action: str = Field(max_length=64, index=True)
    """Dotted verb, e.g. "container.stop", "runtime.start"."""
    target: str | None = Field(default=None, max_length=255)
    detail: str | None = None


class ModelsDevCache(SQLModel, table=True):
    """Cached provider and model data from models.dev (docs/design/assistant.md)."""

    __tablename__ = "models_dev_cache"

    provider_id: str = Field(primary_key=True, max_length=64)
    """Provider ID from models.dev."""
    name: str = Field(max_length=128)
    """Provider display name."""
    api_url: str | None = Field(default=None, max_length=512)
    """Provider's API endpoint if OpenAI-compatible."""
    npm_package: str | None = Field(default=None, max_length=128)
    """NPM package for AI SDK."""
    doc_url: str | None = Field(default=None, max_length=512)
    """Documentation URL."""
    env_vars: list = Field(default=[], sa_type=JSON)
    """Required environment variables as JSON array."""
    models: dict = Field(default={}, sa_type=JSON)
    """Model data as JSON object (id -> model info)."""
    model_count: int = 0
    """Number of models."""
    is_openai_compatible: bool = False
    """Whether provider uses OpenAI-compatible API."""
    fetched_at: datetime = Field(default_factory=utcnow, sa_type=DateTime(timezone=True))
    """When this data was fetched from models.dev."""
    expires_at: datetime = Field(sa_type=DateTime(timezone=True), index=True)
    """When this cache entry expires."""


class App(SQLModel, table=True):
    """An app managed by this server: a compose project."""

    __tablename__ = "apps"

    id: int | None = Field(default=None, primary_key=True)
    name: str = Field(unique=True, index=True, max_length=63)
    """Compose project name: lowercase letters, digits, dash and underscore."""
    source: str = Field(default="compose", max_length=16)
