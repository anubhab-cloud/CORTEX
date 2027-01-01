import base64
import json
from io import BytesIO
from uuid import uuid4

import httpx
import pytest
import pyvips  # type: ignore[import-untyped]
from fastapi import HTTPException
from fastapi.testclient import TestClient
from pydantic import SecretStr
from pypdf import PdfWriter
from pypdf.generic import (
    DecodedStreamObject,
    DictionaryObject,
    NameObject,
    NumberObject,
)

from app import notes_ocr
from app.auth import Account, current
from app.core import Settings
from app.main import app
from app.notes_ocr_worker import MAX_BYTES, MAX_PAGES, rasterize


def image_bytes() -> bytes:
    return bytes(
        pyvips.Image.black(400, 100, bands=3)
        .new_from_image([255, 255, 255])
        .draw_rect([0, 0, 0], 20, 40, 120, 5, fill=True)
        .pngsave_buffer()
    )


def scanned_pdf(png: bytes) -> bytes:
    jpeg = pyvips.Image.pngload_buffer(png).jpegsave_buffer()
    writer = PdfWriter()
    for _ in range(2):
        page = writer.add_blank_page(400, 100)
        image = DecodedStreamObject()
        image.set_data(jpeg)
        image.update(
            {
                NameObject("/Type"): NameObject("/XObject"),
                NameObject("/Subtype"): NameObject("/Image"),
                NameObject("/Width"): NumberObject(400),
                NameObject("/Height"): NumberObject(100),
                NameObject("/ColorSpace"): NameObject("/DeviceRGB"),
                NameObject("/BitsPerComponent"): NumberObject(8),
                NameObject("/Filter"): NameObject("/DCTDecode"),
            }
        )
        page[NameObject("/Resources")] = DictionaryObject(
            {
                NameObject("/XObject"): DictionaryObject(
                    {NameObject("/Im0"): writer._add_object(image)}
                )
            }
        )
        content = DecodedStreamObject()
        content.set_data(b"q 400 0 0 100 0 0 cm /Im0 Do Q")
        page[NameObject("/Contents")] = writer._add_object(content)
    buf = BytesIO()
    writer.write(buf)
    return buf.getvalue()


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
    result = notes_ocr.parse(scanned_pdf(png), "application/pdf")
    assert [row["page"] for row in result] == [1, 2]
    assert not result[0]["selectable_text"]
    # Each page contains the actual image and not just a white placeholder.
    for row in result:
        rendered = pyvips.Image.jpegload_buffer(base64.b64decode(row["jpeg"]))
        assert rendered.min() < 20 and rendered.max() > 240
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


def test_codec_normalizes_jpeg_orientation_and_transparent_png() -> None:
    source = pyvips.Image.black(100, 60, bands=3).new_from_image([50, 100, 200])
    source.set_type(pyvips.GValue.gint_type, "orientation", 6)
    jpeg = source.jpegsave_buffer()
    row = notes_ocr.parse(jpeg, "image/jpeg")[0]
    rendered = pyvips.Image.jpegload_buffer(base64.b64decode(row["jpeg"]))
    assert (rendered.width, rendered.height) == (60, 100)

    transparent = pyvips.Image.black(100, 100, bands=4).copy(interpretation="srgb")
    row = notes_ocr.parse(transparent.pngsave_buffer(), "image/png")[0]
    rendered = pyvips.Image.jpegload_buffer(base64.b64decode(row["jpeg"]))
    assert rendered.avg() >= 250


def test_codec_rejects_animation_and_oversized_pixels() -> None:
    png = image_bytes()
    # APNG's acTL control chunk is rejected before image decoding.
    animated = png[:33] + b"\x00\x00\x00\x00acTL\x00\x00\x00\x00" + png[33:]
    oversized = pyvips.Image.black(4100, 4100).pngsave_buffer()
    for value in (animated, oversized):
        with pytest.raises(HTTPException) as err:
            notes_ocr.parse(value, "image/png")
        assert err.value.status_code == 422


def test_worker_bootstrap_preserves_installed_dependency_roots() -> None:
    from pathlib import Path
    from subprocess import run
    from sys import executable

    assert pyvips.__file__ is not None
    roots = notes_ocr.worker_dependency_roots()
    assert str(Path(pyvips.__file__).resolve().parent.parent) in roots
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
        capture_output=True,
        env={},
        timeout=14,
        check=False,
    )
    assert result.returncode == 0
    assert json.loads(result.stdout)[0]["page"] == 1


def provider_fixture(
    monkeypatch: pytest.MonkeyPatch,
    fail_ocr: bool = False,
    fail_vision: bool = False,
    dense_vision: bool = False,
    dense_ocr: bool = False,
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
                            "ParsedText": "Dense OCR text. " * 400
                            if dense_ocr
                            else "A stack follows LIFO.",
                        }
                    ],
                },
            )
        calls.append("qwen")
        assert request.url.host == "api.groq.com"
        assert request.headers["authorization"] == "Bearer groq-fixture"
        if fail_vision:
            return httpx.Response(502, json={})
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
                                    "text": "Dense text. " * 400
                                    if dense_vision
                                    else "A stack follows L1FO.",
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


def test_ocr_failure_retains_vision_draft_but_not_combined_claim(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls = provider_fixture(monkeypatch, fail_ocr=True)
    rows = notes_ocr.parse(image_bytes(), "image/png")
    result = notes_ocr.draft(cfg(), rows)
    assert calls == ["ocr", "qwen"]
    assert result.provider.startswith("Partial scan:")
    assert result.pages[0].vision_text == "A stack follows L1FO."
    assert "dedicated OCR did not return" in result.pages[0].merged_text
    assert result.review_required


def test_dense_qwen_is_bounded_and_flagged(monkeypatch: pytest.MonkeyPatch) -> None:
    provider_fixture(monkeypatch, dense_vision=True)
    result = notes_ocr.draft(cfg(), notes_ocr.parse(image_bytes(), "image/png"))
    assert 2900 <= len(result.pages[0].vision_text) <= 3000
    assert "shortened" in result.pages[0].merged_text


def test_vision_failure_preserves_dedicated_ocr(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    provider_fixture(monkeypatch, fail_vision=True)
    result = notes_ocr.draft(cfg(), notes_ocr.parse(image_bytes(), "image/png"))
    assert result.provider.startswith("Partial scan:")
    assert result.pages[0].dedicated_text == "A stack follows LIFO."
    assert "Qwen vision unavailable" in result.pages[0].merged_text


def test_both_failed_without_local_evidence_return_error(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    provider_fixture(monkeypatch, fail_ocr=True, fail_vision=True)
    rows = notes_ocr.parse(image_bytes(), "image/png")
    with pytest.raises(HTTPException) as err:
        notes_ocr.draft(cfg(), rows)
    assert err.value.status_code == 502


def test_both_failed_selectable_pdf_retains_local_text(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    provider_fixture(monkeypatch, fail_ocr=True, fail_vision=True)
    rows = notes_ocr.parse(image_bytes(), "image/png")
    rows[0]["selectable_text"] = "Synthetic selectable PDF text."
    result = notes_ocr.draft(cfg(), rows)
    assert "PDF selectable text" in result.provider
    assert result.pages[0].text == "Synthetic selectable PDF text."
    assert result.pages[0].uncertainties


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


def test_dense_dedicated_and_selectable_transcriptions_are_flagged(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    provider_fixture(monkeypatch, dense_ocr=True)
    rows = notes_ocr.parse(image_bytes(), "image/png")
    rows[0]["selectable_text"] = "Dense selectable text. " * 150
    page = notes_ocr.draft(cfg(), rows).pages[0]
    assert len(page.dedicated_text) == 3000
    assert len(page.selectable_text) == 3000
    assert "Dedicated OCR output was shortened" in page.merged_text
    assert "PDF selectable text was shortened" in page.merged_text
