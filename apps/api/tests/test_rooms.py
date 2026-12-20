from fastapi.testclient import TestClient
from sqlalchemy import text
from test_chat import students as students  # noqa: PLC0414 - pytest fixture export

from app.main import app


def test_room_membership_and_board(students: tuple[TestClient, TestClient]) -> None:
    a, b = students
    root = "/api/v1/rooms"
    room = a.post(root, json={"title": "Search study", "alias": "Host"}).json()
    url = root + "/" + room["id"]
    assert b.get(url).status_code == 404
    assert b.post(url + "/invites").status_code == 404
    expired = a.post(url + "/invites").json()
    with app.state.db.begin() as db:
        db.execute(
            text("UPDATE study_room_invites SET expires_at=now() WHERE room_id=:r"),
            {"r": room["id"]},
        )
    assert (
        b.post(
            root + "/join", json={"code": expired["code"], "alias": "Guest"}
        ).status_code
        == 404
    )
    invite = a.post(url + "/invites").json()
    join = {"code": invite["code"], "alias": "Guest"}
    assert b.post(root + "/join", json=join).status_code == 200
    assert b.post(root + "/join", json=join).status_code == 404
    assert b.post(url + "/invites").status_code == 403
    assert (
        a.post(
            url + "/board", json={"revision": 0, "change": {"action": "eval"}}
        ).status_code
        == 422
    )
    payload = {
        "revision": 0,
        "change": {"action": "add", "card": {"type": "note", "content": "Review BFS"}},
    }
    assert a.post(url + "/board", json=payload).status_code == 200
    assert b.post(url + "/board", json=payload).status_code == 409
    observed = b.get(url).json()
    assert observed["board"]["elements"][0]["card"]["content"] == "Review BFS"
    assert (
        b.post(url + "/board", json={**payload, "revision": 1}).json()["revision"] == 2
    )
    assert (
        b.post(url + "/messages", json={"body": "Ready to practice"}).status_code == 201
    )
    assert a.get(url).json()["messages"][0]["alias"] == "Guest"
    practice = {
        "revision": 2,
        "change": {
            "action": "add",
            "card": {"type": "practice", "title": "BFS rehearsal", "topics": ["0201"]},
        },
    }
    assert b.post(url + "/board", json=practice).status_code == 403
    shared = a.post(url + "/board", json=practice).json()["elements"][-1]
    q = b.post(url + "/quiz/" + shared["id"]).json()
    private = f"/api/v1/quizzes/{q['id']}/attempts"
    assert a.post(private, json={"choices": [0]}).status_code == 404
    assert b.post(private, json={"choices": [0]}).json()["total"] == 1
    assert a.get("/api/v1/quizzes/attempts").json() == []
    first = observed["board"]["elements"][0]["id"]
    edited = b.post(
        url + "/board",
        json={
            "revision": 3,
            "change": {
                "action": "edit_note",
                "id": first,
                "content": "Updated example",
            },
        },
    )
    assert edited.status_code == 200
    stale = a.post(
        url + "/board",
        json={"revision": 3, "change": {"action": "move", "id": first, "position": 1}},
    )
    assert stale.status_code == 409
    moved = a.post(
        url + "/board",
        json={"revision": 4, "change": {"action": "move", "id": first, "position": 1}},
    )
    assert moved.json()["elements"][1]["card"]["content"] == "Updated example"
    guest = next(m for m in observed["members"] if not m["host"])
    assert a.delete(url + "/members/" + guest["id"]).status_code == 204
    assert b.get(url).status_code == 404
    assert b.post(url + "/board", json=payload).status_code == 404
    assert a.delete(url).status_code == 204
    assert a.get(url).status_code == 404
