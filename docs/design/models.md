# Database models

Source of truth: `apps/server/src/prometheus/db/models.py`. Every change here needs an
Alembic migration in `apps/server/src/prometheus/db/migrations/versions/`; `tests/test_db.py`
fails if models and migrations drift apart.

## Tables

| Table | Model | Purpose |
|---|---|---|
| `users` | `User` | Account; first account created is admin. |
| `sessions` | `AuthSession` | Signed-in browser; only SHA-256 of cookie token stored. |
| `settings` | `Setting` | Account-scoped or host-wide preferences, keyed per key (+ user). |
| `ai_providers` | `AiProvider` | AI provider the assistant can use (server-wide). |
| `ai_conversations` | `AiConversation` | Assistant chat; `history` is conversation as JSON. |
| `ai_integrations` | `AiIntegration` | Hosted tool integration the assistant can call. |
| `audit_log` | `AuditEntry` | Append-only record of who did what to the host. |
| `models_dev_cache` | `ModelsDevCache` | Cached provider/model data from models.dev. |
| `apps` | `App` | An app managed by this server (compose project). |

## Notes

- `AiConversation.history` is the model's (compacted) view; `transcript` holds every message
  as the admin saw it once compaction shortened `history`. `transcript` is `None` while the two
  are the same.
- `AuditEntry` is never edited, only appended.
- `ModelsDevCache.expires_at` is indexed for expiry lookups.
- Timestamps are timezone-aware UTC (`DateTime(timezone=True)`).
- Secret fields (`AiProvider.secrets`, `AiIntegration.secrets`) store JSON encrypted with
  `prometheus.crypto.SecretBox`.
