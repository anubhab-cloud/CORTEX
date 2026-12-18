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


def test_stream(
    students: tuple[TestClient, TestClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    import json

    a, b = students
    monkeypatch.setattr(settings, "ai_enabled", False)
    cid = a.post(base + "/conversations", json={"title": "Study"}).json()["id"]
    q = {"conversation_id": cid, "question": "Explain BFS", "topic": "0201"}
    assert b.post(base + "/chat", json=q).status_code == 404
    assert a.post(base + "/chat", json={**q, "use_ai": True}).status_code == 503
    res = a.post(base + "/chat/stream", json=q)
    assert res.status_code == 200
    events = [
        json.loads(line[6:])
        for line in res.text.splitlines()
        if line.startswith("data: ")
    ]
    assert [e["seq"] for e in events] == list(range(1, len(events) + 1))
    assert events[-1]["kind"] == "run.completed"
    rid = events[-1]["run_id"]
    assert a.get(base + "/runs/" + rid + "/events").json() == events
    assert b.get(base + "/runs/" + rid + "/events").status_code == 404
    assert (
        a.post(base + "/ai/feedback", json={"run_id": rid, "rating": 1}).status_code
        == 204
    )
    path = base + "/conversations/" + cid
    messages = a.get(path).json()["messages"]
    assert messages[1]["components"][0]["sources"][0]["topic_id"] == "0201"
    assert a.get(base + "/ai/usage").json()["requests"] == 1
    assert (
        a.post(base + "/chat", json={**q, "question": "Add BFS to revision"}).json()[
            -1
        ]["kind"]
        == "run.completed"
    )
    action = a.get(path).json()["messages"][-1]["components"][0]
    assert a.get(base + "/context/0201").json()["revision"] == []
    assert (
        a.post(base + "/actions/" + action["id"] + "/confirm", json={}).status_code
        == 204
    )
    assert a.get(base + "/context/0201").json()["revision"] == ["0201"]
    assert a.delete(path).status_code == 204
    assert a.get(base + "/runs/" + rid).status_code == 404
    assert a.get(base + "/ai/usage").json()["requests"] == 2


def test_cancel_limit(
    students: tuple[TestClient, TestClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.ai.contracts import Ask
    from app.ai.runs import begin
    from app.auth import Account

    a, b = students
    monkeypatch.setattr(settings, "ai_requests_per_minute", 1)
    cid = a.post(base + "/conversations", json={"title": "Test"}).json()["id"]
    user = Account.model_validate(a.get(base + "/auth/me").json())
    with app.state.db.begin() as db:
        run = begin(
            db, user, settings, Ask(conversation_id=cid, question="Explain BFS")
        )
    path = f"{base}/runs/{run.id}/cancel"
    assert b.post(path).status_code == 404
    assert a.post(path).json()["kind"] == "run.cancelled"
    assert a.post(path).status_code == 404
    assert (
        a.post(
            base + "/chat", json={"conversation_id": cid, "question": "Retry"}
        ).status_code
        == 429
    )
