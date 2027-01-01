import json
import logging
from collections.abc import AsyncIterator, Awaitable, Callable
from contextlib import asynccontextmanager
from uuid import uuid4

import anyio
from fastapi import FastAPI, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.exc import TimeoutError as PoolTimeoutError
from starlette.exceptions import HTTPException

from . import academic, auth, documents, exams, lab, live, rooms, study, vision, viva
from .ai import actions, api, history
from .ai.webhooks import watch
from .core import Settings
from .cram import router as cram_router
from .cram_answer import router as cram_answer_router
from .cram_priority import router as cram_priority_router
from .database import pool
from .handwriting import router as handwriting_router
from .notes_ocr import router as notes_ocr_router
from .payment_trial import router as payment_trial_router
from .rate_limits import TARGETS, reserve_request, scope
from .room_calls import router as room_calls_router
from .routes import health, router
from .verification import router as verification_router

settings = Settings()


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    engine = pool(settings)
    app.state.db = engine
    try:
        async with anyio.create_task_group() as workers:
            if engine is not None and settings.chat_webhook_enabled:
                workers.start_soon(watch, engine, settings)
            try:
                yield
            finally:
                workers.cancel_scope.cancel()
    finally:
        if engine is not None:
            engine.dispose()


app = FastAPI(
    title="CORTEX",
    version="1.0",
    lifespan=lifespan,
    docs_url=None if settings.app_env == "production" else "/docs",
    redoc_url=None if settings.app_env == "production" else "/redoc",
    openapi_url=None if settings.app_env == "production" else "/openapi.json",
)
app.add_api_route("/health", health, methods=["GET"])
app.include_router(router, prefix="/api/v1")
app.state.settings = settings
app.include_router(auth.router, prefix="/api/v1")
app.include_router(academic.router, prefix="/api/v1")
app.include_router(study.router, prefix="/api/v1")
app.include_router(history.router, prefix="/api/v1")
app.include_router(actions.router, prefix="/api/v1")
app.include_router(lab.router, prefix="/api/v1")
app.include_router(exams.router, prefix="/api/v1")
app.include_router(documents.router, prefix="/api/v1")
app.include_router(notes_ocr_router, prefix="/api/v1")
app.include_router(live.router, prefix="/api/v1")
app.include_router(viva.router, prefix="/api/v1")
app.include_router(vision.router, prefix="/api/v1")
app.include_router(handwriting_router, prefix="/api/v1")
app.include_router(rooms.router, prefix="/api/v1")
app.include_router(payment_trial_router, prefix="/api/v1")
app.include_router(room_calls_router, prefix="/api/v1")
app.include_router(verification_router, prefix="/api/v1")
app.include_router(cram_router, prefix="/api/v1")
app.include_router(cram_answer_router, prefix="/api/v1")
app.include_router(cram_priority_router, prefix="/api/v1")
app.include_router(api.router, prefix="/api/v1")


def error(
    request: Request, status: int, message: str = "Request failed"
) -> JSONResponse:
    return JSONResponse(
        {
            "code": f"http_{status}",
            "message": message,
            "request_id": request.state.id,
        },
        status_code=status,
    )


@app.exception_handler(HTTPException)
async def http_error(request: Request, exc: HTTPException) -> Response:
    response = error(
        request,
        exc.status_code,
        "Too many requests. Retry later."
        if exc.status_code == 429
        else "Request failed",
    )
    if exc.status_code == 429:
        response.headers["Retry-After"] = (exc.headers or {}).get("Retry-After", "60")
    return response


@app.exception_handler(OperationalError)
@app.exception_handler(PoolTimeoutError)
async def database_unavailable(
    request: Request, exc: OperationalError | PoolTimeoutError
) -> Response:
    response = error(request, 503, "Database temporarily unavailable. Try again.")
    response.headers["Retry-After"] = "2"
    return response


@app.exception_handler(RequestValidationError)
async def invalid(request: Request, exc: RequestValidationError) -> Response:
    fields: list[str] = []
    for item in exc.errors()[:5]:
        loc = [str(part) for part in item.get("loc", ()) if part != "body"]
        label = ".".join(loc) if loc else "request"
        msg = str(item.get("msg", "Invalid value"))
        fields.append(f"{label}: {msg}")
    summary = "; ".join(fields) if fields else "Request failed"
    return error(request, 422, summary)


async def admitted(
    request: Request,
    call_next: Callable[[Request], Awaitable[Response]],
    route: str,
    target: str | None,
) -> Response:
    try:
        retry = await anyio.to_thread.run_sync(reserve_request, request, route, target)
    except (OperationalError, PoolTimeoutError, ProgrammingError):
        # A durable limiter must not silently fail open on serverless database
        # failure or missing migration. Leave public health probes available.
        response = error(
            request, 503, "Request checks temporarily unavailable. Try again."
        )
        response.headers["Retry-After"] = "2"
        return response
    if retry:
        response = error(request, 429, "Too many requests. Retry later.")
        response.headers["Retry-After"] = str(retry)
        return response
    return await call_next(request)


@app.middleware("http")
async def observe(
    request: Request, call_next: Callable[[Request], Awaitable[Response]]
) -> Response:
    request.state.id = uuid4().hex
    try:
        origin = request.headers.get("origin")
        if request.method not in {"GET", "HEAD", "OPTIONS"} and (
            request.headers.get("x-cortex") != "web"
            or (origin and origin not in settings.allowed_origins)
        ):
            response: Response = error(request, 403)
        else:
            route = scope(request.url.path)
            if route is None or request.method == "OPTIONS":
                response = await call_next(request)
            else:
                target = None
                # Small credential JSON only. Middleware does not consume or
                # parse uploads, provider requests, or OAuth callback payloads.
                if (
                    request.method == "POST"
                    and route.startswith("auth/")
                    and route[5:] in TARGETS
                ):
                    length = request.headers.get("content-length")
                    try:
                        too_large = length is not None and int(length) > 8192
                    except ValueError:
                        too_large = True
                    if too_large:
                        response = error(request, 413)
                    else:
                        body = await request.body()
                        if len(body) > 8192:
                            response = error(request, 413)
                        else:
                            try:
                                data = json.loads(body)
                                email = (
                                    data.get("email")
                                    if isinstance(data, dict)
                                    else None
                                )
                                if isinstance(email, str) and 1 <= len(email) <= 254:
                                    target = email.strip().lower()
                            except (UnicodeError, ValueError):
                                pass
                            response = await admitted(request, call_next, route, target)
                else:
                    response = await admitted(request, call_next, route, target)
    except Exception:  # noqa: BLE001 - redact unexpected errors at HTTP boundary
        response = error(request, 500)
    response.headers["X-Request-ID"] = request.state.id
    response.headers["Cache-Control"] = "no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "no-referrer"
    logging.getLogger("uvicorn.error").info(
        json.dumps(
            {
                "request_id": request.state.id,
                "status": response.status_code,
                "method": request.method,
                "route": getattr(request.scope.get("route"), "path", None),
            }
        )
    )
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_credentials=True,
    allow_headers=["X-Cortex", "X-Account", "Content-Type"],
    expose_headers=["X-Request-ID", "Retry-After"],
)
