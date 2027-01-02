"""Optional, consent-based line preview from the public Eruku research Space."""

import base64
import json
import logging
import re
from collections import deque
from pathlib import Path
from threading import Lock, Semaphore
from time import monotonic
from typing import Literal
from urllib.parse import quote, unquote, urlsplit
from uuid import UUID

import httpx
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator

from .auth import Input, User
from .core import Settings

router = APIRouter(prefix="/handwriting")
SPACE = "https://carminezacc-eruku.hf.space"
API = "/call/generate_handwriting"
STYLE = Path(__file__).parent / "assets" / "eruku-style.png"
MAX_IMAGE = 1_500_000
logger = logging.getLogger(__name__)
attempts: deque[tuple[float, UUID]] = deque()
guard = Lock()
slots = Semaphore(1)


class HandwritingStatus(BaseModel):
    ready: bool


class PreviewInput(Input):
    text: str = Field(min_length=1, max_length=80)
    consent: Literal[True]

    @field_validator("text")
    @classmethod
    def single_line(cls, value: str) -> str:
        value = value.strip()
        if not re.fullmatch(r"[ -~]{1,80}", value):
            raise ValueError("Use one short English text line")
        return value


class HandwritingPreview(BaseModel):
    image_data_url: str
    text: str
    provider: Literal["Eruku"] = "Eruku"


def ready(cfg: Settings) -> bool:
    return bool(
        cfg.eruku_enabled and cfg.hf_token and cfg.hf_token.get_secret_value().strip()
    )


def image_mime(data: bytes | bytearray) -> str:
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"RIFF") and data[8:12] == b"WEBP":
        return "image/webp"
    raise ProviderFailure("image", "invalid_magic")


def bounded_response(client: httpx.Client, path: str) -> bytes:
    data = bytearray()
    with client.stream("GET", path) as response:
        response.raise_for_status()
        kind = response.headers.get("content-type", "").split(";", 1)[0].strip().lower()
        supported = {"image/png", "image/jpeg", "image/webp"}
        generic = {"", "application/octet-stream", "binary/octet-stream"}
        if kind not in supported | generic:
            raise ProviderFailure("image", "unsupported_content_type")
        length = response.headers.get("content-length")
        if length and (not length.isascii() or not length.isdigit()):
            raise ProviderFailure("image", "invalid_content_length")
        if length and int(length) > MAX_IMAGE:
            raise ProviderFailure("image", "image_size_limit")
        for chunk in response.iter_bytes():
            if len(data) + len(chunk) > MAX_IMAGE:
                raise ProviderFailure("image", "image_size_limit")
            data.extend(chunk)
    actual = image_mime(data)
    if kind in supported and actual != kind:
        raise ProviderFailure("image", "content_type_mismatch")
    return bytes(data)


def file_path(value: object) -> str:
    # Accept only bounded provider-owned temporary paths; never use any
    # arbitrary URL or path supplied by the Space to fetch a resource.
    if (
        not isinstance(value, str)
        or len(value) > 1024
        or not value.startswith("/tmp/gradio/")
        or ".." in value
        or not re.fullmatch(r"/tmp/gradio/[a-zA-Z0-9_./ -]+", value)
    ):
        raise ValueError("Untrusted temporary file path")
    return value


def output_file_path(value: object) -> str:
    if not isinstance(value, str) or not value:
        raise ProviderFailure("image", "missing_filedata_path")
    if not value.startswith("/tmp/gradio/"):
        raise ProviderFailure("image", "unsupported_non_gradio_path")
    try:
        return file_path(value)
    except ValueError:
        raise ProviderFailure("image", "unsafe_path_chars") from None


def safe_image_url(value: object) -> str:
    if not isinstance(value, dict):
        raise ProviderFailure("image", "missing_filedata_path")
    # FileData.path is the cache identifier. Gradio's optional URL may be
    # constructed from proxy/internal headers and is never authoritative.
    # Ignore it entirely when a path is supplied. Construct the download
    # URL on the hard-coded HTTPS origin and never follow redirects.
    if "path" in value:
        temp_path = output_file_path(value["path"])
        return SPACE + "/file=" + quote(temp_path, safe="/")

    # Legacy URL-only response: accept only an exact same-host file URL
    # and reconstruct its validated cache path on the same fixed origin.
    url = value.get("url")
    if (
        not isinstance(url, str)
        or len(url) > 2048
        or re.search(r"[\x00-\x20\x7f]", url)
    ):
        raise ProviderFailure("image", "missing_filedata_path")
    if url.startswith(("/file=", "/gradio_api/file=")):
        url = SPACE + url
    try:
        parsed = urlsplit(url)
        if (
            parsed.scheme not in {"http", "https"}
            or parsed.netloc.lower() != urlsplit(SPACE).netloc
            or parsed.query
            or parsed.fragment
        ):
            raise ProviderFailure("image", "missing_filedata_path")
        for prefix in ("/file=", "/gradio_api/file="):
            if parsed.path.startswith(prefix):
                temp_path = output_file_path(
                    unquote(parsed.path[len(prefix) :], errors="strict")
                )
                return SPACE + "/file=" + quote(temp_path, safe="/")
    except ValueError:
        raise ProviderFailure("image", "unsafe_path_chars") from None
    raise ProviderFailure("image", "missing_filedata_path")


class ProviderFailure(Exception):
    def __init__(self, stage: str, category: str, status: int | None = None) -> None:
        super().__init__("Handwriting provider request failed")
        self.stage = stage
        self.category = category
        self.status = status


def provider_category(payload: object) -> str:
    # Classification is intentionally lossy: upstream status text can echo
    # submitted content. Neither that string nor the raw payload is logged.
    raw = str(payload)[:4000].casefold()
    if any(key in raw for key in ("quota", "rate limit", "too many requests")):
        return "quota"
    if any(key in raw for key in ("unauthorized", "authentication", "invalid token")):
        return "authentication"
    if any(key in raw for key in ("gpu unavailable", "no gpu", "gpu is not available")):
        return "gpu_unavailable"
    return "provider_error"


def queue_payload(events: httpx.Response, deadline: float) -> object:
    event = ""
    lines: list[str] = []
    total = 0

    def finish() -> object:
        payload = "\n".join(lines)
        if event == "error":
            raise ProviderFailure("queue", provider_category(payload))
        if event == "complete":
            return json.loads(payload)
        return None

    for line in events.iter_lines():
        total += len(line) + 1
        if monotonic() > deadline or total > 64_000:
            raise ProviderFailure("queue", "timeout_or_size_limit")
        if line.startswith("event:"):
            event = line[6:].strip()
        elif line.startswith("data:"):
            lines.append(line[5:].lstrip())
        elif not line:
            if event in {"complete", "error"}:
                return finish()
            event = ""
            lines = []
    if event in {"complete", "error"}:
        return finish()
    raise ProviderFailure("queue", "incomplete_event_stream")


def render(cfg: Settings, text: str) -> HandwritingPreview:
    if cfg.hf_token is None:
        raise ProviderFailure("configuration", "missing_token")
    # Hugging Face's proxy uses this header for ZeroGPU allocation and strips
    # it before Space code. Do not forward a general Authorization credential
    # to the public Space itself.
    headers = {"X-HF-Authorization": "Bearer " + cfg.hf_token.get_secret_value()}
    stage = "upload"
    try:
        # Only a fixed synthetic reference and the explicitly submitted line
        # leave the app; no private style files or historical chat content.
        with httpx.Client(
            base_url=SPACE, headers=headers, timeout=15, follow_redirects=False
        ) as client:
            response = client.post(
                "/upload",
                files={"files": ("eruku-style.png", STYLE.read_bytes(), "image/png")},
            )
            response.raise_for_status()
            paths = response.json()
            if not isinstance(paths, list) or len(paths) != 1:
                raise ValueError("Invalid upload response")
            item = paths[0]
            path = file_path(item.get("path") if isinstance(item, dict) else item)
            stage = "submit"
            response = client.post(
                API,
                json={
                    "data": [
                        {
                            "path": path,
                            "orig_name": "eruku-style.png",
                            "mime_type": "image/png",
                            "meta": {"_type": "gradio.FileData"},
                        },
                        "Practice makes progress",
                        text,
                    ]
                },
            )
            response.raise_for_status()
            event_id = response.json().get("event_id")
            if not isinstance(event_id, str) or not re.fullmatch(
                r"[A-Za-z0-9_-]{1,100}", event_id
            ):
                raise ValueError("Invalid event ID")
            stage = "queue"
            deadline = monotonic() + 65
            with client.stream("GET", f"{API}/{event_id}", timeout=65) as events:
                events.raise_for_status()
                payload = queue_payload(events, deadline)
            if not isinstance(payload, list) or len(payload) != 2:
                raise ValueError("Invalid Gradio result")
            if not payload[0]:
                raise ProviderFailure("queue", provider_category(payload[1]))
            stage = "image"
            try:
                image_url = safe_image_url(payload[0])
            except (ValueError, TypeError):
                raise ProviderFailure("image", "unsafe_metadata") from None
            data = bounded_response(client, image_url)
    except ProviderFailure:
        raise
    except httpx.HTTPStatusError as exc:
        status = exc.response.status_code
        category = (
            "quota"
            if status == 429
            else "authentication"
            if status == 401
            else "access_denied"
            if status == 403
            else "upstream_http"
        )
        raise ProviderFailure(stage, category, status) from None
    except (TimeoutError, httpx.TimeoutException):
        raise ProviderFailure(stage, "timeout") from None
    except httpx.RequestError:
        raise ProviderFailure(stage, "network") from None
    except (ValueError, TypeError, KeyError):
        raise ProviderFailure(stage, "invalid_response") from None
    except OSError:
        raise ProviderFailure(stage, "local_io") from None
    mime = image_mime(data)
    return HandwritingPreview(
        image_data_url=f"data:{mime};base64," + base64.b64encode(data).decode("ascii"),
        text=text,
    )


@router.get("/status")
def status(request: Request, user: User) -> HandwritingStatus:
    return HandwritingStatus(ready=ready(request.app.state.settings))


@router.post("/preview", response_model=HandwritingPreview)
def preview(
    payload: PreviewInput, request: Request, user: User
) -> HandwritingPreview | JSONResponse:
    cfg: Settings = request.app.state.settings
    if not ready(cfg):
        raise HTTPException(503, "Handwriting trial not configured")
    # A local per-instance limit; the provider's free ZeroGPU quota is the
    # cross-instance cap. Never retry on errors or use a paid fallback.
    with guard:
        now = monotonic()
        while attempts and attempts[0][0] < now - 3600:
            attempts.popleft()
        if len(attempts) >= 4 or sum(uid == user.id for _, uid in attempts) >= 2:
            raise HTTPException(429, "Handwriting trial limit reached")
        if not slots.acquire(blocking=False):
            raise HTTPException(429, "A handwriting preview is already running")
        attempts.append((now, user.id))
    try:
        return render(cfg, payload.text)
    except ProviderFailure as exc:
        # Only controlled values are logged. Never log user text, URLs, the
        # token, Gradio status messages, response bodies, or the exception.
        logger.warning(
            "handwriting_provider_failure stage=%s category=%s status=%s",
            exc.stage,
            exc.category,
            exc.status,
        )
        # The generic app HTTPException handler intentionally suppresses
        # exception details. Return only the controlled stage/category here.
        status = 429 if exc.category == "quota" else 502
        return JSONResponse(
            {
                "code": f"http_{status}",
                "message": f"Trial unavailable ({exc.stage}: {exc.category}); use printable notes instead",
                "request_id": request.state.id,
            },
            status_code=status,
            headers={"Retry-After": "60"} if status == 429 else None,
        )
    except Exception:  # noqa: BLE001 - redact hosted Space details/credentials
        logger.warning("handwriting_provider_failure stage=unknown category=unexpected")
        raise HTTPException(
            502, "Trial unavailable; use printable notes instead"
        ) from None
    finally:
        slots.release()
