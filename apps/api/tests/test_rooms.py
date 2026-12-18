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
    guest = next(m for m in observed["members"] if not m["host"])
    assert a.delete(url + "/members/" + guest["id"]).status_code == 204
    assert b.get(url).status_code == 404
    assert b.post(url + "/board", json=payload).status_code == 404
    assert a.delete(url).status_code == 204
    assert a.get(url).status_code == 404
