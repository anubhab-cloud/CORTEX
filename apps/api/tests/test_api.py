import pytest
from fastapi.testclient import TestClient
from pydantic import PostgresDsn, ValidationError

from app.core import Settings
from app.database import check, pool
from app.main import app, settings


@pytest.mark.parametrize("path", ["/health", "/api/v1/health"])
def test_health(path: str) -> None:
    with TestClient(app) as client:
        r = client.get(path)
        assert r.json() == {"application": "healthy"} and r.headers["x-request-id"]


def test_errors_and_origins() -> None:
    with TestClient(app) as client:
        r = client.get("/missing", headers={"Origin": "https://unknown.invalid"})
        assert (
            r.status_code == 404 and r.json()["request_id"] == r.headers["x-request-id"]
        )
        assert "access-control-allow-origin" not in r.headers
        origin = settings.cors_allowed_origins.split(",")[0]
        assert (
            client.get("/health", headers={"Origin": origin}).headers[
                "access-control-allow-origin"
            ]
            == origin
        )
    with pytest.raises(ValidationError):
        Settings(cors_allowed_origins="*")


def test_outage(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "gemini_api_key", None)
    assert check(None) == "unconfigured"
    with TestClient(app) as client:
        app.state.db = pool(
            Settings(
                database_url=PostgresDsn("postgresql+psycopg://127.0.0.1:1/missing")
            )
        )
        assert client.get("/api/v1/system/status").json() == {
            "application": "healthy",
            "database": "unavailable",
            "ai": "unconfigured",
        }


@pytest.mark.skipif(not settings.database_url, reason="Requires PostgreSQL")
def test_postgres() -> None:
    with TestClient(app) as client:
        assert client.get("/api/v1/system/status").json()["database"] == "connected"
