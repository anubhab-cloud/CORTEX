"""Isolated image/PDF rasterization. Never imports API config or sends data."""

import base64
import json
import math
import os
import sys
from typing import TYPE_CHECKING, TypedDict

if TYPE_CHECKING:
    import pyvips  # type: ignore[import-untyped]


MAX_BYTES = 1_500_000
MAX_PAGES = 4
MAX_EDGE = 2200
MAX_PIXELS = 16_000_000
MAX_JPEG = 700_000
MAX_SELECTABLE_CHARS = 3_500
MAX_MEMORY = 384 * 1024**2
MAX_CPU_SECONDS = 10


class RasterPage(TypedDict):
    page: int
    jpeg: str
    selectable_text: str


def limit_resources() -> None:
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


def jpeg_page(image: "pyvips.Image", page: int, selectable: str) -> RasterPage:
    converted = image.thumbnail_image(MAX_EDGE, height=MAX_EDGE, size="down")
    converted = converted.colourspace("srgb")
    if converted.hasalpha():
        converted = converted.flatten(background=[255, 255, 255])
    # Materialize once: sequential decoder inputs cannot be replayed after a
    # first encoding when adapting quality to the provider's request limit.
    converted = converted.copy_memory()
    for quality in (90, 82, 70, 55):
        out = converted.jpegsave_buffer(Q=quality, strip=True, optimize_coding=True)
        if len(out) <= MAX_JPEG:
            return {
                "page": page,
                "jpeg": base64.b64encode(out).decode("ascii"),
                "selectable_text": selectable[:MAX_SELECTABLE_CHARS],
            }
    raise ValueError("Image too detailed for OCR")


def check_png(data: bytes) -> None:
    # The PNG loader can return the first frame of an APNG silently; reject
    # animated inputs and malformed chunk framing before opening the decoder.
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise ValueError("Invalid PNG")
    offset = 8
    while offset + 12 <= len(data):
        size = int.from_bytes(data[offset : offset + 4], "big")
        kind = data[offset + 4 : offset + 8]
        offset += size + 12
        if offset > len(data) or kind == b"acTL":
            raise ValueError("Invalid or animated PNG")
        if kind == b"IEND" and size == 0 and offset == len(data):
            return
    raise ValueError("Missing PNG terminator")


def rasterize(data: bytes, mime: str) -> list[RasterPage]:
    # Explicit JPEG/PNG decoders, never autodetect arbitrary formats.
    # Native workers still run under CPU, address-space and wall-clock caps.
    import pyvips

    pyvips.cache_set_max(0)
    if not 1 <= len(data) <= MAX_BYTES:
        raise ValueError("Invalid upload")
    if mime == "image/png":
        check_png(data)
        image = pyvips.Image.pngload_buffer(data, access="sequential", fail_on="error")
    elif mime == "image/jpeg":
        if not data.startswith(b"\xff\xd8\xff"):
            raise ValueError("Invalid JPEG")
        image = pyvips.Image.jpegload_buffer(data, access="sequential", fail_on="error")
    if mime in {"image/png", "image/jpeg"}:
        if not 0 < image.width * image.height <= MAX_PIXELS:
            raise ValueError("Image too large")
        return [jpeg_page(image, 1, "")]
    if mime != "application/pdf" or not data.startswith(b"%PDF-"):
        raise ValueError("Invalid PDF")

    import pypdfium2 as pdfium  # type: ignore[import-untyped]

    pages = []
    with pdfium.PdfDocument(data) as document:
        if not 1 <= len(document) <= MAX_PAGES:
            raise ValueError("Unsupported page count")
        for i in range(len(document)):
            page = document[i]
            try:
                width, height = page.get_size()
                if not (
                    0 < width <= 14_400
                    and 0 < height <= 14_400
                    and math.isfinite(width + height)
                ):
                    raise ValueError("Invalid page dimensions")
                scale = min(3.0, MAX_EDGE / max(width, height))
                if min(width, height) * scale < 1:
                    raise ValueError("Invalid page dimensions")
                # Selectable PDF text is local evidence, not another model's
                # prediction. PDFium returns exactly the page's own text layer.
                textpage = page.get_textpage()
                try:
                    selectable = (
                        textpage.get_text_range(
                            count=min(textpage.count_chars(), MAX_SELECTABLE_CHARS)
                        )
                        .replace("\x00", "")
                        .strip()
                    )
                finally:
                    textpage.close()
                bitmap = page.render(
                    scale=scale,
                    may_draw_forms=False,
                    rev_byteorder=True,
                    prefer_bgrx=True,
                )
                try:
                    if bitmap.mode != "RGBX" or bitmap.stride != bitmap.width * 4:
                        raise ValueError("Unexpected bitmap format")
                    image = (
                        pyvips.Image.new_from_memory(
                            bitmap.buffer, bitmap.width, bitmap.height, 4, "uchar"
                        )
                        .extract_band(0, n=3)
                        .copy(interpretation="srgb")
                    )
                    pages.append(jpeg_page(image, i + 1, selectable))
                finally:
                    bitmap.close()
            finally:
                page.close()
    return pages


if __name__ == "__main__":
    try:
        limit_resources()
        # Enforce the worker-local bound even when an isolated launcher supplies no environment.
        os.environ["VIPS_CONCURRENCY"] = "1"
        source = sys.stdin.buffer.read(MAX_BYTES + 1)
        sys.stdout.buffer.write(
            json.dumps(rasterize(source, sys.argv[1]), ensure_ascii=False).encode()
        )
    except ImportError:
        sys.exit(3)
    except Exception:  # noqa: BLE001 - malformed inputs quarantined to this subprocess
        sys.exit(2)
