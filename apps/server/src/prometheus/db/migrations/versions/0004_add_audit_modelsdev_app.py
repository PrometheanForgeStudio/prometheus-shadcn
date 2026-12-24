"""Add audit_log, models_dev_cache, apps tables.

Revision ID: 0004_add_audit_modelsdev_app
Revises: 0003_add_ai_integrations
Create Date: 2026-12-22
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "0004_add_audit_modelsdev_app"
down_revision = "0003_add_ai_integrations"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("ai_conversations", sa.Column("transcript", sa.String(), nullable=True))
    op.create_table(
        "audit_log",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("at", sa.DateTime(timezone=True), nullable=False, index=True),
        sa.Column("username", sa.String(length=64), nullable=False),
        sa.Column("action", sa.String(length=64), nullable=False, index=True),
        sa.Column("target", sa.String(length=255), nullable=True),
        sa.Column("detail", sa.String(), nullable=True),
    )
    op.create_table(
        "models_dev_cache",
        sa.Column("provider_id", sa.String(length=64), primary_key=True),
        sa.Column("name", sa.String(length=128), nullable=False),
        sa.Column("api_url", sa.String(length=512), nullable=True),
        sa.Column("npm_package", sa.String(length=128), nullable=True),
        sa.Column("doc_url", sa.String(length=512), nullable=True),
        sa.Column("env_vars", sa.JSON(), nullable=False),
        sa.Column("models", sa.JSON(), nullable=False),
        sa.Column("model_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("is_openai_compatible", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("fetched_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False, index=True),
    )
    op.create_table(
        "apps",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("name", sa.String(length=63), nullable=False, unique=True, index=True),
        sa.Column("source", sa.String(length=16), nullable=False, server_default="compose"),
    )


def downgrade() -> None:
    op.drop_column("ai_conversations", "transcript")
    op.drop_table("apps")
    op.drop_table("models_dev_cache")
    op.drop_table("audit_log")
