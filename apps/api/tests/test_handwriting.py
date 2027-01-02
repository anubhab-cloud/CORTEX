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
        assert req.headers["x-hf-authorization"] == "Bearer fixture"
        assert "authorization" not in req.headers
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
        "http://evil.test/file=/tmp/gradio/result.png",
        "https://user@carminezacc-eruku.hf.space/file=/tmp/gradio/result.png",
        "https://carminezacc-eruku.hf.space/file=/tmp/gradio/%252e%252e/secret",
        "https://carminezacc-eruku.hf.space/file=/tmp/gradio/../secret",
        "https://carminezacc-eruku.hf.space/file=/tmp/gradio/%2e%2e/secret",
        "//evil.test/file=/tmp/gradio/output.png",
        "/file=/tmp/secret",
        "/file=/tmp/gradio/output.png?redirect=evil.test",
    ],
)
def test_untrusted_result_urls(url: str) -> None:
    with pytest.raises(handwriting.ProviderFailure):
        handwriting.safe_image_url({"url": url})


def test_filedata_path_and_relative_url() -> None:
    assert handwriting.safe_image_url({"path": "/tmp/gradio/a/result.webp"}) == (
        handwriting.SPACE + "/file=/tmp/gradio/a/result.webp"
    )
    assert handwriting.safe_image_url({"url": "/file=/tmp/gradio/a/result.webp"}) == (
        handwriting.SPACE + "/file=/tmp/gradio/a/result.webp"
    )
    assert handwriting.safe_image_url(
        {"url": "http://carminezacc-eruku.hf.space/file=/tmp/gradio/a/result.webp"}
    ) == (handwriting.SPACE + "/file=/tmp/gradio/a/result.webp")
    assert handwriting.safe_image_url(
        {"url": "/file=/tmp/gradio/a/image%20result.webp"}
    ) == (handwriting.SPACE + "/file=/tmp/gradio/a/image%20result.webp")
    with pytest.raises(handwriting.ProviderFailure) as failure:
        handwriting.safe_image_url({"path": "/tmp/gradio/../../secrets"})
    assert failure.value.category == "unsafe_path_chars"
    assert handwriting.safe_image_url(
        {"path": "/tmp/gradio/a/result.png", "url": "https://evil.test/token"}
    ) == (handwriting.SPACE + "/file=/tmp/gradio/a/result.png")
    with pytest.raises(handwriting.ProviderFailure) as failure:
        handwriting.safe_image_url({"path": "/etc/passwd", "url": URL})
    assert failure.value.category == "unsupported_non_gradio_path"
    with pytest.raises(handwriting.ProviderFailure) as failure:
        handwriting.safe_image_url({"path": None, "url": URL})
    assert failure.value.category == "missing_filedata_path"
    with pytest.raises(handwriting.ProviderFailure) as failure:
        handwriting.safe_image_url({"path": "/tmp/gradio/x/file%2Fsecret", "url": URL})
    assert failure.value.category == "unsafe_path_chars"


@pytest.mark.parametrize(
    "kind", ["application/octet-stream", "Image/PNG; charset=binary", ""]
)
def test_bounded_decoder_generic_or_case_insensitive_mime(kind: str) -> None:
    with httpx.Client(
        transport=httpx.MockTransport(
            lambda _: httpx.Response(200, content=PNG, headers={"Content-Type": kind})
        )
    ) as client:
        assert handwriting.bounded_response(client, URL) == PNG


@pytest.mark.parametrize(
    "kind,body,headers,category",
    [
        ("text/html", b"<html/>", {}, "unsupported_content_type"),
        ("application/octet-stream", b"not an image", {}, "invalid_magic"),
        ("image/jpeg", PNG, {}, "content_type_mismatch"),
        ("image/png", PNG, {"Content-Length": "1500001"}, "image_size_limit"),
        (
            "application/octet-stream",
            b"x" * (handwriting.MAX_IMAGE + 1),
            {},
            "image_size_limit",
        ),
    ],
)
def test_bounded_decoder_controlled_failures(
    kind: str, body: bytes, headers: dict[str, str], category: str
) -> None:
    with (
        httpx.Client(
            transport=httpx.MockTransport(
                lambda _: httpx.Response(
                    200, content=body, headers={"Content-Type": kind, **headers}
                )
            )
        ) as client,
        pytest.raises(handwriting.ProviderFailure) as failure,
    ):
        handwriting.bounded_response(client, URL)
    assert failure.value.stage == "image"
    assert failure.value.category == category


def test_space_webp_filedata_result(monkeypatch: pytest.MonkeyPatch) -> None:
    client_type = httpx.Client
    # Validate the format signature separately from the actual provider bytes.
    data = b"RIFF" + b"\x08\x00\x00\x00" + b"WEBPVP8 "
    seen: list[str] = []

    def handler(req: httpx.Request) -> httpx.Response:
        seen.append(req.url.path)
        assert req.url.scheme == "https"
        assert req.url.host == "carminezacc-eruku.hf.space"
        assert req.headers["x-hf-authorization"] == "Bearer fixture"
        assert "authorization" not in req.headers
        if req.url.path == "/upload":
            return httpx.Response(200, json=[{"path": "/tmp/gradio/mock/input.png"}])
        if req.url.path == "/call/generate_handwriting":
            return httpx.Response(200, json={"event_id": "fixture-id"})
        if req.url.path.endswith("/fixture-id"):
            return httpx.Response(
                200,
                text="event: heartbeat\ndata: null\n\nevent: complete\ndata: "
                '[{"path":"/tmp/gradio/mock/result.webp", "url":"http://evil.test/raw?x=1"}, "success"]\n\n',
            )
        assert req.url.path == "/file=/tmp/gradio/mock/result.webp"
        return httpx.Response(200, content=data, headers={"Content-Type": "image/webp"})

    monkeypatch.setattr(
        "app.handwriting.httpx.Client",
        lambda **kwargs: client_type(transport=httpx.MockTransport(handler), **kwargs),
    )
    out = handwriting.render(
        Settings(eruku_enabled=True, hf_token=SecretStr("fixture")), "BFS"
    )
    assert out.image_data_url.startswith("data:image/webp;base64,")
    assert base64.b64decode(out.image_data_url.split(",")[1]) == data
    assert len(seen) == 4


@pytest.mark.parametrize(
    "sse",
    [
        'event: error\ndata: "ZeroGPU quota exceeded: PRIVATE TEST TEXT"\n\n',
        'event: complete\ndata: [null,"ZeroGPU quota exceeded: PRIVATE TEST TEXT"]\n\n',
    ],
)
def test_provider_quota_no_retry_or_body_leak(
    monkeypatch: pytest.MonkeyPatch, sse: str
) -> None:
    client_type = httpx.Client
    seen: list[str] = []

    def handler(req: httpx.Request) -> httpx.Response:
        seen.append(req.url.path)
        if req.url.path == "/upload":
            return httpx.Response(200, json=["/tmp/gradio/mock/input.png"])
        if req.url.path == "/call/generate_handwriting":
            return httpx.Response(200, json={"event_id": "fixture-id"})
        return httpx.Response(200, text=sse)

    monkeypatch.setattr(
        "app.handwriting.httpx.Client",
        lambda **kwargs: client_type(transport=httpx.MockTransport(handler), **kwargs),
    )
    with pytest.raises(handwriting.ProviderFailure) as failure:
        handwriting.render(
            Settings(eruku_enabled=True, hf_token=SecretStr("fixture")), "BFS"
        )
    assert failure.value.stage == "queue"
    assert failure.value.category == "quota"
    assert "PRIVATE TEST TEXT" not in str(failure.value)
    assert len(seen) == 3


def test_explicit_consent_and_fallback(
    students: tuple[TestClient, TestClient],
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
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

    def quota(*_: object) -> handwriting.HandwritingPreview:
        raise handwriting.ProviderFailure("queue", "quota", 429)

    monkeypatch.setattr(handwriting, "render", quota)
    r = a.post(endpoint, json={"text": "PRIVATE TEST TEXT", "consent": True})
    assert r.status_code == 429 and "PRIVATE TEST TEXT" not in r.text
    assert "queue: quota" in r.json()["message"]
    assert r.headers["Retry-After"] == "60"
    assert "category=quota" in caplog.text
    assert "PRIVATE TEST TEXT" not in caplog.text
    handwriting.attempts.clear()
