"""Use only synthetic mail/provider fixtures with an isolated PostgreSQL database."""

from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from httpx2 import Response
from pydantic import PostgresDsn, SecretStr, ValidationError
from sqlalchemy import text

from app import auth, auth_providers
from app.core import Settings
from app.main import app, settings

BASE = "/api/v1/auth"
needs_db = pytest.mark.skipif(not settings.database_url, reason="Requires PostgreSQL")


def test_brevo_transactional_adapter(monkeypatch: pytest.MonkeyPatch) -> None:
    import json

    cfg = Settings(
        brevo_api_key=SecretStr("fixture"),
        brevo_from_email="sender@example.test",
        auth_public_origin="http://testserver",
    )

    def post(url: str, body: bytes, headers: dict[str, str]) -> dict[str, str]:
        assert url == "https://api.brevo.com/v3/smtp/email"
        assert headers["api-key"] == "fixture"
        data = json.loads(body)
        assert data["sender"]["email"] == "sender@example.test"
        assert data["to"] == [{"email": "student@example.test"}]
        assert "/reset-password#token=" in data["textContent"]
        return {"messageId": "fixture"}

    monkeypatch.setattr(auth_providers, "post", post)
    auth_providers.send_password_reset(cfg, "student@example.test", "a" * 43)


@needs_db
def test_email_reset_requires_prior_ownership_and_revokes_sessions(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "email_reset_enabled", True)
    monkeypatch.setattr(settings, "email_verification_enabled", False)
    monkeypatch.setattr(settings, "auth_public_origin", "http://testserver")
    monkeypatch.setattr(settings, "cors_allowed_origins", "http://testserver")
    monkeypatch.setattr(settings, "brevo_api_key", SecretStr("fixture"))
    monkeypatch.setattr(settings, "brevo_from_email", "sender@example.test")
    monkeypatch.setattr(auth, "pad_reset_response", lambda _: None)
    verification: list[str] = []
    reset: list[str] = []
    monkeypatch.setattr(
        auth, "send_verification", lambda cfg, email, token: verification.append(token)
    )
    monkeypatch.setattr(
        auth, "send_password_reset", lambda cfg, email, token: reset.append(token)
    )
    auth.attempts.clear()
    email = f"{uuid4()}@example.test"
    password = uuid4().hex
    headers = {"X-Cortex": "web"}
    with (
        TestClient(app, headers=headers) as old,
        TestClient(app, headers=headers) as fresh,
    ):
        registered = old.post(
            BASE + "/register", json={"email": email, "password": password}
        )
        assert registered.status_code == 201
        recovery = registered.json()["recovery_code"]

        def request(address: str) -> Response:
            return fresh.post(BASE + "/reset/request", json={"email": address})

        unknown = request(f"{uuid4()}@example.test")
        unverified = request(email)
        assert unknown.status_code == unverified.status_code == 202
        assert unknown.json() == unverified.json() == {"status": "accepted"}
        assert not reset
        assert old.get(BASE + "/me").json()["email_verification_required"] is False
        assert old.post(BASE + "/email/resend").json()["status"] == "sent"
        assert old.post(
            BASE + "/email/verify", json={"token": verification[-1]}
        ).json()["email_verified"]
        with app.state.db.begin() as db:
            db.execute(
                text(
                    "UPDATE auth_reset_attempts SET created_at=now()-interval '2 minutes'"
                )
            )
        assert request(email).status_code == 202
        assert len(reset) == 1
        assert request(email).status_code == 202
        assert len(reset) == 1
        with app.state.db.begin() as db:
            digest = db.scalar(text("SELECT token_digest FROM auth_reset_challenges"))
            assert digest == auth.digest(reset[0]) and digest != reset[0]
        new_password = uuid4().hex
        valid = fresh.post(
            BASE + "/reset/confirm", json={"token": reset[0], "password": new_password}
        )
        assert valid.json()["status"] == "reset"
        assert valid.json()["recovery_code"] != recovery
        assert old.get(BASE + "/me").status_code == 401
        assert fresh.get(BASE + "/me").status_code == 200
        assert (
            fresh.post(
                BASE + "/reset/confirm",
                json={"token": reset[0], "password": uuid4().hex},
            ).json()["status"]
            == "invalid"
        )
        assert (
            old.post(
                BASE + "/login", json={"email": email, "password": password}
            ).status_code
            == 401
        )
        assert (
            old.post(
                BASE + "/login", json={"email": email, "password": new_password}
            ).status_code
            == 200
        )
        with app.state.db.begin() as db:
            db.execute(
                text(
                    "UPDATE auth_reset_attempts SET created_at=now()-interval '2 minutes'"
                )
            )
        assert request(email).status_code == 202
        assert len(reset) == 2
        with app.state.db.begin() as db:
            db.execute(text("UPDATE auth_reset_challenges SET expires_at=now()"))
        assert (
            fresh.post(
                BASE + "/reset/confirm",
                json={"token": reset[-1], "password": uuid4().hex},
            ).json()["status"]
            == "invalid"
        )
        with app.state.db.begin() as db:
            db.execute(
                text("UPDATE users SET google_subject=:g WHERE email=:e"),
                {"g": uuid4().hex, "e": email},
            )
            db.execute(
                text(
                    "UPDATE auth_reset_attempts SET created_at=now()-interval '2 minutes'"
                )
            )
        assert request(email).status_code == 202
        assert len(reset) == 2
    auth.attempts.clear()


def test_incomplete_opt_in_does_not_enable_external_auth() -> None:
    # Explicit overrides keep the test independent of the CI/environment mail settings.
    cfg = Settings(
        email_reset_enabled=True,
        email_verification_enabled=False,
        google_client_id=None,
        google_client_secret=None,
        auth_public_origin=None,
        brevo_api_key=SecretStr("fixture"),
        brevo_from_email=None,
        resend_api_key=None,
        verification_from_email=None,
    )
    assert not cfg.email_reset_ready
    assert not cfg.email_ownership_enabled
    assert not cfg.external_auth_enabled
    # The same missing provider must still prevent a deployment which requires
    # email verification from starting, rather than bypassing its gate.
    with pytest.raises(ValidationError):
        Settings(
            email_verification_enabled=True,
            email_reset_enabled=True,
            database_url=PostgresDsn("postgresql://fixture:fixture@localhost/fixture"),
            auth_public_origin="http://testserver",
            cors_allowed_origins="http://testserver",
            brevo_api_key=None,
            brevo_from_email=None,
            resend_api_key=None,
            verification_from_email=None,
        )


def test_unconfigured_reset_endpoints_fail_closed(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "email_reset_enabled", True)
    monkeypatch.setattr(settings, "email_verification_enabled", False)
    monkeypatch.setattr(settings, "brevo_api_key", None)
    monkeypatch.setattr(settings, "brevo_from_email", None)
    monkeypatch.setattr(settings, "resend_api_key", None)
    monkeypatch.setattr(settings, "verification_from_email", None)

    def fail(*args: object) -> None:
        pytest.fail("Unconfigured recovery must not attempt mail delivery")

    monkeypatch.setattr(auth, "send_password_reset", fail)
    monkeypatch.setattr(auth, "send_verification", fail)
    with TestClient(app, headers={"X-Cortex": "web"}) as client:
        assert client.get(BASE + "/options").json()["email_reset"] is False
        assert (
            client.post(
                BASE + "/reset/request", json={"email": "student@example.test"}
            ).status_code
            == 503
        )
        assert (
            client.post(
                BASE + "/reset/confirm",
                json={"token": "a" * 43, "password": "synthetic-password-123"},
            ).status_code
            == 503
        )


@needs_db
def test_configured_reset_with_pending_migration_is_unavailable(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "email_reset_enabled", True)
    monkeypatch.setattr(settings, "email_verification_enabled", False)
    monkeypatch.setattr(settings, "auth_public_origin", "http://testserver")
    monkeypatch.setattr(settings, "cors_allowed_origins", "http://testserver")
    monkeypatch.setattr(settings, "brevo_api_key", SecretStr("fixture"))
    monkeypatch.setattr(settings, "brevo_from_email", "sender@example.test")

    def fail(*args: object) -> None:
        pytest.fail("Recovery with pending migration cannot attempt mail")

    monkeypatch.setattr(auth, "send_password_reset", fail)
    monkeypatch.setattr(auth, "send_verification", fail)
    with TestClient(app, headers={"X-Cortex": "web"}) as client:
        with app.state.db.begin() as db:
            # Catalog check in a transaction that does not expose app tables.
            db.execute(text("SET LOCAL search_path TO pg_catalog"))
            assert not auth.reset_tables_ready(db)
        monkeypatch.setattr(auth, "reset_tables_ready", lambda _: False)
        assert client.get(BASE + "/options").json()["email_reset"] is False
        credentials = {"email": f"{uuid4()}@example.test", "password": uuid4().hex}
        assert client.post(BASE + "/register", json=credentials).status_code == 201
        assert not client.get(BASE + "/me").json()["email_verification_required"]
        assert client.post(BASE + "/email/resend").status_code == 503
        assert (
            client.post(
                BASE + "/reset/request", json={"email": credentials["email"]}
            ).status_code
            == 503
        )
        assert (
            client.post(
                BASE + "/reset/confirm",
                json={"token": "a" * 43, "password": uuid4().hex},
            ).status_code
            == 503
        )
