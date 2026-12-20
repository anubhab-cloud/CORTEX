import pytest
from fastapi.testclient import TestClient
from pydantic import PostgresDsn, ValidationError

from app.core import Settings
from app.main import app


def test_production_settings() -> None:
    with pytest.raises(ValidationError, match="Production requires explicit HTTPS"):
        Settings(
            app_env="production",
            database_url=PostgresDsn("postgresql+psycopg://localhost/cortex"),
            cors_allowed_origins="http://localhost:3000",
        )
    with pytest.raises(ValidationError, match="Production requires DATABASE_URL"):
        Settings(
            app_env="production",
            database_url=None,
            cors_allowed_origins="https://example.test",
        )


def test_readiness_failure_is_distinct_from_liveness() -> None:
    with TestClient(app) as client:
        if app.state.db is not None:
            assert client.get("/api/v1/ready").status_code == 200
        app.state.db = None
        assert client.get("/api/v1/ready").status_code == 503
        response = client.get("/health")
        assert response.status_code == 200
        assert response.headers["x-content-type-options"] == "nosniff"
        assert response.headers["cache-control"] == "no-store"
