"""Consent-driven, two-participant audio signaling. Media travels peer to peer."""

from datetime import datetime
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import text

from .auth import DB, Input, User
from .rooms import room_lock

router = APIRouter(prefix="/rooms")


class Description(Input):
    sdp: str = Field(min_length=10, max_length=12000)

    @field_validator("sdp")
    @classmethod
    def audio_only(cls, value: str) -> str:
        media = [
            line.split()[0] for line in value.splitlines() if line.startswith("m=")
        ]
        if not value.startswith("v=0") or media != ["m=audio"]:
            raise ValueError("One audio track is required")
        return value


class Offer(Description):
    recipient: UUID


class RoomCall(BaseModel):
    id: UUID
    caller: UUID
    recipient: UUID
    offer: str
    answer: str | None
    expires_at: datetime
    incoming: bool


def member(room: UUID, db: DB, user: User) -> UUID:
    value = db.scalar(
        text("SELECT id FROM study_room_members WHERE room_id=:r AND user_id=:u"),
        {"r": room, "u": user.id},
    )
    if not isinstance(value, UUID):
        raise HTTPException(404)
    return value


@router.get("/{room}/call")
def current(room: UUID, db: DB, user: User) -> RoomCall | None:
    mid = member(room, db, user)
    row = (
        db.execute(
            text("""SELECT *, recipient=:m AS incoming FROM study_room_calls
        WHERE room_id=:r AND :m IN (caller,recipient) AND expires_at>now()"""),
            {"r": room, "m": mid},
        )
        .mappings()
        .one_or_none()
    )
    return RoomCall.model_validate(row) if row else None


@router.post("/{room}/call", status_code=201)
def start(room: UUID, data: Offer, db: DB, user: User) -> RoomCall:
    room_lock(room, db)
    mid = member(room, db, user)
    if mid == data.recipient or not db.scalar(
        text("SELECT id FROM study_room_members WHERE room_id=:r AND id=:m"),
        {"r": room, "m": data.recipient},
    ):
        raise HTTPException(404)
    db.execute(
        text("DELETE FROM study_room_calls WHERE room_id=:r AND expires_at<=now()"),
        {"r": room},
    )
    row = (
        db.execute(
            text("""INSERT INTO study_room_calls(room_id,caller,recipient,offer)
        VALUES(:r,:m,:to,:s) ON CONFLICT(room_id) DO NOTHING RETURNING *,false AS incoming"""),
            {"r": room, "m": mid, "to": data.recipient, "s": data.sdp},
        )
        .mappings()
        .one_or_none()
    )
    if row is None:
        raise HTTPException(409)
    return RoomCall.model_validate(row)


@router.post("/{room}/call/{call}/answer", status_code=204)
def answer(room: UUID, call: UUID, data: Description, db: DB, user: User) -> None:
    room_lock(room, db)
    mid = member(room, db, user)
    if not db.scalar(
        text("""UPDATE study_room_calls SET answer=:s
        WHERE room_id=:r AND id=:c AND recipient=:m AND expires_at>now() AND answer IS NULL RETURNING id"""),
        {"r": room, "c": call, "m": mid, "s": data.sdp},
    ):
        raise HTTPException(404)


@router.delete("/{room}/call/{call}", status_code=204)
def end(room: UUID, call: UUID, db: DB, user: User) -> None:
    room_lock(room, db)
    mid = member(room, db, user)
    if not db.scalar(
        text(
            """DELETE FROM study_room_calls WHERE room_id=:r AND id=:c AND :m IN (caller,recipient) RETURNING id"""
        ),
        {"r": room, "c": call, "m": mid},
    ):
        raise HTTPException(404)
