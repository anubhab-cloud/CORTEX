from concurrent.futures import ThreadPoolExecutor
from uuid import uuid4

import pytest
from fastapi import Request
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import text

from app.core import Settings
from app.database import pool
from app.main import app, settings
from app.rate_limits import AUTH, Budget, client_key, groups, key_for, reserve, scope


def request_with_headers(headers: dict[str, str]) -> Request:
    return Request(
        {
            "type": "http",
            "method": "GET",
            "path": "/api/v1/auth/login",
            "headers": [(k.encode(), v.encode()) for k, v in headers.items()],
            "client": ("192.0.2.9", 123),
        }
    )


def test_policies_and_trusted_client_identity() -> None:
    request = request_with_headers(
        {
            "x-forwarded-for": "203.0.113.6",
            "x-vercel-forwarded-for": "2001:db8:1234:5678::a",
        }
    )
    cfg = Settings(database_url=None)
    assert client_key(request, cfg) == "192.0.2.9"
    hosted = cfg.model_copy(update={"vercel": True, "vercel_env": "production"})
    assert client_key(request, hosted) == "2001:db8:1234:5678::/64"
    assert scope("/api/v1/health") is None
    assert scope("/api/v1/system/status") is None
    assert scope("/api/v1/auth/google/callback") == "auth/google/callback"
    assert groups("auth/google/start", "POST", True) == AUTH["google/start"]
    assert groups("chat/stream", "POST", True)[0].limit == 30
    assert groups("chat", "POST", True, 12)[0].limit == 30
    assert groups("chat", "POST", True, 60)[0].limit == 60
    assert groups("documents/ocr", "POST", True)[0].limit == 12
    assert groups("rooms/fixture", "GET", True)[0].limit == 600


@pytest.mark.skipif(not settings.database_url, reason="Requires migrated PostgreSQL")
def test_atomic_windows_across_connections() -> None:
    engine = pool(settings)
    assert engine is not None
    budget = Budget("test-" + uuid4().hex, 5)
    identity = key_for("ip", "192.0.2.5", budget.name)
    with engine.begin() as db:
        now = int(
            db.scalar(text("SELECT floor(extract(epoch FROM clock_timestamp()))"))
        )

    def attempt(_: int) -> int:
        with engine.begin() as db:
            return reserve(db, identity, budget, now)

    try:
        with ThreadPoolExecutor(max_workers=8) as executor:
            results = list(executor.map(attempt, range(12)))
        assert results.count(0) == 5
        assert all(1 <= wait <= 60 for wait in results if wait)
        with engine.begin() as db:
            assert reserve(db, identity, budget, now + 60) == 0
            assert (
                db.scalar(
                    text("SELECT sum(hits) FROM api_rate_limits WHERE bucket=:b"),
                    {"b": identity},
                )
                == 6
            )
    finally:
        with engine.begin() as db:
            db.execute(
                text("DELETE FROM api_rate_limits WHERE bucket=:b"), {"b": identity}
            )
        engine.dispose()


@pytest.mark.skipif(not settings.database_url, reason="Requires migrated PostgreSQL")
def test_failed_login_and_oauth_callback_share_durable_ip_limits(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    login_budget = Budget("test-login-" + uuid4().hex, 2)
    oauth_budget = Budget("test-oauth-" + uuid4().hex, 2)
    monkeypatch.setitem(AUTH, "login", (login_budget,))
    monkeypatch.setitem(AUTH, "google/callback", (oauth_budget,))
    monkeypatch.setattr(
        settings, "google_client_id", "fixture.apps.googleusercontent.com"
    )
    monkeypatch.setattr(settings, "google_client_secret", SecretStr("fixture"))
    monkeypatch.setattr(settings, "auth_public_origin", "http://testserver")
    creds = {"email": f"{uuid4()}@example.test", "password": uuid4().hex}
    origin = settings.allowed_origins[0]
    # Independent client lifespans simulate cold instances; spoofed XFF values
    # do not grant new buckets on an ordinary non-Vercel application.
    for i in range(3):
        with TestClient(
            app,
            follow_redirects=False,
            headers={
                "X-Cortex": "web",
                "Origin": origin,
                "X-Forwarded-For": f"192.0.2.{i + 1}",
            },
        ) as client:
            result = client.post("/api/v1/auth/login", json=creds)
            callback = client.get("/api/v1/auth/google/callback?state=invalid")
            if i != 2:
                assert result.status_code == 401
                assert callback.status_code == 303
            else:
                assert result.status_code == callback.status_code == 429
                assert 1 <= int(result.headers["Retry-After"]) <= 60
                assert 1 <= int(callback.headers["Retry-After"]) <= 60
                assert "Retry-After" in result.headers["access-control-expose-headers"]
