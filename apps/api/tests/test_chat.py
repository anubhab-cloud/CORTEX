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
