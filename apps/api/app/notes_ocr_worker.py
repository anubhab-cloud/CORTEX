"""Isolated image/PDF rasterization. Never imports API config or sends data."""

import base64
import json
import math
import sys
import warnings
from io import BytesIO
from typing import TypedDict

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


def jpeg_page(image: object, page: int, selectable: str) -> RasterPage:
    from PIL import Image

    if not isinstance(image, Image.Image):
        raise TypeError("Invalid image")
    converted = image.convert("RGB")
    converted.thumbnail((MAX_EDGE, MAX_EDGE))
    for quality in (90, 82, 70, 55):
        out = BytesIO()
        converted.save(out, "JPEG", quality=quality, optimize=True)
        if len(out.getvalue()) <= MAX_JPEG:
            return {
                "page": page,
                "jpeg": base64.b64encode(out.getvalue()).decode("ascii"),
                "selectable_text": selectable[:MAX_SELECTABLE_CHARS],
            }
    raise ValueError("Image too detailed for OCR")


def rasterize(data: bytes, mime: str) -> list[RasterPage]:
    # Both native decoders are quarantined to a subprocess with input, page,
    # pixel, CPU, memory and wall-clock limits enforced by the parent.
    from PIL import Image, ImageOps

    if not 1 <= len(data) <= MAX_BYTES:
        raise ValueError("Invalid upload")
    if mime in {"image/png", "image/jpeg"}:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            with Image.open(BytesIO(data), formats=["PNG", "JPEG"]) as img:
                if img.format != ("PNG" if mime == "image/png" else "JPEG"):
                    raise ValueError("Invalid file type")
                if img.width * img.height > MAX_PIXELS:
                    raise ValueError("Image too large")
                if getattr(img, "n_frames", 1) != 1:
                    raise ValueError("Animated images unsupported")
                return [jpeg_page(ImageOps.exif_transpose(img), 1, "")]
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
                bitmap = page.render(scale=scale, may_draw_forms=False)
                try:
                    pages.append(jpeg_page(bitmap.to_pil(), i + 1, selectable))
                finally:
                    bitmap.close()
            finally:
                page.close()
    return pages


if __name__ == "__main__":
    try:
        limit_resources()
        source = sys.stdin.buffer.read(MAX_BYTES + 1)
        sys.stdout.buffer.write(
            json.dumps(rasterize(source, sys.argv[1]), ensure_ascii=False).encode()
        )
    except ImportError:
        sys.exit(3)
    except Exception:  # noqa: BLE001 - malformed inputs quarantined to this subprocess
        sys.exit(2)
