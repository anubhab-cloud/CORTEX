"""PDF parsing controls must work even without a database."""

from io import BytesIO
from pathlib import Path
from subprocess import TimeoutExpired, run
from sys import executable, platform

import pytest
from fastapi import HTTPException
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject

from app import documents, pdf_worker


def synthetic_pdf(sentence: bytes = b"Synthetic course notes") -> bytes:
    pdf = PdfWriter()
    page = pdf.add_blank_page(300, 300)
    page[NameObject("/Resources")] = DictionaryObject(
        {
            NameObject("/Font"): DictionaryObject(
                {
                    NameObject("/F1"): DictionaryObject(
                        {
                            NameObject("/Type"): NameObject("/Font"),
                            NameObject("/Subtype"): NameObject("/Type1"),
                            NameObject("/BaseFont"): NameObject("/Helvetica"),
                        }
                    )
                }
            )
        }
    )
    stream = DecodedStreamObject()
    stream.set_data(b"BT /F1 12 Tf 20 250 Td (" + sentence + b") Tj ET")
    page[NameObject("/Contents")] = stream
    buf = BytesIO()
    pdf.write(buf)
    return buf.getvalue()


def test_real_pdf_worker() -> None:
    data = synthetic_pdf()
    assert documents.parse_pdf(data) == ["Synthetic course notes"]
    with pytest.raises(HTTPException) as err:
        documents.parse_pdf(b"%PDF-1.7\ninvalid")
    assert err.value.status_code == 422


def test_worker_rejects_oversize_input() -> None:
    with pytest.raises(HTTPException) as err:
        documents.parse_pdf(b"x" * (pdf_worker.MAX_BYTES + 1))
    assert err.value.status_code == 413
    with pytest.raises(ValueError, match="PDF too large"):
        pdf_worker.extract(b"x" * (pdf_worker.MAX_BYTES + 1))


def test_parser_rejects_overload() -> None:
    assert documents.parser_slots.acquire(blocking=False)
    assert documents.parser_slots.acquire(blocking=False)
    try:
        with pytest.raises(HTTPException) as err:
            documents.parse_pdf(synthetic_pdf())
        assert err.value.status_code == 429
    finally:
        documents.parser_slots.release()
        documents.parser_slots.release()


def test_timeout_does_not_leak_worker_slots(monkeypatch: pytest.MonkeyPatch) -> None:
    data = synthetic_pdf()

    def timeout(*args: object, **kwargs: object) -> None:
        raise TimeoutExpired("pdf worker", 8)

    monkeypatch.setattr(documents, "run", timeout)
    for _ in range(3):
        with pytest.raises(HTTPException) as err:
            documents.parse_pdf(data)
        assert err.value.status_code == 422


@pytest.mark.skipif(not platform.startswith("linux"), reason="Linux worker limits")
def test_real_process_resource_caps() -> None:
    worker = Path(pdf_worker.__file__).resolve()
    script = (
        "import resource, runpy; "
        f"runpy.run_path({str(worker)!r})['limit_resources'](); "
        "print(resource.getrlimit(resource.RLIMIT_AS)[0]); "
        "print(resource.getrlimit(resource.RLIMIT_CPU)[0])"
    )
    result = run(
        [executable, "-I", "-c", script],
        capture_output=True,
        text=True,
        timeout=8,
        check=True,
    )
    memory, cpu = (int(value) for value in result.stdout.splitlines())
    assert 0 < memory <= pdf_worker.MAX_MEMORY
    assert 0 < cpu <= pdf_worker.MAX_CPU_SECONDS


def test_worker_rejects_oversized_selectable_page_without_silent_truncation() -> None:
    data = synthetic_pdf(b"A" * (pdf_worker.MAX_PAGE_CHARS + 1))
    with pytest.raises(ValueError, match="Extracted page text too large"):
        pdf_worker.extract(data)
    with pytest.raises(HTTPException) as err:
        documents.parse_pdf(data)
    assert err.value.status_code == 422
    accepted = synthetic_pdf(b"A" * pdf_worker.MAX_PAGE_CHARS)
    assert len(documents.parse_pdf(accepted)[0]) == pdf_worker.MAX_PAGE_CHARS
