"""Private rooms, single-use invitations and optimistic board updates."""

from datetime import datetime
from secrets import token_urlsafe
from typing import Annotated, Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field, StringConstraints, TypeAdapter
from sqlalchemy import text

from .academic import access
from .auth import DB, Input, User, digest
from .engines.search import Graph
from .exams import Quiz, QuizRequest, quiz

router = APIRouter(prefix="/rooms")
Label = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=70)
]
Alias = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)
]
Body = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=1200)
]
MAX_MEMBERS = 8


class Create(Input):
    title: Label
    alias: Alias


class Join(Input):
    code: str = Field(min_length=32, max_length=64)
    alias: Alias


class Invite(BaseModel):
    code: str
    expires_at: datetime


class RoomItem(BaseModel):
    id: UUID
    title: str
    host: bool


class Member(BaseModel):
    id: UUID
    alias: str
    host: bool


class RoomMessage(BaseModel):
    id: int
    alias: str
    body: str
    created_at: datetime


class BoardNote(Input):
    type: Literal["note"]
    content: Body


class GraphCard(Input):
    type: Literal["graph"]
    title: Label
    graph: Graph


class PracticeCard(Input):
    type: Literal["practice"]
    title: Label
    topics: list[str] = Field(min_length=1, max_length=1)


Card = Annotated[BoardNote | GraphCard | PracticeCard, Field(discriminator="type")]


class Element(BaseModel):
    id: UUID
    card: Card


class Add(Input):
    action: Literal["add"]
    card: Card


class Remove(Input):
    action: Literal["remove"]
    id: UUID


class MoveCard(Input):
    action: Literal["move"]
    id: UUID
    position: int = Field(ge=0, le=19)


class EditBoardNote(Input):
    action: Literal["edit_note"]
    id: UUID
    content: Body


class BoardAction(Input):
    revision: int = Field(ge=0)
    change: Annotated[
        Add | Remove | MoveCard | EditBoardNote, Field(discriminator="action")
    ]


class Board(BaseModel):
    revision: int
    elements: list[Element]


class RoomView(RoomItem):
    self_id: UUID
    members: list[Member]
    messages: list[RoomMessage]
    board: Board


class Chat(Input):
    body: Body


elements = TypeAdapter(list[Element])


def room_lock(room: UUID, db: DB) -> None:
    if not db.scalar(
        text("SELECT id FROM study_rooms WHERE id=:r FOR UPDATE"), {"r": room}
    ):
        raise HTTPException(404)


def identity(room: UUID, db: DB, user: User) -> RoomItem:
    row = (
        db.execute(
            text("""SELECT r.id,r.title,r.owner_id=:u AS host
       FROM study_rooms r JOIN study_room_members m ON r.id=m.room_id
       WHERE r.id=:r AND m.user_id=:u"""),
            {"r": room, "u": user.id},
        )
        .mappings()
        .one_or_none()
    )
    if not row:
        raise HTTPException(404)
    return RoomItem.model_validate(row)


@router.post("", status_code=201)
def create(data: Create, db: DB, user: User) -> RoomItem:
    db.execute(text("SELECT id FROM users WHERE id=:u FOR UPDATE"), {"u": user.id})
    if (
        db.scalar(
            text("SELECT count(*) FROM study_rooms WHERE owner_id=:u"), {"u": user.id}
        )
        >= 10
    ):
        raise HTTPException(409)
    room = db.scalar(
        text("INSERT INTO study_rooms(owner_id,title) VALUES(:u,:t) RETURNING id"),
        {"u": user.id, "t": data.title},
    )
    db.execute(
        text("INSERT INTO study_room_members(room_id,user_id,alias) VALUES(:r,:u,:a)"),
        {"r": room, "u": user.id, "a": data.alias},
    )
    return RoomItem(id=room, title=data.title, host=True)


@router.get("")
def listing(db: DB, user: User) -> list[RoomItem]:
    return [
        RoomItem.model_validate(row)
        for row in db.execute(
            text("""SELECT r.id,r.title,r.owner_id=:u AS host
       FROM study_rooms r JOIN study_room_members m ON r.id=m.room_id WHERE m.user_id=:u
       ORDER BY m.joined_at DESC LIMIT 40"""),
            {"u": user.id},
        ).mappings()
    ]


@router.post("/{room}/invites", status_code=201)
def invitation(room: UUID, db: DB, user: User) -> Invite:
    room_lock(room, db)
    if not identity(room, db, user).host:
        raise HTTPException(403)
    db.execute(
        text("DELETE FROM study_room_invites WHERE room_id=:r AND expires_at<=now()"),
        {"r": room},
    )
    if (
        db.scalar(
            text("SELECT count(*) FROM study_room_invites WHERE room_id=:r"),
            {"r": room},
        )
        >= 8
    ):
        raise HTTPException(429)
    code = token_urlsafe(32)
    expiry = db.scalar(
        text(
            "INSERT INTO study_room_invites(digest,room_id) VALUES(:d,:r) RETURNING expires_at"
        ),
        {"r": room, "d": digest(code)},
    )
    return Invite(code=code, expires_at=expiry)


@router.post("/join")
def join(data: Join, db: DB, user: User) -> RoomItem:
    hashed = digest(data.code)
    room = db.scalar(
        text(
            "SELECT room_id FROM study_room_invites WHERE digest=:d AND expires_at>now()"
        ),
        {"d": hashed},
    )
    if not isinstance(room, UUID):
        raise HTTPException(404)
    room_lock(room, db)
    db.execute(text("SELECT id FROM users WHERE id=:u FOR UPDATE"), {"u": user.id})
    if (
        db.scalar(
            text("SELECT count(*) FROM study_room_members WHERE room_id=:r"),
            {"r": room},
        )
        >= MAX_MEMBERS
        or db.scalar(
            text("SELECT count(*) FROM study_room_members WHERE user_id=:u"),
            {"u": user.id},
        )
        >= 40
    ):
        raise HTTPException(409)
    if not db.scalar(
        text(
            "DELETE FROM study_room_invites WHERE digest=:d AND expires_at>now() RETURNING room_id"
        ),
        {"d": hashed},
    ):
        raise HTTPException(404)
    db.execute(
        text(
            "INSERT INTO study_room_members(room_id,user_id,alias) VALUES(:r,:u,:a) ON CONFLICT DO NOTHING"
        ),
        {"r": room, "u": user.id, "a": data.alias},
    )
    return identity(room, db, user)


@router.get("/{room}")
def state(room: UUID, db: DB, user: User) -> RoomView:
    item = identity(room, db, user)
    row = db.execute(
        text("SELECT revision,board FROM study_rooms WHERE id=:r"), {"r": room}
    ).one_or_none()
    if row is None:
        raise HTTPException(404)
    members = [
        Member.model_validate(r)
        for r in db.execute(
            text("""SELECT m.id,m.alias,m.user_id=r.owner_id AS host
      FROM study_room_members m JOIN study_rooms r ON r.id=m.room_id WHERE r.id=:r ORDER BY m.joined_at,m.id"""),
            {"r": room},
        ).mappings()
    ]
    messages = [
        RoomMessage.model_validate(r)
        for r in db.execute(
            text(
                "SELECT id,alias,body,created_at FROM study_room_messages WHERE room_id=:r ORDER BY id DESC LIMIT 40"
            ),
            {"r": room},
        ).mappings()
    ]
    return RoomView(
        **item.model_dump(),
        self_id=db.scalar(
            text("SELECT id FROM study_room_members WHERE room_id=:r AND user_id=:u"),
            {"r": room, "u": user.id},
        ),
        members=members,
        messages=list(reversed(messages)),
        board=Board(
            revision=row.revision, elements=elements.validate_python(row.board)
        ),
    )


@router.post("/{room}/board")
def board(room: UUID, data: BoardAction, db: DB, user: User) -> Board:
    room_lock(room, db)
    member = identity(room, db, user)
    row = db.execute(
        text("SELECT revision,board FROM study_rooms WHERE id=:r"), {"r": room}
    ).one()
    if row.revision != data.revision:
        raise HTTPException(409)
    cards = elements.validate_python(row.board)
    if isinstance(data.change, Add):
        if len(cards) >= 20:
            raise HTTPException(422)
        if isinstance(data.change.card, PracticeCard):
            if not member.host:
                raise HTTPException(403)
            for topic in data.change.card.topics:
                access(db, user, topic)
        cards.append(Element(id=uuid4(), card=data.change.card))
    else:
        target = next((c for c in cards if c.id == data.change.id), None)
        if target is None:
            raise HTTPException(404)
        if isinstance(target.card, PracticeCard) and not member.host:
            raise HTTPException(403)
        if isinstance(data.change, MoveCard):
            if data.change.position >= len(cards):
                raise HTTPException(422)
            cards.remove(target)
            cards.insert(data.change.position, target)
        elif isinstance(data.change, EditBoardNote):
            if not isinstance(target.card, BoardNote):
                raise HTTPException(422)
            target.card.content = data.change.content
        else:
            cards = [c for c in cards if c.id != data.change.id]
    db.execute(
        text("UPDATE study_rooms SET revision=revision+1,board=:b WHERE id=:r"),
        {"r": room, "b": Jsonb([c.model_dump(mode="json") for c in cards])},
    )
    return Board(revision=row.revision + 1, elements=cards)


@router.post("/{room}/quiz/{card}", status_code=201)
def practice(room: UUID, card: UUID, db: DB, user: User) -> Quiz:
    room_lock(room, db)
    identity(room, db, user)
    raw = db.scalar(text("SELECT board FROM study_rooms WHERE id=:r"), {"r": room})
    for item in elements.validate_python(raw):
        if item.id == card and isinstance(item.card, PracticeCard):
            return quiz(QuizRequest(topics=item.card.topics), db, user)
    raise HTTPException(404)


@router.post("/{room}/messages", status_code=201)
def discussion(room: UUID, data: Chat, db: DB, user: User) -> RoomMessage:
    room_lock(room, db)
    identity(room, db, user)
    if (
        db.scalar(
            text(
                "SELECT count(*) FROM study_room_messages WHERE room_id=:r AND created_at>now()-interval '1 minute'"
            ),
            {"r": room},
        )
        >= 60
    ):
        raise HTTPException(429)
    row = (
        db.execute(
            text("""INSERT INTO study_room_messages(room_id,alias,body)
       SELECT room_id,alias,:b FROM study_room_members WHERE room_id=:r AND user_id=:u RETURNING *"""),
            {"r": room, "u": user.id, "b": data.body},
        )
        .mappings()
        .one()
    )
    db.execute(
        text(
            "DELETE FROM study_room_messages WHERE room_id=:r AND id<(SELECT id FROM study_room_messages WHERE room_id=:r ORDER BY id DESC OFFSET 199 LIMIT 1)"
        ),
        {"r": room},
    )
    return RoomMessage.model_validate(row)


@router.delete("/{room}/members/{member}", status_code=204)
def remove(room: UUID, member: UUID, db: DB, user: User) -> None:
    room_lock(room, db)
    if not identity(room, db, user).host:
        raise HTTPException(403)
    if not db.scalar(
        text(
            "DELETE FROM study_room_members WHERE room_id=:r AND id=:m AND user_id<>:u RETURNING id"
        ),
        {"r": room, "m": member, "u": user.id},
    ):
        raise HTTPException(404)


@router.post("/{room}/leave", status_code=204)
def leave(room: UUID, db: DB, user: User) -> None:
    room_lock(room, db)
    if identity(room, db, user).host:
        raise HTTPException(409)
    db.execute(
        text("DELETE FROM study_room_members WHERE room_id=:r AND user_id=:u"),
        {"r": room, "u": user.id},
    )


@router.delete("/{room}", status_code=204)
def close(room: UUID, db: DB, user: User) -> None:
    room_lock(room, db)
    if not identity(room, db, user).host:
        raise HTTPException(403)
    db.execute(text("DELETE FROM study_rooms WHERE id=:r"), {"r": room})
