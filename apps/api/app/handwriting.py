"""Optional, consent-based line preview from the public Eruku research Space."""

import base64
import json
import re
from collections import deque
from pathlib import Path
from threading import Lock, Semaphore
from time import monotonic
from typing import Literal
from urllib.parse import urlsplit
from uuid import UUID

import httpx
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, field_validator

from .auth import Input, User
from .core import Settings

router = APIRouter(prefix="/handwriting")
SPACE = "https://carminezacc-eruku.hf.space"
API = "/call/generate_handwriting"
STYLE = Path(__file__).parent / "assets" / "eruku-style.png"
MAX_IMAGE = 512_000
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


def bounded_response(client: httpx.Client, path: str) -> bytes:
    data = bytearray()
    with client.stream("GET", path) as response:
        response.raise_for_status()
        kind = response.headers.get("content-type", "").split(";")[0]
        if kind not in {"image/png", "image/jpeg"}:
            raise ValueError("Non-image response")
        for chunk in response.iter_bytes():
            data.extend(chunk)
            if len(data) > MAX_IMAGE:
                raise ValueError("Image too large")
    if kind == "image/png" and data.startswith(b"\x89PNG\r\n\x1a\n"):
        return bytes(data)
    if kind == "image/jpeg" and data.startswith(b"\xff\xd8\xff"):
        return bytes(data)
    raise ValueError("Invalid image format")


def safe_image_url(value: object) -> str:
    if not isinstance(value, dict):
        raise TypeError("Missing generated image")
    url = value.get("url")
    if not isinstance(url, str) or len(url) > 2048:
        raise ValueError("Missing file URL")
    parsed = urlsplit(url)
    if (
        parsed.scheme != "https"
        or parsed.netloc != urlsplit(SPACE).netloc
        or not parsed.path.startswith(
            ("/file=/tmp/gradio/", "/gradio_api/file=/tmp/gradio/")
        )
        or ".." in parsed.path
        or "%" in parsed.path
        or parsed.query
        or parsed.fragment
    ):
        raise ValueError("Untrusted generated image URL")
    return url


def render(cfg: Settings, text: str) -> HandwritingPreview:
    if cfg.hf_token is None:
        raise ValueError("Missing token")
    headers = {"Authorization": "Bearer " + cfg.hf_token.get_secret_value()}
    # No private style files or historical chat content; only a fixed synthetic
    # reference and the exact explicitly submitted line leave the application.
    with httpx.Client(
        base_url=SPACE, headers=headers, timeout=15, follow_redirects=False
    ) as client:
        response = client.post(
            "/upload",
            files={"files": ("eruku-style.png", STYLE.read_bytes(), "image/png")},
        )
        response.raise_for_status()
        paths = response.json()
        if (
            not isinstance(paths, list)
            or len(paths) != 1
            or not isinstance(paths[0], str)
        ):
            raise ValueError("Invalid upload response")
        path = paths[0]
        if not path.startswith("/tmp/") or len(path) > 1024 or ".." in path:
            raise ValueError("Invalid reference path")
        response = client.post(
            API,
            json={
                "data": [
                    {
                        "path": path,
                        "orig_name": "eruku-style.png",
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
        deadline = monotonic() + 65
        event = ""
        payload: object = None
        total = 0
        with client.stream("GET", f"{API}/{event_id}", timeout=65) as events:
            events.raise_for_status()
            for line in events.iter_lines():
                total += len(line)
                if monotonic() > deadline or total > 64_000:
                    raise TimeoutError("Handwriting queue timeout")
                if line.startswith("event:"):
                    event = line[6:].strip()
                    if event == "error":
                        raise ValueError("Space generation failed")
                elif line.startswith("data:") and event == "complete":
                    payload = json.loads(line[5:].strip())
                    break
        if not isinstance(payload, list) or len(payload) != 2 or not payload[0]:
            raise ValueError("No generated image")
        data = bounded_response(client, safe_image_url(payload[0]))
    mime = "image/png" if data.startswith(b"\x89PNG") else "image/jpeg"
    return HandwritingPreview(
        image_data_url=f"data:{mime};base64," + base64.b64encode(data).decode("ascii"),
        text=text,
    )


@router.get("/status")
def status(request: Request, user: User) -> HandwritingStatus:
    return HandwritingStatus(ready=ready(request.app.state.settings))


@router.post("/preview")
def preview(payload: PreviewInput, request: Request, user: User) -> HandwritingPreview:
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
    except Exception:  # noqa: BLE001 - redact hosted Space details/credentials
        raise HTTPException(
            502, "Trial unavailable; use printable notes instead"
        ) from None
    finally:
        slots.release()
