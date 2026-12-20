from fastapi.testclient import TestClient
from test_chat import students as students  # noqa: PLC0414 - pytest fixture export


def test_room_audio_signaling(students: tuple[TestClient, TestClient]) -> None:
    a, b = students
    root = "/api/v1/rooms"
    room = a.post(root, json={"title": "Audio fixture", "alias": "Host"}).json()
    url = root + "/" + room["id"]
    assert b.get(url + "/call").status_code == 404
    ticket = a.post(url + "/invites").json()
    assert (
        b.post(
            root + "/join", json={"alias": "Guest", "code": ticket["code"]}
        ).status_code
        == 200
    )
    guest = b.get(url).json()["self_id"]
    sdp = "v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n"
    assert (
        a.post(
            url + "/call",
            json={"recipient": guest, "sdp": sdp + "m=video 9 RTP/AVP 99"},
        ).status_code
        == 422
    )
    response = a.post(url + "/call", json={"recipient": guest, "sdp": sdp})
    assert response.status_code == 201, response.text
    call = response.json()
    assert not call["incoming"] and call["answer"] is None
    assert b.get(url + "/call").json()["incoming"]
    path = url + "/call/" + call["id"]
    assert a.post(path + "/answer", json={"sdp": sdp}).status_code == 404
    assert b.post(path + "/answer", json={"sdp": sdp}).status_code == 204
    assert a.get(url + "/call").json()["answer"] == sdp
    assert b.post(path + "/answer", json={"sdp": sdp}).status_code == 404
    assert a.delete(url + "/members/" + guest).status_code == 204
    assert a.get(url + "/call").json() is None
    assert b.get(url + "/call").status_code == 404
