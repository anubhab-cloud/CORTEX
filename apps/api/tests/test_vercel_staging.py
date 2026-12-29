from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import PostgresDsn, ValidationError
from sqlalchemy import text

from app.core import Settings
from app.database import pool
from app.initialize_staging import validate_target
from app.main import app, settings

origin = "https://cortex-staging.example.test"
dsn = "postgresql://fixture@db.example.test/cortex_staging?sslmode=require"


def hosted(**overrides: object) -> Settings:
    values: dict[str, object] = {
        "app_env": "production",
        "vercel": True,
        "vercel_env": "production",
        "database_url": dsn,
        "cors_allowed_origins": origin,
        "db_pool_size": 2,
        "db_max_overflow": 0,
        "db_connect_timeout": 10,
    }
    values.update(overrides)
    return Settings.model_validate(values)


def test_integration_dsn_normalized_only_when_hosted() -> None:
    cfg = hosted()
    assert cfg.database_url is not None
    assert cfg.database_url.scheme == "postgresql+psycopg"
    assert dict(cfg.database_url.query_params())["sslmode"] == "require"
    with pytest.raises(ValidationError, match="Use postgresql"):
        Settings.model_validate({"database_url": dsn, "vercel": False})


@pytest.mark.parametrize(
    "override",
    [
        {"app_env": "development"},
        {"database_url": None},
        {"database_url": "postgresql://fixture@db.example.test/cortex_staging"},
        {"cors_allowed_origins": "http://localhost:3000"},
        {"db_pool_size": 5},
        {"chat_webhook_enabled": True},
        {"ai_enabled": True},
        {"live_enabled": True},
        {"vision_enabled": True},
    ],
)
def test_vercel_staging_configuration_fails_closed(override: dict[str, object]) -> None:
    with pytest.raises(ValidationError):
        hosted(**override)


def test_staging_init_requires_matching_direct_isolated_database() -> None:
    cfg = hosted().model_copy(update={"vercel": False})
    validate_target(cfg, "db.example.test", "cortex_staging")
    with pytest.raises(ValueError):
        validate_target(cfg, "different.example.test", "cortex_staging")
    with pytest.raises(ValueError):
        validate_target(cfg, "db.example.test", "production")
    with pytest.raises(ValueError):
        validate_target(hosted(), "db.example.test", "cortex_staging")
    with pytest.raises(ValueError):
        validate_target(
            cfg.model_copy(
                update={
                    "database_url": PostgresDsn(
                        "postgresql+psycopg://fixture@db-pooler.example.test/cortex_staging?sslmode=require"
                    )
                }
            ),
            "db-pooler.example.test",
            "cortex_staging",
        )


@pytest.mark.skipif(not settings.database_url, reason="Real PostgreSQL required")
def test_pooled_transaction_timeout() -> None:
    # Use only the disposable test connection while exercising the hosted
    # pool implementation (TLS/remote host validation tested separately).
    cfg = settings.model_copy(update={"vercel": True, "vercel_env": "production"})
    engine = pool(cfg)
    assert engine is not None
    try:
        for _ in range(2):
            with engine.begin() as db:
                assert db.scalar(text("SHOW statement_timeout")) == "2s"
    finally:
        engine.dispose()


@pytest.mark.skipif(not settings.database_url, reason="Real PostgreSQL required")
def test_same_origin_secure_session_and_csrf(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "app_env", "production")
    monkeypatch.setattr(settings, "cors_allowed_origins", origin)
    with TestClient(
        app, base_url=origin, headers={"X-Cortex": "web", "Origin": origin}
    ) as client:
        email = f"{uuid4()}@example.test"
        creds = {"email": email, "password": uuid4().hex}
        try:
            assert (
                client.post(
                    "/api/v1/auth/register",
                    json=creds,
                    headers={"Origin": "https://untrusted.example.test"},
                ).status_code
                == 403
            )
            created = client.post("/api/v1/auth/register", json=creds)
            assert created.status_code == 201
            cookie = created.headers["set-cookie"].lower()
            assert "secure" in cookie and "httponly" in cookie
            assert "samesite=strict" in cookie and "path=/api/v1" in cookie
            assert client.get("/api/v1/auth/me").json()["email"] == email
            assert client.post("/api/v1/auth/logout").status_code == 204
            assert client.get("/api/v1/auth/me").status_code == 401
        finally:
            with app.state.db.begin() as db:
                db.execute(
                    text("DELETE FROM users WHERE email=:email"), {"email": email}
                )
