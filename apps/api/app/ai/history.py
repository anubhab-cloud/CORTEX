from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query
from sqlalchemy import Connection, text

from ..auth import DB, Account, User
from .contracts import (
    Feedback,
    History,
    LabCard,
    Message,
    PublicEvent,
    Run,
    Thread,
    Title,
    Usage,
)
from .course_answer import REFERENCE, UNAVAILABLE, direct_answer
from .retrieval import Source, source

router = APIRouter()
Offset = Annotated[int, Query(ge=0)]


@router.delete("/conversations/private-source-replies", status_code=204)
def redact_private_replies(db: DB, user: User) -> None:
    runs = """SELECT id FROM ai_runs WHERE owner_id=:u AND mode='private sources'
        AND status<>'running'"""
    params = {"u": user.id}
    db.execute(
        text(
            "UPDATE messages SET body='Private PDF excerpts removed.', components='[]' "
            "WHERE role='assistant' AND run_id IN (" + runs + ")"
        ),
        params,
    )
    db.execute(
        text(
            "UPDATE ai_run_events SET payload=payload - 'delta' "
            "WHERE kind='answer.delta' AND run_id IN (" + runs + ")"
        ),
        params,
    )


def owned(db: Connection, user: Account, cid: UUID) -> Thread:
    row = (
        db.execute(
            text("SELECT * FROM conversations WHERE owner_id=:u AND id=:id"),
            {"u": user.id, "id": cid},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(404)
    return Thread.model_validate(row)


@router.post("/conversations", status_code=201)
def create(db: DB, user: User, data: Title) -> Thread:
    row = (
        db.execute(
            text(
                "INSERT INTO conversations(owner_id,title) VALUES(:u,:title) RETURNING *"
            ),
            {"u": user.id, "title": data.title},
        )
        .mappings()
        .one()
    )
    return Thread.model_validate(row)


@router.get("/conversations")
def threads(
    db: DB,
    user: User,
    q: Annotated[str, Query(max_length=100)] = "",
    offset: Offset = 0,
) -> list[Thread]:
    return [
        Thread.model_validate(r)
        for r in db.execute(
            text("""SELECT c.* FROM conversations c WHERE owner_id=:u AND
    (strpos(lower(title),lower(:q))>0 OR EXISTS (SELECT 1 FROM messages m JOIN ai_runs a ON a.id=m.run_id
    WHERE a.conversation_id=c.id AND strpos(lower(m.body),lower(:q))>0))
    ORDER BY updated_at DESC,id LIMIT 30 OFFSET :offset"""),
            {"u": user.id, "q": q, "offset": offset},
        ).mappings()
    ]


@router.put("/conversations/{cid}")
def rename(cid: UUID, data: Title, db: DB, user: User) -> Thread:
    db.execute(
        text(
            "UPDATE conversations SET title=:title,updated_at=now() WHERE id=:id AND owner_id=:u"
        ),
        {"title": data.title, "id": cid, "u": user.id},
    )
    return owned(db, user, cid)


@router.delete("/conversations/{cid}", status_code=204)
def remove(cid: UUID, db: DB, user: User) -> None:
    if not db.scalar(
        text("DELETE FROM conversations WHERE owner_id=:u AND id=:id RETURNING id"),
        {"id": cid, "u": user.id},
    ):
        raise HTTPException(404)


@router.get("/conversations/{cid}")
def history(cid: UUID, db: DB, user: User, offset: Offset = 0) -> History:
    thread = owned(db, user, cid)
    rows = (
        db.execute(
            text("""SELECT m.*,a.mode,a.status,a.language,
    CASE WHEN m.role='assistant' THEN a.feedback END feedback,
    CASE WHEN p.status='pending' AND p.expires_at<=now() THEN 'expired' ELSE p.status END action
    FROM messages m JOIN ai_runs a ON a.id=m.run_id LEFT JOIN pending_actions p ON p.run_id=a.id
    WHERE a.owner_id=:u AND a.conversation_id=:id ORDER BY m.id DESC LIMIT 40 OFFSET :offset"""),
            {"u": user.id, "id": cid, "offset": offset},
        )
        .mappings()
        .all()
    )
    messages = []
    for row in reversed(rows):
        entry = dict(row)
        current: dict[str, Source] = {}
        removed = False
        for block in row.components:
            if block["type"] == "confirmation":
                block["status"] = row.action
            if block["type"] == "sources":
                refreshed = []
                for saved in block["sources"]:
                    passage = source(db, user, saved["id"])
                    if passage is not None:
                        current[passage.id] = passage
                        refreshed.append(passage.model_dump(mode="json"))
                    else:
                        removed = True
                block["sources"] = refreshed
        if row.role == "assistant" and row.mode in {"lexical", "hybrid"}:
            if row.body.startswith(REFERENCE):
                key = row.body.removeprefix(REFERENCE)
                entry["body"] = (
                    direct_answer(current[key]) if key in current else UNAVAILABLE
                )
            if removed and any(b["type"] == "comparison" for b in row.components):
                # Withdraw the derived table too; remaining source cards can still be opened.
                entry["components"] = [
                    b for b in row.components if b["type"] != "comparison"
                ]
                entry["body"] = (
                    "Some course evidence for this comparison is no longer available."
                )
        messages.append(Message.model_validate(entry))
    return History(**thread.model_dump(), messages=messages)


@router.get("/runs/{rid}")
def run_info(rid: UUID, db: DB, user: User) -> Run:
    row = (
        db.execute(
            text("SELECT * FROM ai_runs WHERE id=:id AND owner_id=:u"),
            {"id": rid, "u": user.id},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(404)
    return Run.model_validate(row)


@router.get("/runs/{rid}/events")
def events(rid: UUID, db: DB, user: User, after: Offset = 0) -> list[PublicEvent]:
    run_info(rid, db, user)
    result = [
        PublicEvent.model_validate(r)
        for r in db.execute(
            text("""SELECT e.*,CASE WHEN kind IN ('run.completed','run.failed','run.cancelled') THEN split_part(kind,'.',2)
     ELSE 'running' END status FROM ai_run_events e WHERE run_id=:id AND seq>:seq ORDER BY seq LIMIT 500"""),
            {"id": rid, "seq": after},
        ).mappings()
    ]

    for event in result:
        key = event.payload.get("course_source")
        if event.kind == "answer.delta" and isinstance(key, str):
            passage = source(db, user, key)
            event.payload["delta"] = direct_answer(passage) if passage else UNAVAILABLE
    return result


@router.get("/sources/{key}")
def evidence(key: str, db: DB, user: User) -> Source:
    item = source(db, user, key)
    if not item:
        raise HTTPException(404)
    return item


@router.post("/ai/feedback", status_code=204)
def feedback(data: Feedback, db: DB, user: User) -> None:
    if not db.scalar(
        text(
            "UPDATE ai_runs SET feedback=:rating WHERE id=:id AND owner_id=:u AND status='completed' RETURNING id"
        ),
        {"rating": data.rating, "id": data.run_id, "u": user.id},
    ):
        raise HTTPException(404)


@router.get("/ai/usage")
def usage(db: DB, user: User) -> Usage:
    row = (
        db.execute(
            text("""SELECT count(*) requests,count(*) FILTER(WHERE failed) failures,
    coalesce(sum(input_tokens),0) input_tokens,coalesce(sum(output_tokens),0) output_tokens,
    coalesce(sum(embedding_tokens),0) embedding_tokens,coalesce(sum(reserved),0) reserved_tokens,
    coalesce(sum(estimate),0) estimated_usd,avg(first_ms) average_first_ms,avg(total_ms) average_total_ms,
    avg(retrieval_ms) average_retrieval_ms,avg(tool_ms) average_tool_ms
    FROM ai_usage WHERE owner_id=:u AND created_at>=date_trunc('day',now(),'UTC')"""),
            {"u": user.id},
        )
        .mappings()
        .one()
    )
    return Usage.model_validate(row)


@router.get("/lab/chat/{rid}")
def replay(rid: UUID, db: DB, user: User) -> LabCard:
    blocks = db.scalar(
        text(
            "SELECT components FROM messages m JOIN ai_runs a ON a.id=m.run_id WHERE a.id=:id AND a.owner_id=:u AND m.role='assistant'"
        ),
        {"id": rid, "u": user.id},
    )
    for block in blocks or []:
        if block["type"] == "laboratory":
            return LabCard.model_validate(block)
    raise HTTPException(404)
