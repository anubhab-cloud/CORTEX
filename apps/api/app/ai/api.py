from collections.abc import AsyncIterator
from uuid import UUID

import anyio
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import text

from ..auth import DB, User, cookie, digest
from ..core import Settings
from .contracts import Ask, PublicEvent
from .evaluate import Evaluation, evaluate
from .provider import Gemini
from .runs import Writer, begin, cancel
from .service import turn

router = APIRouter()


class Availability(BaseModel):
    state: str
    model: str
    retrieval: str
    chunks: int
    retention_days: int
    daily_tokens: int
    daily_usd: float
    general_ai_ready: bool = False


@router.get("/ai/status")
def status(request: Request, db: DB, user: User, probe: bool = False) -> Availability:
    cfg: Settings = request.app.state.settings
    state = cfg.ai_state
    if probe and state == "configured" and cfg.ai_provider == "gemini":
        try:
            client = Gemini(cfg)
            try:
                state = "reachable" if client.health_check() else "unavailable"
            finally:
                client.close()
        except Exception:  # noqa: BLE001 - sanitized connectivity status
            state = "unavailable"
    row = db.execute(
        text("""SELECT count(*) total,count(*) FILTER(WHERE model=:m AND cardinality(embedding)=:n) ready FROM knowledge_chunks k JOIN topics t ON t.id=k.topic_id JOIN modules m ON m.id=t.module_id
    JOIN enrollments e ON e.subject_id=m.subject_id WHERE e.owner_id=:u"""),
        {"m": cfg.gemini_embedding_model, "n": cfg.embedding_dimension, "u": user.id},
    ).one()
    hybrid = (
        cfg.ai_provider == "gemini"
        and cfg.ai_embeddings
        and row.total > 0
        and row.total == row.ready
        and state in {"configured", "reachable"}
    )
    return Availability(
        state=state,
        model=(" + ".join(cfg.ensemble_providers) or "Multi-provider")
        if cfg.ai_provider == "ensemble"
        else cfg.gemini_text_model,
        retrieval="hybrid" if hybrid else "lexical",
        chunks=row.total,
        retention_days=cfg.ai_retention_days,
        daily_tokens=cfg.ai_daily_token_limit,
        daily_usd=cfg.ai_daily_cost_limit,
        general_ai_ready=cfg.general_ai_ready
        and bool(
            db.scalar(
                text("SELECT to_regclass('groq_free_tutor_attempts') IS NOT NULL")
            )
        ),
    )


@router.get("/ai/evaluation")
def report(user: User) -> Evaluation:
    return evaluate()


def prepare(request: Request, user: User, ask: Ask) -> Writer:
    cfg: Settings = request.app.state.settings
    engine = request.app.state.db
    with engine.begin() as db:
        stale = db.scalars(
            text(
                "SELECT id FROM ai_runs WHERE owner_id=:u AND status='running' AND created_at<now()-interval '5 minutes'"
            ),
            {"u": user.id},
        ).all()
        for rid in stale:
            cancel(db, user, rid, cfg.chat_webhook_enabled)
        run = begin(db, user, cfg, ask)
    return Writer(
        engine,
        user,
        run,
        "ensemble"
        if cfg.ai_provider == "ensemble"
        else (cfg.gemini_advanced_model if ask.advanced else cfg.gemini_text_model),
        digest(request.cookies.get(cookie, "")),
        cfg.chat_webhook_enabled,
    )


@router.post("/chat")
def chat(request: Request, user: User, ask: Ask) -> list[PublicEvent]:
    return list(turn(prepare(request, user, ask), ask, request.app.state.settings))


@router.post("/chat/stream")
def stream(request: Request, user: User, ask: Ask) -> StreamingResponse:
    writer = prepare(request, user, ask)

    async def events() -> AsyncIterator[str]:
        iterator = turn(writer, ask, request.app.state.settings)
        try:
            while True:
                event = await anyio.to_thread.run_sync(next, iterator, None)
                if event is None:
                    break
                yield f"id: {event.seq}\ndata: {event.model_dump_json()}\n\n"
        finally:
            with anyio.CancelScope(shield=True):
                await anyio.to_thread.run_sync(iterator.close)

                # Closing an unstarted generator does not run its finally block.
                # Ensure a disconnect before the first frame cannot strand a turn.
                def cancel_remaining() -> None:
                    with writer.engine.begin() as db:
                        cancel(db, user, writer.run.id, writer.webhook_enabled)

                await anyio.to_thread.run_sync(cancel_remaining)

    return StreamingResponse(
        events(), media_type="text/event-stream", headers={"X-Accel-Buffering": "no"}
    )


@router.post("/runs/{rid}/cancel")
def stop(rid: UUID, db: DB, user: User, request: Request) -> PublicEvent:
    cfg: Settings = request.app.state.settings
    result = cancel(db, user, rid, cfg.chat_webhook_enabled)
    if result is None:
        raise HTTPException(404)
    return result
