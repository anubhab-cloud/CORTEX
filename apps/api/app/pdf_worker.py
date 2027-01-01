"""Read one bounded byte payload and emit only page text."""

import json
import sys
from io import BytesIO

MAX_BYTES = 2_000_000
MAX_PAGES = 120
MAX_PAGE_CHARS = 12_000
MAX_MEMORY = 384 * 1024**2
MAX_CPU_SECONDS = 6


def limit_resources() -> None:
    # The production container runs on Linux. Keep the parent's lower limits,
    # if any: parsing an untrusted document must not exhaust the API process.
    if sys.platform.startswith("linux"):
        import resource

        for key, cap in (
            (resource.RLIMIT_AS, MAX_MEMORY),
            (resource.RLIMIT_CPU, MAX_CPU_SECONDS),
        ):
            soft, hard = resource.getrlimit(key)
            limit = min(
                cap,
                soft if soft != resource.RLIM_INFINITY else cap,
                hard if hard != resource.RLIM_INFINITY else cap,
            )
            resource.setrlimit(key, (limit, limit))


def extract(data: bytes) -> list[str]:
    from pypdf import PdfReader

    if len(data) > MAX_BYTES:
        raise ValueError("PDF too large")
    reader = PdfReader(BytesIO(data), strict=True)
    if reader.is_encrypted or not 1 <= len(reader.pages) <= MAX_PAGES:
        raise ValueError("Unsupported page count or encryption")
    pages = []
    for page in reader.pages:
        stream = page.get_contents()
        if stream and len(stream.get_data()) > MAX_BYTES:
            raise ValueError("Content stream too large")
        text = (page.extract_text() or "").strip()
        if len(text) > MAX_PAGE_CHARS:
            raise ValueError("Extracted page text too large")
        pages.append(text)
    if not any(pages):
        raise ValueError("No extractable text")
    return pages


if __name__ == "__main__":
    try:
        limit_resources()
        sys.stdout.buffer.write(
            json.dumps(
                extract(sys.stdin.buffer.read(MAX_BYTES + 1)), ensure_ascii=False
            ).encode()
        )
    except Exception:  # noqa: BLE001 - malformed documents are quarantined to the worker
        sys.exit(2)
