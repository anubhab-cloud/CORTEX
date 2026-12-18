"""The browser returns only a proposal ID. Never accept edited tool arguments."""

from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from psycopg.types.json import Jsonb
from sqlalchemy import text

from ..academic import access
from ..auth import DB, Input, User
from ..study import Body, Revision, add_note, bookmark, queue
from .contracts import Action, Short

router = APIRouter()


class Proposal(Input):
    kind: Literal["revision", "bookmark", "note"]
    topic: Short
    resource: Short | None = None
    note: Body | None = None


class Decision(Input):
    pass


def available(db: DB, user: User, args: Proposal) -> None:
    access(db, user, args.topic)
    values = {"u": user.id, "t": args.topic, "r": args.resource}
    if args.kind == "bookmark":
        if not db.scalar(
            text("SELECT 1 FROM resources WHERE id=:r AND approved AND topic_id=:t"),
            values,
        ):
            raise HTTPException(404)
        query = "SELECT 1 FROM bookmarks WHERE owner_id=:u AND resource_id=:r"
    elif args.kind == "revision":
        query = "SELECT 1 FROM revision_items WHERE owner_id=:u AND topic_id=:t"
    else:
        query = "SELECT 1 FROM notes WHERE owner_id=:u AND topic_id=:t"
    if db.scalar(text(query), values):
        raise HTTPException(409)


def preview(db: DB, user: User, rid: UUID, args: Proposal, label: str) -> Action:
    available(db, user, args)
    row = (
        db.execute(
            text("""INSERT INTO pending_actions(owner_id,run_id,args) VALUES(:u,:id,:args)
    RETURNING id,status,expires_at"""),
            {"u": user.id, "id": rid, "args": Jsonb(args.model_dump(mode="json"))},
        )
        .mappings()
        .one()
    )
    return Action(**row, label=label)


def decide(db: DB, user: User, aid: UUID, confirm: bool) -> None:
    row = db.execute(
        text("""SELECT p.args,p.status,p.expires_at>clock_timestamp() valid,a.status state
    FROM pending_actions p JOIN ai_runs a ON a.id=p.run_id
    WHERE p.id=:id AND p.owner_id=:u FOR UPDATE OF p"""),
        {"id": aid, "u": user.id},
    ).first()
    if not row:
        raise HTTPException(404)
    if not row.valid or row.status != "pending" or row.state != "completed":
        raise HTTPException(409)
    if confirm:
        args = Proposal.model_validate(row.args)
        db.execute(text("SELECT id FROM users WHERE id=:u FOR UPDATE"), {"u": user.id})
        available(db, user, args)
        if args.kind == "bookmark" and args.resource:
            bookmark(args.resource, db, user)
        elif args.kind == "revision":
            queue(args.topic, Revision(difficult=False), db, user)
        elif args.kind == "note" and args.note:
            add_note(args.topic, args.note, db, user)
        else:
            raise HTTPException(422)
    db.execute(
        text("UPDATE pending_actions SET status=:status WHERE id=:id AND owner_id=:u"),
        {"id": aid, "u": user.id, "status": "confirmed" if confirm else "cancelled"},
    )


@router.post("/actions/{aid}/confirm", status_code=204)
def confirm_action(aid: UUID, db: DB, user: User, data: Decision) -> None:
    decide(db, user, aid, True)


@router.post("/actions/{aid}/cancel", status_code=204)
def cancel_action(aid: UUID, db: DB, user: User, data: Decision) -> None:
    decide(db, user, aid, False)
