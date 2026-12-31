import base64
import json

import httpx
import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from test_chat import students as students  # noqa: PLC0414

from app import handwriting
from app.core import Settings
from app.main import settings

PNG = handwriting.STYLE.read_bytes()
URL = handwriting.SPACE + "/file=/tmp/gradio/mock/result.png"


def test_space_contract(monkeypatch: pytest.MonkeyPatch) -> None:
    client_type = httpx.Client
    seen: list[str] = []

    def handler(req: httpx.Request) -> httpx.Response:
        seen.append(req.url.path)
        assert req.url.host == "carminezacc-eruku.hf.space"
        assert req.headers["authorization"] == "Bearer fixture"
        if req.url.path == "/upload":
            assert b"eruku-style.png" in req.read()
            return httpx.Response(200, json=["/tmp/gradio/mock/input.png"])
        if req.url.path == "/call/generate_handwriting":
            data = json.loads(req.content)["data"]
            assert data[0]["path"] == "/tmp/gradio/mock/input.png"
            assert data[2] == "Breadth first search"
            return httpx.Response(200, json={"event_id": "fixture-id"})
        if req.url.path.endswith("/fixture-id"):
            payload = json.dumps([{"url": URL}, "success"])
            return httpx.Response(200, text=f"event: complete\ndata: {payload}\n\n")
        assert req.url.path == "/file=/tmp/gradio/mock/result.png"
        return httpx.Response(200, content=PNG, headers={"Content-Type": "image/png"})

    monkeypatch.setattr(
        "app.handwriting.httpx.Client",
        lambda **kwargs: client_type(transport=httpx.MockTransport(handler), **kwargs),
    )
    out = handwriting.render(
        Settings(eruku_enabled=True, hf_token=SecretStr("fixture")),
        "Breadth first search",
    )
    assert out.provider == "Eruku"
    assert out.text == "Breadth first search"
    assert base64.b64decode(out.image_data_url.split(",")[1]) == PNG
    assert len(seen) == 4


@pytest.mark.parametrize(
    "url",
    [
        "https://evil.test/file=/tmp/gradio/result.png",
        "http://carminezacc-eruku.hf.space/file=/tmp/gradio/result.png",
        "https://carminezacc-eruku.hf.space/file=/tmp/gradio/../secret",
        "https://carminezacc-eruku.hf.space/file=/tmp/gradio/%2e%2e/secret",
    ],
)
def test_untrusted_result_urls(url: str) -> None:
    with pytest.raises(ValueError):
        handwriting.safe_image_url({"url": url})


def test_explicit_consent_and_fallback(
    students: tuple[TestClient, TestClient], monkeypatch: pytest.MonkeyPatch
) -> None:
    a, _ = students
    endpoint = "/api/v1/handwriting/preview"
    handwriting.attempts.clear()
    assert a.get("/api/v1/handwriting/status").json() == {"ready": False}
    assert a.post(endpoint, json={"text": "Hello", "consent": True}).status_code == 503
    assert a.post(endpoint, json={"text": "Hello", "consent": False}).status_code == 422
    assert (
        a.post(endpoint, json={"text": "Hello\nagain", "consent": True}).status_code
        == 422
    )
    monkeypatch.setattr(settings, "eruku_enabled", True)
    monkeypatch.setattr(settings, "hf_token", SecretStr("fixture"))
    monkeypatch.setattr(
        handwriting,
        "render",
        lambda *_: handwriting.HandwritingPreview(
            image_data_url="data:image/png;base64,fixture", text="Hello"
        ),
    )
    assert a.post(endpoint, json={"text": "Hello", "consent": True}).status_code == 200

    def unavailable(*_: object) -> handwriting.HandwritingPreview:
        raise TimeoutError("secret upstream detail")

    monkeypatch.setattr(handwriting, "render", unavailable)
    r = a.post(endpoint, json={"text": "Hello", "consent": True})
    assert r.status_code == 502 and "secret upstream detail" not in r.text
    assert a.post(endpoint, json={"text": "Hello", "consent": True}).status_code == 429
    handwriting.attempts.clear()
