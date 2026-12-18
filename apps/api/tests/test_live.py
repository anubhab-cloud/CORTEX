from types import SimpleNamespace
from unittest.mock import Mock

from fastapi.testclient import TestClient
from pydantic import SecretStr
from pytest import MonkeyPatch
from test_chat import students as students  # noqa: PLC0414 - pytest fixture export

from app.main import settings


def test_disabled_and_scoped_token(
    students: tuple[TestClient, TestClient], monkeypatch: MonkeyPatch
) -> None:
    a, b = students
    root = "/api/v1/live"
    request = {"microphone": True, "language": "Hinglish", "topic": "0201"}
    monkeypatch.setattr(settings, "live_enabled", False)
    assert a.get(root + "/status").json()["ready"] is False
    assert a.post(root + "/session", json=request).status_code == 503
    for name, value in [
        ("live_enabled", True),
        ("gemini_live_model", "gemini-live-1"),
        ("gemini_api_key", SecretStr("synthetic")),
        ("ai_enabled", True),
        ("ai_daily_cost_limit", 1.0),
    ]:
        monkeypatch.setattr(settings, name, value)
    client = Mock()
    client.auth_tokens.create.return_value = SimpleNamespace(name="auth_tokens/fixture")
    monkeypatch.setattr("app.live.genai.Client", Mock(return_value=client))
    assert (
        a.post(root + "/session", json={**request, "microphone": False}).status_code
        == 422
    )
    assert (
        a.post(root + "/session", json={**request, "topic": "missing"}).status_code
        == 404
    )
    for _ in range(3):
        response = a.post(root + "/session", json=request)
        assert response.status_code == 200, response.text
        identifier = response.json()["id"]
        assert b.post(root + "/" + identifier + "/end").status_code == 404
        assert a.post(root + "/" + identifier + "/end").status_code == 204
    assert a.post(root + "/session", json=request).status_code == 429
    cfg = client.auth_tokens.create.call_args.kwargs["config"]
    assert cfg.uses == 1 and cfg.live_connect_constraints.model == "gemini-live-1"
    assert "fixture" not in a.get(root + "/status").text
