from unittest.mock import Mock

from fastapi.testclient import TestClient
from pytest import MonkeyPatch
from test_chat import students as students  # noqa: PLC0414 - pytest fixture export

from app import vision


def test_frame_validation(
    students: tuple[TestClient, TestClient], monkeypatch: MonkeyPatch
) -> None:
    a, _ = students
    endpoint = "/api/v1/vision/analyze"
    headers = {"Content-Type": "image/jpeg"}
    assert a.get("/api/v1/vision/status").json() == {"ready": False}
    assert a.post(endpoint, headers=headers, content=b"jpeg").status_code == 503
    monkeypatch.setattr(vision, "ready", lambda _: True)
    adapter = Mock(
        return_value=vision.Extraction(
            reading="Synthetic graph", uncertain=["One label is unclear"]
        )
    )
    monkeypatch.setattr(vision, "extract", adapter)
    assert a.post(endpoint, headers=headers, content=b"invalid").status_code == 422
    assert a.post(endpoint, headers=headers, content=b"x" * 500001).status_code == 413
    for _ in range(3):
        r = a.post(endpoint, headers=headers, content=b"\xff\xd8\xfffixture\xff\xd9")
        assert r.status_code == 200, r.text
        assert r.json()["uncertain"] == ["One label is unclear"]
    assert adapter.call_count == 3
    assert (
        a.post(
            endpoint, headers=headers, content=b"\xff\xd8\xfffixture\xff\xd9"
        ).status_code
        == 429
    )
