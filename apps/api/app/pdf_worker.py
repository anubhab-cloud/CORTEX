"""Read one bounded byte payload and emit only page text."""

import json
import sys
from io import BytesIO

from pypdf import PdfReader


def extract(data: bytes) -> list[str]:
    reader = PdfReader(BytesIO(data), strict=True)
    if reader.is_encrypted or not 1 <= len(reader.pages) <= 30:
        raise ValueError("Unsupported page count or encryption")
    pages = []
    for page in reader.pages:
        stream = page.get_contents()
        if stream and len(stream.get_data()) > 2_000_000:
            raise ValueError("Content stream too large")
        pages.append((page.extract_text() or "").strip()[:12000])
    if not any(pages):
        raise ValueError("No extractable text")
    return pages


if __name__ == "__main__":
    try:
        sys.stdout.buffer.write(
            json.dumps(
                extract(sys.stdin.buffer.read(2_000_001)), ensure_ascii=False
            ).encode()
        )
    except Exception:  # noqa: BLE001 - malformed documents are quarantined to the worker
        sys.exit(2)
