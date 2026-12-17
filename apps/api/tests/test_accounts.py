from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app.main import app, settings

pytestmark = pytest.mark.skipif(
    not settings.database_url, reason="Requires migrated PostgreSQL"
)


def test_session() -> None:
    with TestClient(app) as client:
        base = "/api/v1/auth/"
        account = {"email": f"{uuid4()}@example.test", "password": uuid4().hex}
        assert client.get(base + "me").status_code == 401
        assert client.post(base + "register", json=account).status_code == 403
        client.headers.update({"X-Cortex": "web"})
        assert (
            client.post(
                base + "register",
                json=account,
                headers={"Origin": "https://untrusted.invalid"},
            ).status_code
            == 403
        )
        assert (
            client.post(
                base + "register", json={**account, "role": "admin"}
            ).status_code
            == 422
        )
        result = client.post(base + "register", json=account)
        assert result.status_code == 201
        assert "httponly" in result.headers["set-cookie"].lower()
        assert client.get(base + "admin").status_code == 403
        old = client.cookies.get("cortex_session")
        data = {
            **account,
            "code": result.json()["recovery_code"],
            "password": uuid4().hex,
        }
        assert client.post(base + "recover", json=data).status_code == 200
        assert client.post(base + "recover", json=data).status_code == 401
        client.cookies.clear()
        assert (
            client.get(
                base + "me", headers={"cookie": f"cortex_session={old}"}
            ).status_code
            == 401
        )
        assert client.post(base + "login", json=account).status_code == 401
        account["password"] = data["password"]
        assert client.post(base + "login", json=account).status_code == 200
        uid = client.get(base + "me").json()["id"]
        with app.state.db.begin() as db:
            db.execute(text("UPDATE users SET role='admin' WHERE id=:u"), {"u": uid})
        assert client.get(base + "admin").status_code == 200
        with app.state.db.begin() as db:
            db.execute(
                text("UPDATE sessions SET expires_at=now() WHERE owner_id=:u"),
                {"u": uid},
            )
        assert client.get(base + "me").status_code == 401
        with app.state.db.begin() as db:
            db.execute(text("DELETE FROM users WHERE id=:u"), {"u": uid})
