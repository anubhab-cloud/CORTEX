import base64
import json
from io import BytesIO
from uuid import uuid4

import httpx
import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw
from pydantic import SecretStr
from pypdf import PdfWriter

from app import notes_ocr
from app.auth import Account, current
from app.core import Settings
from app.main import app
from app.notes_ocr_worker import MAX_BYTES, MAX_PAGES, rasterize


def image_bytes() -> bytes:
    im = Image.new("RGB", (400, 100), "white")
    ImageDraw.Draw(im).text((10, 10), "A stack follows LIFO.", fill="black")
    out = BytesIO()
    im.save(out, format="PNG")
    return out.getvalue()


def cfg() -> Settings:
    return Settings(
        notes_ocr_enabled=True,
        groq_api_key=SecretStr("groq-fixture"),
        ocr_space_api_key=SecretStr("ocr-fixture"),
    )


def test_real_rasterizer_image_pdf_limits() -> None:
    png = image_bytes()
    rows = rasterize(png, "image/png")
    assert rows[0]["page"] == 1
    assert base64.b64decode(rows[0]["jpeg"]).startswith(b"\xff\xd8")
    result = notes_ocr.parse(png, "image/png")
    assert len(result) == 1
    # The actual subprocess renders complete PDF pages, including vector content.
    # A scanned/nonselectable PDF page does not need a text layer.
    im = Image.open(BytesIO(png))
    buf = BytesIO()
    im.save(buf, format="PDF", save_all=True, append_images=[im])
    result = notes_ocr.parse(buf.getvalue(), "application/pdf")
    assert [row["page"] for row in result] == [1, 2]
    assert not result[0]["selectable_text"]
    writer = PdfWriter()
    for _ in range(MAX_PAGES + 1):
        writer.add_blank_page(200, 200)
    buf = BytesIO()
    writer.write(buf)
    with pytest.raises(HTTPException) as err:
        notes_ocr.parse(buf.getvalue(), "application/pdf")
    assert err.value.status_code == 422
    with pytest.raises(HTTPException) as err:
        notes_ocr.parse(png, "image/jpeg")
    assert err.value.status_code == 422


def test_worker_bootstrap_preserves_installed_dependency_roots() -> None:
    from pathlib import Path
    from subprocess import PIPE, run
    from sys import executable

    import PIL

    assert PIL.__file__ is not None
    roots = notes_ocr.worker_dependency_roots()
    assert str(Path(PIL.__file__).resolve().parent.parent) in roots
    assert notes_ocr.__file__ is not None
    worker = Path(notes_ocr.__file__).with_name("notes_ocr_worker.py")
    # -S simulates a platform where dependency paths are injected into the
    # parent runtime and not inherited by the isolated Python process.
    result = run(
        [
            executable,
            "-I",
            "-S",
            "-c",
            notes_ocr.WORKER_BOOTSTRAP,
            json.dumps(roots),
            str(worker),
            "image/png",
        ],
        input=image_bytes(),
        stdout=PIPE,
        stderr=PIPE,
        env={},
        timeout=14,
        check=False,
    )
    assert result.returncode == 0
    assert json.loads(result.stdout)[0]["page"] == 1


def provider_fixture(
    monkeypatch: pytest.MonkeyPatch, fail_ocr: bool = False
) -> list[str]:
    calls = []
    original = httpx.Client

    def provider(request: httpx.Request) -> httpx.Response:
        if request.url.host == "api.ocr.space":
            calls.append("ocr")
            assert request.headers["apikey"] == "ocr-fixture"
            assert "authorization" not in request.headers
            assert b"OCREngine" in request.content
            assert b"\r\n3\r\n" in request.content
            assert b"image/jpeg" in request.content
            if fail_ocr:
                return httpx.Response(
                    200, json={"OCRExitCode": 4, "IsErroredOnProcessing": True}
                )
            return httpx.Response(
                200,
                json={
                    "OCRExitCode": 1,
                    "IsErroredOnProcessing": False,
                    "ParsedResults": [
                        {
                            "FileParseExitCode": "1",
                            "ParsedText": "A stack follows LIFO.",
                        }
                    ],
                },
            )
        calls.append("qwen")
        assert request.url.host == "api.groq.com"
        assert request.headers["authorization"] == "Bearer groq-fixture"
        assert "apikey" not in request.headers
        data = json.loads(request.content)
        assert data["model"] == notes_ocr.MODEL
        assert data["response_format"] == {"type": "json_object"}
        assert data["messages"][1]["content"][1]["image_url"]["url"].startswith(
            "data:image/jpeg;base64,"
        )
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "finish_reason": "stop",
                        "message": {
                            "content": json.dumps(
                                {
                                    "text": "A stack follows L1FO.",
                                    "visuals": "Arrow from PUSH to STACK.",
                                    "uncertainties": ["Letter I or digit 1"],
                                }
                            )
                        },
                    }
                ]
            },
        )

    monkeypatch.setattr(
        "app.notes_ocr.httpx.Client",
        lambda **kwargs: original(transport=httpx.MockTransport(provider), **kwargs),
    )
    return calls


def test_combined_provider_contract_and_merge(monkeypatch: pytest.MonkeyPatch) -> None:
    rows = notes_ocr.parse(image_bytes(), "image/png")
    calls = provider_fixture(monkeypatch)
    result = notes_ocr.draft(cfg(), rows)
    assert calls == ["ocr", "qwen"]
    p = result.pages[0]
    assert result.provider == "OCR.Space Engine 3 + qwen/qwen3.8-27b"
    assert p.dedicated_text == "A stack follows LIFO."
    assert p.vision_text == "A stack follows L1FO."
    assert "Arrow" in p.visuals
    assert "Dedicated OCR and Qwen" in p.merged_text
    assert result.review_required
    assert "\f" not in p.merged_text


def test_ocr_failure_cannot_be_claimed_as_combined_result(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls = provider_fixture(monkeypatch, fail_ocr=True)
    rows = notes_ocr.parse(image_bytes(), "image/png")
    with pytest.raises(HTTPException) as err:
        notes_ocr.draft(cfg(), rows)
    assert err.value.status_code == 502
    assert calls == ["ocr"]  # don't consume a secondary provider call on failure


def test_required_config_and_consent_entrypoint(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    # Mutate only provider settings for this fixture: Starlette State uses
    # custom attribute storage, so replacing its settings can delete it on undo.
    test_cfg = app.state.settings
    monkeypatch.setattr(test_cfg, "notes_ocr_enabled", True)
    monkeypatch.setattr(test_cfg, "groq_api_key", SecretStr("groq-fixture"))
    monkeypatch.setattr(test_cfg, "ocr_space_api_key", SecretStr("ocr-fixture"))
    account = Account(id=uuid4(), email="fixture@example.test", role="student")

    def fake_current() -> Account:
        return account

    # No real student data or external request: transport is mocked. The main
    # app's actual middleware and endpoint are exercised with an auth fixture.
    assert current not in app.dependency_overrides
    app.dependency_overrides[current] = fake_current
    try:
        with TestClient(app, headers={"X-Cortex": "web"}) as client:
            path = "/api/v1/documents/ocr"
            calls = provider_fixture(monkeypatch)
            assert client.get(path + "/status").json()["ready"]
            test_cfg.ocr_space_api_key = None
            status = client.get(path + "/status").json()
            assert not status["ready"] and not status["dedicated_ocr_ready"]
            assert not calls
            test_cfg.ocr_space_api_key = SecretStr("ocr-fixture")
            headers = {"Content-Type": "image/png"}
            assert (
                client.post(path, headers=headers, content=image_bytes()).status_code
                == 403
            )
            assert (
                client.post(
                    path + "?consent=true",
                    headers=headers,
                    content=b"x" * (MAX_BYTES + 1),
                ).status_code
                == 413
            )
            assert not calls
            result = client.post(
                path + "?consent=true", headers=headers, content=image_bytes()
            )
            assert result.status_code == 200, result.text
            assert result.json()["review_required"]
            assert calls == ["ocr", "qwen"]
            # Request result is a local draft, no DB storage is invoked.
    finally:
        app.dependency_overrides.pop(current)
        notes_ocr.attempts.clear()


def test_process_quota() -> None:
    owner = uuid4()
    test_cfg = Settings(
        notes_ocr_daily_pages_per_account=4, notes_ocr_daily_pages_per_instance=8
    )
    try:
        notes_ocr.reserve(test_cfg, owner, 4)
        with pytest.raises(HTTPException) as err:
            notes_ocr.reserve(test_cfg, owner, 1)
        assert err.value.status_code == 429
        notes_ocr.reserve(test_cfg, uuid4(), 4)
        with pytest.raises(HTTPException):
            notes_ocr.reserve(test_cfg, uuid4(), 1)
    finally:
        notes_ocr.attempts.clear()
