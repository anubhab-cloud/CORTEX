from collections.abc import Iterator
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from test_study import preferences

from app.ai.retrieval import ingest
from app.main import app, settings

base = "/api/v1"
pytestmark = pytest.mark.skipif(not settings.database_url, reason="PostgreSQL required")


@pytest.fixture
def students() -> Iterator[tuple[TestClient, TestClient]]:
    with TestClient(app, headers={"X-Cortex": "web"}) as a:
        b = TestClient(app, headers={"X-Cortex": "web"})
        ids = []
        try:
            with app.state.db.begin() as db:
                ingest(db, settings)
            for c in [a, b]:
                assert (
                    c.post(
                        base + "/auth/register",
                        json={
                            "email": f"{uuid4()}@example.test",
                            "password": uuid4().hex,
                        },
                    ).status_code
                    == 201
                )
                ids.append(c.get(base + "/auth/me").json()["id"])
                assert c.post(base + "/onboarding", json=preferences).status_code == 200
            yield a, b
        finally:
            with app.state.db.begin() as db:
                for uid in ids:
                    db.execute(text("DELETE FROM users WHERE id=:u"), {"u": uid})
            b.close()


def test_threads(students: tuple[TestClient, TestClient]) -> None:
    a, b = students
    path = base + "/conversations"
    cid = a.post(path, json={"title": "Course"}).json()["id"]
    one = path + "/" + cid
    assert a.put(one, json={"title": "Notes"}).json()["title"] == "Notes"
    assert len(a.get(path + "?q=Notes").json()) == 1
    assert b.get(path).json() == []
    assert b.get(one).status_code == 404
    assert b.put(one, json={"title": "X"}).status_code == 404
    assert b.delete(one).status_code == 404
    assert a.get(one).json()["messages"] == []
    assert a.delete(one).status_code == 204
    assert a.get(one).status_code == 404


def test_actions(students: tuple[TestClient, TestClient]) -> None:
    from app.ai.actions import Proposal, preview
    from app.auth import Account

    a, b = students
    user = Account.model_validate(a.get(base + "/auth/me").json())
    cid = a.post(base + "/conversations", json={"title": "Actions"}).json()["id"]
    for state in ["confirm", "cancel", "expire"]:
        with app.state.db.begin() as db:
            rid = db.scalar(
                text(
                    "INSERT INTO ai_runs(owner_id,conversation_id,status,language) VALUES(:u,:c,'completed','en') RETURNING id"
                ),
                {"u": user.id, "c": cid},
            )
            action = preview(
                db,
                user,
                rid,
                Proposal(
                    kind="revision",
                    topic={"confirm": "0101", "cancel": "0102", "expire": "0103"}[
                        state
                    ],
                ),
                "Review",
            )
            if state == "expire":
                db.execute(
                    text("UPDATE pending_actions SET expires_at=now() WHERE id=:id"),
                    {"id": action.id},
                )
        path = f"{base}/actions/{action.id}/"
        assert b.post(path + "confirm", json={}).status_code == 404
        assert a.post(path + "confirm", json={"topic": "0204"}).status_code == 422
        if state != "expire":
            assert a.post(path + state, json={}).status_code == 204
        assert a.post(path + "confirm", json={}).status_code == 409
    assert a.get(base + "/context/0101").json()["revision"] == ["0101"]
