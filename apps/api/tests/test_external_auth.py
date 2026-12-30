"""Synthetic provider and real isolated PostgreSQL checks; never send real email."""

from collections.abc import Iterator
from urllib.parse import parse_qs, urlparse
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr, ValidationError
from sqlalchemy import text

from app import auth
from app.auth_providers import ProviderUnavailable
from app.core import Settings
from app.main import app, settings

base = "/api/v1/auth"
pytestmark = pytest.mark.skipif(not settings.database_url, reason="Requires PostgreSQL")


@pytest.fixture
def enabled(monkeypatch: pytest.MonkeyPatch) -> Iterator[list[tuple[str, str]]]:
    monkeypatch.setattr(
        settings, "google_client_id", "fixture.apps.googleusercontent.com"
    )
    monkeypatch.setattr(settings, "google_client_secret", SecretStr("fixture"))
    monkeypatch.setattr(settings, "auth_public_origin", "http://testserver")
    monkeypatch.setattr(settings, "email_verification_enabled", True)
    monkeypatch.setattr(settings, "resend_api_key", SecretStr("fixture"))
    monkeypatch.setattr(settings, "verification_from_email", "test@example.test")
    monkeypatch.setattr(settings, "verification_hourly_limit", 1000)
    auth.attempts.clear()
    sent: list[tuple[str, str]] = []

    def send(cfg: Settings, email: str, token: str) -> None:
        sent.append((email, token))

    monkeypatch.setattr(auth, "send_verification", send)
    yield sent
    auth.attempts.clear()


def creds(email: str | None = None) -> dict[str, str]:
    return {"email": email or f"{uuid4()}@example.test", "password": uuid4().hex}


def client() -> TestClient:
    return TestClient(app, headers={"X-Cortex": "web"}, follow_redirects=False)


def begin(c: TestClient) -> dict[str, str]:
    result = c.post(base + "/google/start")
    assert result.status_code == 200, result.text
    assert "samesite=lax" in result.headers["set-cookie"].lower()
    query = urlparse(result.json()["url"])
    assert query.netloc == "accounts.google.com"
    params = {k: v[0] for k, v in parse_qs(query.query).items()}
    assert params["scope"] == "openid email"
    assert params["code_challenge_method"] == "S256"
    return params


def test_verification_flow(enabled: list[tuple[str, str]]) -> None:
    with client() as c:
        data = creds()
        created = c.post(base + "/register", json=data)
        assert (
            created.status_code == 201
            and created.json()["verification_delivery"] == "sent"
        )
        assert not c.get(base + "/me").json()["email_verified"]
        assert c.get(base + "/me").json()["email_verification_required"]
        assert c.get("/api/v1/catalog").status_code == 403
        address, token = enabled[-1]
        assert address == data["email"]
        assert c.post(base + "/email/resend").json()["status"] == "pending"
        with app.state.db.begin() as db:
            assert (
                db.scalar(
                    text(
                        "SELECT count(*) FROM auth_email_challenges WHERE token_digest=:t"
                    ),
                    {"t": token},
                )
                == 0
            )
            db.execute(
                text(
                    "UPDATE auth_email_attempts SET created_at=now()-interval '2 minutes'"
                )
            )
        assert c.post(base + "/email/resend").json()["status"] == "sent"
        new_token = enabled[-1][1]
        assert new_token != token
        assert c.post(base + "/email/verify", json={"token": token}).status_code == 400
        # Another logged-in user cannot consume the challenge.
        c.post(base + "/logout")
        assert c.post(base + "/register", json=creds()).status_code == 201
        assert (
            c.post(base + "/email/verify", json={"token": new_token}).status_code == 400
        )
        c.cookies.clear()
        assert (
            c.post(base + "/email/verify", json={"token": new_token}).status_code == 401
        )
        assert c.post(base + "/login", json=data).status_code == 200
        result = c.post(base + "/email/verify", json={"token": new_token})
        assert result.status_code == 200 and result.json()["email_verified"]
        assert c.get("/api/v1/catalog").status_code == 200
        assert (
            c.post(base + "/email/verify", json={"token": new_token}).status_code == 400
        )
        assert c.post(base + "/email/resend").json()["status"] == "verified"


def test_expired_challenge_and_delivery_failure(
    enabled: list[tuple[str, str]], monkeypatch: pytest.MonkeyPatch
) -> None:
    with client() as c:
        data = creds()
        assert c.post(base + "/register", json=data).status_code == 201
        with app.state.db.begin() as db:
            db.execute(text("UPDATE auth_email_challenges SET expires_at=now()"))
            db.execute(
                text(
                    "UPDATE auth_email_attempts SET created_at=now()-interval '2 minutes'"
                )
            )
        assert (
            c.post(base + "/email/verify", json={"token": enabled[-1][1]}).status_code
            == 400
        )

        def unavailable(cfg: Settings, email: str, token: str) -> None:
            raise ProviderUnavailable()

        monkeypatch.setattr(auth, "send_verification", unavailable)
        assert c.post(base + "/email/resend").json()["status"] == "unavailable"
        assert c.get("/api/v1/catalog").status_code == 403


def test_google_pkce_subject_and_state(
    enabled: list[tuple[str, str]], monkeypatch: pytest.MonkeyPatch
) -> None:
    import base64
    import hashlib

    with client() as c:
        params = begin(c)
        subject = uuid4().hex
        email = f"{uuid4()}@gmail.com"

        def exchange(cfg: Settings, code: str, verifier: str) -> dict[str, object]:
            assert code == "fixture-code"
            expected = (
                base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest())
                .decode()
                .rstrip("=")
            )
            assert expected == params["code_challenge"]
            return {
                "sub": subject,
                "email": email,
                "email_verified": True,
                "nonce": params["nonce"],
            }

        monkeypatch.setattr(auth, "exchange_google", exchange)
        callback = base + "/google/callback"
        # State without matching browser cookie must not consume the flow.
        with client() as other:
            assert (
                "auth_error=invalid"
                in other.get(
                    callback, params={"state": params["state"], "code": "fixture-code"}
                ).headers["location"]
            )
        result = c.get(
            callback, params={"state": params["state"], "code": "fixture-code"}
        )
        assert (
            result.status_code == 303
            and result.headers["location"] == "http://testserver/workspace"
        )
        account = c.get(base + "/me").json()
        assert (
            account["email"] == email
            and account["email_verified"]
            and account["role"] == "student"
        )
        assert c.get("/api/v1/catalog").status_code == 200
        assert (
            "auth_error=invalid"
            in c.get(
                callback, params={"state": params["state"], "code": "fixture-code"}
            ).headers["location"]
        )
        c.post(base + "/logout")
        params = begin(c)
        assert (
            c.get(callback, params={"state": params["state"], "code": "fixture-code"})
            .headers["location"]
            .endswith("/workspace")
        )
        assert c.get(base + "/me").json()["id"] == account["id"]


@pytest.mark.parametrize(
    "kind", ["nonce", "unverified", "collision", "expired", "cancelled", "provider"]
)
def test_google_fail_closed(
    enabled: list[tuple[str, str]], monkeypatch: pytest.MonkeyPatch, kind: str
) -> None:
    with client() as c:
        data = creds()
        if kind == "collision":
            assert c.post(base + "/register", json=data).status_code == 201
            c.post(base + "/logout")
        params = begin(c)
        if kind == "expired":
            with app.state.db.begin() as db:
                db.execute(text("UPDATE auth_google_flows SET expires_at=now()"))

        def exchange(cfg: Settings, code: str, verifier: str) -> dict[str, object]:
            if kind == "provider":
                raise ProviderUnavailable()
            return {
                "sub": uuid4().hex,
                "email": data["email"],
                "email_verified": kind != "unverified",
                "nonce": "incorrect" if kind == "nonce" else params["nonce"],
            }

        monkeypatch.setattr(auth, "exchange_google", exchange)
        query = {"state": params["state"], "code": "fixture"}
        if kind == "cancelled":
            query["error"] = "access_denied"
        result = c.get(base + "/google/callback", params=query)
        assert result.status_code == 303 and "auth_error=" in result.headers["location"]
        assert c.get(base + "/me").status_code == 401
        if kind == "collision":
            assert "auth_error=existing" in result.headers["location"]
            assert c.post(base + "/login", json=data).status_code == 200


def test_bad_provider_config() -> None:
    with pytest.raises(ValidationError):
        Settings(google_client_id="fixture")
    with pytest.raises(ValidationError):
        Settings(
            email_verification_enabled=True,
            auth_public_origin="https://untrusted.invalid",
        )


def test_non_google_domain_requires_our_own_verification(
    enabled: list[tuple[str, str]], monkeypatch: pytest.MonkeyPatch
) -> None:
    with client() as c:
        params = begin(c)
        monkeypatch.setattr(
            auth,
            "exchange_google",
            lambda cfg, code, verifier: {
                "email": f"{uuid4()}@example.test",
                "email_verified": True,
                "sub": uuid4().hex,
                "nonce": params["nonce"],
            },
        )
        assert (
            c.get(
                base + "/google/callback",
                params={"state": params["state"], "code": "fixture"},
            ).status_code
            == 303
        )
        assert c.get(base + "/me").json()["email_verification_required"]
        assert c.post(base + "/email/resend").json()["status"] == "pending"
        assert (
            c.post(base + "/email/verify", json={"token": enabled[-1][1]}).status_code
            == 200
        )


def test_recovery_does_not_bypass_email_policy(
    enabled: list[tuple[str, str]],
) -> None:
    with client() as c:
        data = creds()
        created = c.post(base + "/register", json=data)
        token = enabled[-1][1]
        assert created.status_code == 201
        new_password = uuid4().hex
        recovery = c.post(
            base + "/recover",
            json={
                **data,
                "password": new_password,
                "code": created.json()["recovery_code"],
            },
        )
        assert recovery.status_code == 200
        assert c.get(base + "/me").json()["email_verification_required"]
        assert c.get("/api/v1/catalog").status_code == 403
        assert c.post(base + "/email/verify", json={"token": token}).status_code == 200
        assert c.get("/api/v1/catalog").status_code == 200
        c.post(base + "/logout")
        assert (
            c.post(base + "/login", json={**data, "password": new_password}).status_code
            == 200
        )
        assert c.get(base + "/me").json()["email_verified"]
