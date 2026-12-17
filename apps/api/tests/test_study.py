from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from app.main import app, settings
from app.seed import lessons, seed

pytestmark = pytest.mark.skipif(
    not settings.database_url, reason="Requires migrated PostgreSQL"
)
base = "/api/v1"
preferences = {
    "name": "Sam",
    "university": "Synthetic",
    "branch": "Computing",
    "degree": "BEng",
    "semester": 3,
    "subjects": ["AI101"],
    "locale": "en",
    "language": "bn",
    "minutes": 40,
    "goal": "Review graphs",
    "style": "Examples first",
    "exams": ["2030-03-01"],
    "show_activity": True,
}


def test_seed_and_edges() -> None:
    with TestClient(app), app.state.db.begin() as db:
        seed(db)
        seed(db)
        assert db.scalar(
            text("SELECT count(*) FROM topics WHERE id=ANY(:ids)"),
            {"ids": list(lessons)},
        ) == len(lessons)
        with pytest.raises(IntegrityError), db.begin_nested():
            db.execute(
                text("INSERT INTO topic_edges(source,target) VALUES('0204','0201')")
            )
        with pytest.raises(IntegrityError), db.begin_nested():
            db.execute(
                text("INSERT INTO topic_edges(source,target) VALUES('0204','9999')")
            )


def test_private_learning() -> None:
    with TestClient(app, headers={"X-Cortex": "web"}) as c:
        ids = []
        assert c.get(base + "/dashboard").status_code == 401
        for name in ["Sam", "Kit"]:
            credentials = {"email": f"{uuid4()}@example.test", "password": uuid4().hex}
            assert c.post(base + "/auth/register", json=credentials).status_code == 201
            ids.append(c.get(base + "/auth/me").json()["id"])
            assert c.get(base + "/profile").json() is None
            assert (
                c.post(
                    base + "/onboarding", json={**preferences, "name": name}
                ).status_code
                == 200
            )
            assert c.post(base + "/auth/logout").status_code == 204
            assert c.get(base + "/profile").status_code == 401
            assert c.post(base + "/auth/login", json=credentials).status_code == 200
            assert c.get(base + "/profile").json() == {**preferences, "name": name}
            assert c.get(base + "/topics/0601").status_code == 404
            assert (
                c.put(base + "/progress/missing", json={"completed": True}).status_code
                == 404
            )
            assert c.get(base + "/dashboard").json()["summary"] == {
                "completed": 0,
                "total": 15,
                "percentage": 0,
            }
            if name == "Sam":
                assert c.get(base + "/search?q=BFS").json()[0]["id"] == "0201"
                assert c.get(base + "/catalog").json()["graph"]["edges"]
                assert c.post(base + "/topics/0201/visit").status_code == 204
                assert c.get(base + "/dashboard").json()["summary"]["completed"] == 0
                assert c.post(
                    base + "/topics/0201/practice", json={"choice": 1}
                ).json()["correct"]
                assert (
                    c.put(base + "/progress/0201", json={"completed": True}).status_code
                    == 204
                )
                assert (
                    c.put(base + "/revision/0201", json={"difficult": True}).status_code
                    == 204
                )
                assert c.put(base + "/bookmarks/r0201").status_code == 204
                note = (
                    base
                    + "/notes/"
                    + c.post(
                        base + "/topics/0201/notes", json={"body": "Private"}
                    ).json()["id"]
                )
                assert c.put(note, json={"body": "Changed"}).json()["body"] == "Changed"
                state = c.get(base + "/dashboard").json()
                assert (
                    state["last_topic"] == "0201"
                    and state["summary"]["percentage"] == 7
                )
                assert state["notes"][0]["body"] == "Changed" and state[
                    "bookmarks"
                ] == ["r0201"]
                assert c.get(base + "/context/0201").json()["revision"] == ["0201"]
                assert (
                    c.put(
                        base + "/enrollments", json={"subjects": ["DM101"]}
                    ).status_code
                    == 200
                )
                assert c.get(base + "/topics/0601").status_code == 200
                assert (
                    c.put(
                        base + "/enrollments", json={"subjects": ["AI101", "DM101"]}
                    ).status_code
                    == 200
                )
                assert c.get(base + "/dashboard").json()["summary"]["completed"] == 1
                first = credentials
            else:
                assert c.get(note).status_code == 404
                assert c.put(note, json={"body": "No"}).status_code == 404
                assert c.delete(note).status_code == 404
                assert c.delete(base + "/bookmarks/r0201").status_code == 404
                assert c.delete(base + "/revision/0201").status_code == 404
                assert (
                    c.get(base + "/profile", headers={"X-Account": ids[0]}).status_code
                    == 401
                )
                other = c.get(base + "/dashboard?owner_id=" + ids[0]).json()
                assert not any(
                    other[k] for k in ["notes", "activity", "bookmarks", "last_topic"]
                )
                assert not c.get(base + "/context/0201").json()["revision"]
            c.post(base + "/auth/logout")
        assert c.post(base + "/auth/login", json=first).status_code == 200
        assert c.get(note).json()["body"] == "Changed"
        assert c.delete(note).status_code == 204
        assert c.delete(base + "/bookmarks/r0201").status_code == 204
        assert c.delete(base + "/revision/0201").status_code == 204
        with app.state.db.begin() as db:
            for uid in ids:
                db.execute(text("DELETE FROM users WHERE id=:u"), {"u": uid})
