from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field, StringConstraints
from sqlalchemy import text

from .academic import Language, access, profile
from .auth import DB, Input, User

router = APIRouter()


class State(BaseModel):
    topic_id: str
    completed: bool
    accessed_at: datetime | None
    revision: bool
    difficult: bool
    attempts: int
    status: Literal["Not started", "In progress", "Completed", "Needs revision"]


class Summary(BaseModel):
    completed: int
    total: int
    percentage: int


class Event(BaseModel):
    topic_id: str
    kind: str
    created_at: datetime
    correct: bool | None


class Note(BaseModel):
    id: UUID
    topic_id: str
    body: str


class Dashboard(BaseModel):
    progress: list[State]
    summary: Summary
    bookmarks: list[str]
    notes: list[Note]
    activity: list[Event]
    last_topic: str | None


class Context(BaseModel):
    user_id: UUID
    course: str
    subject: str
    module: str
    topic: str
    language: Language
    resources: list[str]
    progress: Summary
    revision: list[str]
    minutes: int
    style: str


class Completion(Input):
    completed: bool


class Practice(Input):
    choice: int = Field(ge=0, le=20)


class Result(BaseModel):
    correct: bool


class Revision(Input):
    difficult: bool


class Body(Input):
    body: Annotated[
        str,
        StringConstraints(
            strip_whitespace=True, min_length=1, max_length=5000, pattern=r"^[^\x00]+$"
        ),
    ]


def event(
    db: DB,
    user: User,
    topic: str,
    kind: str,
    choice: int | None = None,
    correct: bool | None = None,
) -> None:
    db.execute(
        text(
            "INSERT INTO activity_events(owner_id,topic_id,kind,choice,correct) VALUES(:u,:t,:kind,:choice,:correct)"
        ),
        {"u": user.id, "t": topic, "kind": kind, "choice": choice, "correct": correct},
    )


@router.get("/activity")
def activity(
    db: DB, user: User, offset: Annotated[int, Query(ge=0)] = 0
) -> list[Event]:
    return [
        Event.model_validate(r)
        for r in db.execute(
            text("""SELECT a.* FROM activity_events a JOIN topics t ON a.topic_id=t.id JOIN modules m ON m.id=t.module_id
    JOIN enrollments e ON e.subject_id=m.subject_id AND e.owner_id=a.owner_id WHERE a.owner_id=:u ORDER BY a.id DESC LIMIT 20 OFFSET :offset"""),
            {"u": user.id, "offset": offset},
        ).mappings()
    ]


@router.get("/progress")
def progress(db: DB, user: User) -> list[State]:
    return [
        State.model_validate(r)
        for r in db.execute(
            text("""SELECT t.id topic_id,coalesce(p.completed,false) completed,p.accessed_at,
    r.topic_id IS NOT NULL revision,coalesce(r.difficult,false) difficult,
    (SELECT count(*) FROM activity_events a WHERE a.owner_id=e.owner_id AND a.topic_id=t.id AND a.choice IS NOT NULL) attempts,
    CASE WHEN r.topic_id IS NOT NULL THEN 'Needs revision' WHEN p.completed THEN 'Completed'
    WHEN p.accessed_at IS NOT NULL THEN 'In progress' ELSE 'Not started' END status
    FROM enrollments e JOIN modules m ON m.subject_id=e.subject_id JOIN topics t ON t.module_id=m.id
    LEFT JOIN progress p ON p.topic_id=t.id AND p.owner_id=e.owner_id
    LEFT JOIN revision_items r ON r.topic_id=t.id AND r.owner_id=e.owner_id
    WHERE e.owner_id=:u ORDER BY t.id"""),
            {"u": user.id},
        ).mappings()
    ]


def summarize(states: list[State]) -> Summary:
    done = sum(s.completed for s in states)
    return Summary(
        completed=done,
        total=len(states),
        percentage=round(done * 100 / len(states)) if states else 0,
    )


@router.get("/dashboard")
def dashboard(db: DB, user: User) -> Dashboard:
    states = progress(db, user)
    ids = [s.topic_id for s in states]
    params = {"u": user.id, "ids": ids}
    recent = sorted((s.accessed_at, s.topic_id) for s in states if s.accessed_at)
    return Dashboard(
        progress=states,
        summary=summarize(states),
        last_topic=recent[-1][1] if recent else None,
        bookmarks=list(
            db.scalars(
                text(
                    "SELECT resource_id FROM bookmarks JOIN resources ON id=resource_id WHERE owner_id=:u AND approved AND topic_id=ANY(:ids) ORDER BY bookmarks.created_at DESC"
                ),
                params,
            )
        ),
        notes=[
            Note.model_validate(r)
            for r in db.execute(
                text(
                    "SELECT * FROM notes WHERE owner_id=:u AND topic_id=ANY(:ids) ORDER BY updated_at DESC"
                ),
                params,
            ).mappings()
        ],
        activity=activity(db, user),
    )


@router.get("/context/{topic}")
def context(topic: str, db: DB, user: User) -> Context:
    access(db, user, topic)
    settings = profile(db, user)
    if not settings:
        raise HTTPException(409)
    row = db.execute(
        text("""SELECT course_id,subject_id,module_id FROM topics t JOIN modules m ON t.module_id=m.id
    JOIN subjects s ON m.subject_id=s.id WHERE t.id=:t"""),
        {"t": topic},
    ).one()
    states = progress(db, user)
    return Context(
        user_id=user.id,
        course=row.course_id,
        subject=row.subject_id,
        module=row.module_id,
        topic=topic,
        language=settings.language,
        resources=list(
            db.scalars(
                text("SELECT id FROM resources WHERE approved AND topic_id=:t"),
                {"t": topic},
            )
        ),
        progress=summarize(states),
        revision=[s.topic_id for s in states if s.revision],
        minutes=settings.minutes,
        style=settings.style,
    )


@router.post("/topics/{topic}/visit", status_code=204)
def visit(topic: str, db: DB, user: User) -> None:
    access(db, user, topic)
    db.execute(
        text("""INSERT INTO progress(owner_id,topic_id,accessed_at) VALUES(:u,:t,now())
    ON CONFLICT(owner_id,topic_id) DO UPDATE SET accessed_at=now(),updated_at=now()"""),
        {"u": user.id, "t": topic},
    )
    event(db, user, topic, "Opened")


@router.put("/progress/{topic}", status_code=204)
def complete(topic: str, data: Completion, db: DB, user: User) -> None:
    access(db, user, topic)
    changed = db.scalar(
        text("""INSERT INTO progress(owner_id,topic_id,completed,accessed_at) VALUES(:u,:t,:c,now())
    ON CONFLICT(owner_id,topic_id) DO UPDATE SET completed=:c,updated_at=now() WHERE progress.completed<>:c RETURNING topic_id"""),
        {"u": user.id, "t": topic, "c": data.completed},
    )
    if changed:
        event(db, user, topic, "Completed" if data.completed else "Reopened")


@router.post("/topics/{topic}/practice")
def practice(topic: str, data: Practice, db: DB, user: User) -> Result:
    access(db, user, topic)
    row = db.execute(
        text("SELECT answer,cardinality(choices) size FROM topics WHERE id=:t"),
        {"t": topic},
    ).one()
    if data.choice >= row.size:
        raise HTTPException(422)
    correct = row.answer == data.choice
    event(db, user, topic, "Practiced", data.choice, correct)
    return Result(correct=correct)


@router.put("/revision/{topic}", status_code=204)
def queue(topic: str, data: Revision, db: DB, user: User) -> None:
    access(db, user, topic)
    db.execute(
        text("""INSERT INTO revision_items(owner_id,topic_id,difficult) VALUES(:u,:t,:d)
    ON CONFLICT(owner_id,topic_id) DO UPDATE SET difficult=:d"""),
        {"u": user.id, "t": topic, "d": data.difficult},
    )
    event(db, user, topic, "Marked difficult" if data.difficult else "Queued")


@router.delete("/revision/{topic}", status_code=204)
def revised(topic: str, db: DB, user: User) -> None:
    access(db, user, topic)
    if not db.scalar(
        text(
            "DELETE FROM revision_items WHERE owner_id=:u AND topic_id=:t RETURNING topic_id"
        ),
        {"u": user.id, "t": topic},
    ):
        raise HTTPException(404)
    event(db, user, topic, "Reviewed")


@router.put("/bookmarks/{resource}", status_code=204)
def bookmark(resource: str, db: DB, user: User) -> None:
    topic = db.scalar(
        text("SELECT topic_id FROM resources WHERE approved AND id=:r"), {"r": resource}
    )
    if not topic:
        raise HTTPException(404)
    access(db, user, topic)
    if db.scalar(
        text(
            "INSERT INTO bookmarks(owner_id,resource_id) VALUES(:u,:r) ON CONFLICT DO NOTHING RETURNING resource_id"
        ),
        {"u": user.id, "r": resource},
    ):
        event(db, user, topic, "Bookmarked")


@router.delete("/bookmarks/{resource}", status_code=204)
def unsave(resource: str, db: DB, user: User) -> None:
    if not db.scalar(
        text(
            "DELETE FROM bookmarks WHERE owner_id=:u AND resource_id=:r RETURNING resource_id"
        ),
        {"u": user.id, "r": resource},
    ):
        raise HTTPException(404)


@router.post("/topics/{topic}/notes", status_code=201)
def add_note(topic: str, data: Body, db: DB, user: User) -> Note:
    access(db, user, topic)
    row = (
        db.execute(
            text("""INSERT INTO notes(owner_id,topic_id,body) VALUES(:u,:t,:b)
    ON CONFLICT DO NOTHING RETURNING *"""),
            {"u": user.id, "t": topic, "b": data.body},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(409)
    return Note.model_validate(row)


@router.get("/notes/{note}")
def read_note(note: UUID, db: DB, user: User) -> Note:
    row = (
        db.execute(
            text("SELECT * FROM notes WHERE owner_id=:u AND id=:n"),
            {"u": user.id, "n": note},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(404)
    return Note.model_validate(row)


@router.put("/notes/{note}")
def edit_note(note: UUID, data: Body, db: DB, user: User) -> Note:
    row = (
        db.execute(
            text(
                "UPDATE notes SET body=:b,updated_at=now() WHERE owner_id=:u AND id=:n RETURNING *"
            ),
            {"u": user.id, "n": note, "b": data.body},
        )
        .mappings()
        .first()
    )
    if not row:
        raise HTTPException(404)
    return Note.model_validate(row)


@router.delete("/notes/{note}", status_code=204)
def delete_note(note: UUID, db: DB, user: User) -> None:
    if not db.scalar(
        text("DELETE FROM notes WHERE owner_id=:u AND id=:n RETURNING id"),
        {"u": user.id, "n": note},
    ):
        raise HTTPException(404)
