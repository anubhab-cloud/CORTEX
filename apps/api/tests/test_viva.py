from fastapi.testclient import TestClient
from test_chat import students as students  # noqa: PLC0414 - pytest fixture export


def test_viva_follow_up(students: tuple[TestClient, TestClient]) -> None:
    a, b = students
    root = "/api/v1/viva"
    session = a.post(root + "/sessions", json={"topics": ["0201"]}).json()
    assert session["index"] == 0 and session["next_prompt"]["topic"] == "0201"
    path = root + "/" + session["id"] + "/answer"
    data = {"index": 0, "answer": "It is a graph algorithm."}
    assert b.post(path, json=data).status_code == 404
    turn = a.post(path, json=data).json()
    assert turn["index"] == 1 and turn["next_prompt"]["topic"] == "0201"
    assert not turn["turns"][0]["cue_mentioned"]
    assert a.post(path, json=data).json() == turn
    last = a.post(
        path, json={"index": 1, "answer": "Visit the closest level first."}
    ).json()
    assert last["next_prompt"] is None and len(last["turns"]) == 2
