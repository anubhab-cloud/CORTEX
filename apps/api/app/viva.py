"""Local formative viva with inspectable course criteria."""

import re
from uuid import UUID

from fastapi import APIRouter, HTTPException
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field
from sqlalchemy import text

from .academic import access
from .auth import DB, Input, User
from .exams import Topics, analytics

router = APIRouter(prefix="/viva")


class Setup(Input):
    topics: Topics


class Prompt(BaseModel):
    topic: str
    prompt: str


class Criterion(Prompt):
    term: str
    definition: str
    example: str


class VivaReply(Input):
    index: int = Field(ge=0, le=5)
    answer: str = Field(min_length=1, max_length=2000)


class VivaTurn(BaseModel):
    topic: str
    answer: str
    cue: str
    cue_mentioned: bool
    reference: str
    next_step: str


class Viva(BaseModel):
    id: UUID
    index: int
    next_prompt: Prompt | None
    turns: list[VivaTurn]


def view(identifier: UUID, prompts: list[Criterion], turns: list[VivaTurn]) -> Viva:
    index = len(turns)
    upcoming = prompts[index] if index < len(prompts) else None
    return Viva(
        id=identifier,
        index=index,
        next_prompt=Prompt(topic=upcoming.topic, prompt=upcoming.prompt)
        if upcoming
        else None,
        turns=turns,
    )


@router.post("/sessions", status_code=201)
def start(data: Setup, db: DB, user: User) -> Viva:
    priorities = {e.topic: i for i, e in enumerate(analytics(db, user))}
    selected = sorted(set(data.topics), key=lambda t: (priorities.get(t, 99), t))
    for topic in selected:
        access(db, user, topic)
    prompts = []
    for topic in selected[:3]:
        row = db.execute(
            text("SELECT title,term,definition,example FROM topics WHERE id=:id"),
            {"id": topic},
        ).one()
        prompts.append(
            Criterion(
                topic=topic,
                prompt=f"Explain {row.title} in your own words. Give one example.",
                term=row.term,
                definition=row.definition,
                example=row.example,
            )
        )
    identifier = db.scalar(
        text("INSERT INTO viva_sessions(owner_id,prompts) VALUES(:u,:p) RETURNING id"),
        {"u": user.id, "p": Jsonb([p.model_dump() for p in prompts])},
    )
    return view(identifier, prompts, [])


@router.post("/{sid}/answer")
def reply(sid: UUID, data: VivaReply, db: DB, user: User) -> Viva:
    row = db.execute(
        text(
            "SELECT prompts,turns FROM viva_sessions WHERE id=:id AND owner_id=:u FOR UPDATE"
        ),
        {"id": sid, "u": user.id},
    ).one_or_none()
    if not row:
        raise HTTPException(404)
    prompts = [Criterion.model_validate(p) for p in row.prompts]
    turns = [VivaTurn.model_validate(t) for t in row.turns]
    answer = data.answer.strip()
    if not answer:
        raise HTTPException(422)
    if data.index < len(turns) and turns[data.index].answer == answer:
        return view(sid, prompts, turns)
    if data.index != len(turns) or data.index >= len(prompts):
        raise HTTPException(409)
    target = prompts[data.index]
    access(db, user, target.topic)

    def normalize(s: str) -> str:
        return re.sub(r"[^\w]+", " ", s.casefold()).strip()

    cue = normalize(target.term)
    found = bool(cue and (" " + cue + " ") in (" " + normalize(answer) + " "))
    follow_up = not found and not any(t.topic == target.topic for t in turns)
    if follow_up:
        prompts.insert(
            data.index + 1,
            target.model_copy(
                update={
                    "prompt": "Try a concrete example. What role does "
                    + target.term
                    + " play in it?"
                }
            ),
        )
    turns.append(
        VivaTurn(
            topic=target.topic,
            answer=answer,
            cue=target.term,
            cue_mentioned=found,
            reference=f"{target.definition} Example. {target.example}",
            next_step="Try the example follow-up."
            if follow_up
            else "Compare your explanation with the course reference.",
        )
    )
    db.execute(
        text("UPDATE viva_sessions SET prompts=:p, turns=:t WHERE id=:id"),
        {
            "id": sid,
            "p": Jsonb([p.model_dump() for p in prompts]),
            "t": Jsonb([t.model_dump() for t in turns]),
        },
    )
    return view(sid, prompts, turns)
