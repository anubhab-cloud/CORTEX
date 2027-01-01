"""Short transactions keep events and cancellation visible during provider calls."""

from time import monotonic
from uuid import UUID

from fastapi import HTTPException
from psycopg.types.json import Jsonb
from sqlalchemy import Connection, Engine, text

from ..academic import access, profile
from ..auth import Account
from ..core import Settings
from ..cram import authorize
from .contracts import Ask, Component, PublicEvent, Run
from .course_answer import REFERENCE, direct_answer
from .history import owned, usage
from .provider import Meter, estimate
from .retrieval import Source
from .tools import language
from .webhooks import enqueue


class Stopped(Exception):
    pass


def begin(db: Connection, user: Account, cfg: Settings, ask: Ask) -> Run:
    uid = user.id
    db.execute(text("SELECT id FROM users WHERE id=:u FOR UPDATE"), {"u": uid})
    db.execute(
        text(
            "DELETE FROM conversations WHERE owner_id=:u AND updated_at<now()-:days*interval '1 day'"
        ),
        {"u": uid, "days": cfg.ai_retention_days},
    )
    owned(db, user, ask.conversation_id)
    if ask.general_ai:
        if (
            ask.use_ai
            or ask.advanced
            or ask.personal_subject_id
            or ask.lab
            or ask.page != "assistant"
            or ask.topic
            or ask.subject
        ):
            raise HTTPException(422)
        if not cfg.general_ai_ready or not db.scalar(
            text("SELECT to_regclass('groq_free_tutor_attempts') IS NOT NULL")
        ):
            raise HTTPException(503)
    if ask.personal_subject_id:
        authorize(ask.personal_subject_id, db, user)
    p = profile(db, user)
    if not p:
        raise HTTPException(409)
    if ask.topic:
        access(db, user, ask.topic)
    if ask.subject and ask.subject not in p.subjects:
        raise HTTPException(404)
    if (
        db.scalar(
            text(
                "SELECT count(*) FROM ai_usage WHERE owner_id=:u AND created_at>now()-interval '1 minute'"
            ),
            {"u": uid},
        )
        >= cfg.ai_requests_per_minute
    ):
        raise HTTPException(429)
    if ask.use_ai and not ask.personal_subject_id and cfg.ai_state != "configured":
        raise HTTPException(503)
    locale = language(ask.question, ask.language, p.language)
    row = (
        db.execute(
            text("""INSERT INTO ai_runs(id,owner_id,conversation_id,language,topic_id,mode)
    VALUES(coalesce(:rid,gen_random_uuid()),:u,:cid,:lang,:t,:mode) ON CONFLICT DO NOTHING RETURNING *"""),
            {
                "u": uid,
                "rid": ask.request_id,
                "cid": ask.conversation_id,
                "lang": locale,
                "t": ask.topic,
                "mode": "private sources" if ask.personal_subject_id else "workspace",
            },
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(409)
    db.execute(
        text("UPDATE conversations SET updated_at=now() WHERE id=:cid"),
        {"cid": ask.conversation_id},
    )
    db.execute(
        text("INSERT INTO messages(run_id,role,body) VALUES(:id,'user',:q)"),
        {"id": row.id, "q": ask.question},
    )
    db.execute(
        text("INSERT INTO ai_usage(owner_id,run_id) VALUES(:u,:id)"),
        {"u": uid, "id": row.id},
    )
    return Run.model_validate(row)


def reserve(
    db: Connection, user: Account, cfg: Settings, rid: UUID, model: str
) -> None:
    # Limit bytes in prompt construction. Reserve pessimistically before any network request.
    db.execute(text("SELECT id FROM users WHERE id=:u FOR UPDATE"), {"u": user.id})
    day = usage(db, user)
    budget = 32000 + cfg.ai_max_output_tokens + 512 + (8000 if cfg.ai_embeddings else 0)
    cost = estimate(model, Meter(32000, cfg.ai_max_output_tokens + 512, 8000))
    if model == "ensemble":
        # At most three bounded calls; no embeddings, tool calls or hidden retries.
        budget = 3 * (30000 + cfg.ai_max_output_tokens)
        cost = estimate(model, Meter(90000, 3 * cfg.ai_max_output_tokens))
    if (
        day.input_tokens
        + day.output_tokens
        + day.embedding_tokens
        + day.reserved_tokens
        + budget
        > cfg.ai_daily_token_limit
        or day.estimated_usd + cost > cfg.ai_daily_cost_limit
    ):
        raise HTTPException(429)
    db.execute(
        text("UPDATE ai_usage SET reserved=:n,estimate=:cost WHERE run_id=:id"),
        {"id": rid, "n": budget, "cost": cost},
    )


def record(
    db: Connection,
    rid: UUID,
    kind: str,
    summary: str,
    payload: dict[str, str | int],
    status: str,
) -> PublicEvent:
    data = (
        db.execute(
            text("""INSERT INTO ai_run_events(run_id,seq,kind,summary,payload)
    SELECT :id,coalesce(max(seq),0)+1,:kind,:summary,:data FROM ai_run_events WHERE run_id=:id RETURNING *"""),
            {"id": rid, "kind": kind, "summary": summary, "data": Jsonb(payload)},
        )
        .mappings()
        .one()
    )
    return PublicEvent(**data, status=status)


def cancel(
    db: Connection, user: Account, rid: UUID, webhook_enabled: bool = False
) -> PublicEvent | None:
    if db.scalar(
        text(
            "UPDATE ai_runs SET status='cancelled' WHERE id=:id AND owner_id=:u AND status='running' RETURNING id"
        ),
        {"u": user.id, "id": rid},
    ):
        db.execute(
            text("UPDATE ai_usage SET failed=true WHERE run_id=:id"), {"id": rid}
        )
        enqueue(db, rid, "run.cancelled", webhook_enabled)
        return record(db, rid, "run.cancelled", "Stopped", {}, "cancelled")
    return None


class Writer:
    def __init__(
        self,
        engine: Engine,
        user: Account,
        run: Run,
        model: str,
        token: str,
        webhook_enabled: bool = False,
    ) -> None:
        self.engine = engine
        self.user = user
        self.run = run
        self.model = model
        self.token = token
        self.webhook_enabled = webhook_enabled
        self.start = monotonic()
        self.first: int | None = None
        self.tool: int | None = None
        self.retrieval: int | None = None
        self.meter = Meter()
        self.body = ""
        self.blocks: list[Component] = []
        self.mode = run.mode
        self.called = False

    def elapsed(self) -> int:
        return int((monotonic() - self.start) * 1000)

    def active(self, db: Connection) -> None:
        if not db.scalar(
            text("""SELECT id FROM ai_runs WHERE id=:id AND owner_id=:u AND status='running'
        AND EXISTS(SELECT 1 FROM sessions WHERE digest=:d AND owner_id=:u AND expires_at>now()) FOR UPDATE"""),
            {"id": self.run.id, "u": self.user.id, "d": self.token},
        ):
            raise Stopped

    def emit(self, kind: str, summary: str, **payload: str | int) -> PublicEvent:
        with self.engine.begin() as db:
            self.active(db)
            if kind == "answer.delta":
                if self.first is None:
                    self.first = self.elapsed()
                self.body += str(payload["delta"])
            return record(db, self.run.id, kind, summary, payload, "running")

    def course_excerpt(self, passage: Source) -> PublicEvent:
        # Replay/history must reauthorize a course passage: store a reference rather
        # than duplicating its text in a durable delta or searchable message body.
        with self.engine.begin() as db:
            self.active(db)
            self.first = self.first if self.first is not None else self.elapsed()
            self.body = REFERENCE + passage.id
            event = record(
                db,
                self.run.id,
                "answer.delta",
                "Local course result",
                {"course_source": passage.id},
                "running",
            )
        event.payload["delta"] = direct_answer(passage)
        return event

    def finish(self, error: str = "") -> PublicEvent:
        rid = self.run.id
        status = "failed" if error else "completed"
        with self.engine.begin() as db:
            self.active(db)
            db.execute(
                text(
                    "UPDATE ai_runs SET status=:s,mode=:mode,topic_id=:t WHERE id=:id"
                ),
                {"s": status, "mode": self.mode, "t": self.run.topic_id, "id": rid},
            )
            db.execute(
                text(
                    "INSERT INTO messages(run_id,role,body,components) VALUES(:id,'assistant',:b,:c)"
                ),
                {
                    "id": rid,
                    "b": error or self.body,
                    "c": Jsonb(
                        []
                        if error
                        else [c.model_dump(mode="json") for c in self.blocks]
                    ),
                },
            )
            m = self.meter
            db.execute(
                text("""UPDATE ai_usage SET failed=:failed,total_ms=:total,first_ms=:first,retrieval_ms=:retrieval,tool_ms=:tool,
            input_tokens=:i,output_tokens=:o,embedding_tokens=:e,
            reserved=CASE WHEN :hold THEN reserved ELSE 0 END,estimate=CASE WHEN :hold THEN estimate ELSE :cost END
            WHERE run_id=:id"""),
                {
                    "id": rid,
                    "failed": bool(error),
                    "hold": self.called and (m.uncertain or bool(error)),
                    "total": self.elapsed(),
                    "first": self.first,
                    "retrieval": self.retrieval,
                    "tool": self.tool,
                    "i": m.incoming,
                    "o": m.outgoing,
                    "e": m.embedded,
                    "cost": estimate(self.model, m),
                },
            )
            enqueue(db, rid, "run." + status, self.webhook_enabled)
            return record(
                db,
                rid,
                "run." + status,
                error or "Response saved",
                {"mode": self.mode, "duration_ms": self.elapsed()},
                status,
            )
