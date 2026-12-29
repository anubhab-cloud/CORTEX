from datetime import date, datetime, timedelta
from math import ceil
from typing import Annotated, cast
from uuid import UUID

from fastapi import APIRouter, HTTPException
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field
from sqlalchemy import text

from .academic import access
from .auth import DB, Input, User
from .engines.planning import Action, Schedule, schedule
from .study import event

router = APIRouter()
Topics = Annotated[list[str], Field(min_length=1, max_length=17)]
REVIEW_MINUTES = 25


class PlanRequest(Input):
    deadline: date
    topics: Topics
    weekday_minutes: int = Field(ge=0, le=600)
    weekend_minutes: int = Field(ge=0, le=600)
    reserved_minutes: int = Field(default=0, ge=0, le=600)
    durations: dict[str, Annotated[int, Field(ge=5, le=240)]] = Field(
        default_factory=dict, max_length=17
    )


class Confirmation(Input):
    key: UUID


class Plan(BaseModel):
    id: UUID | None = None
    deadline: date
    schedule: Schedule


def curriculum(
    db: DB, user: User
) -> tuple[dict[str, Action], set[str], list[list[str]]]:
    ids = db.scalars(
        text("""SELECT t.id FROM topics t JOIN modules m ON m.id=t.module_id
        JOIN enrollments e ON e.subject_id=m.subject_id WHERE e.owner_id=:u ORDER BY t.id"""),
        {"u": user.id},
    ).all()
    edges = [
        list(row)
        for row in db.execute(
            text(
                "SELECT source,target FROM topic_edges WHERE target=ANY(:ids) ORDER BY source,target"
            ),
            {"ids": list(ids)},
        )
    ]
    known = set(
        db.scalars(
            text(
                "SELECT topic_id FROM progress WHERE owner_id=:u AND completed AND topic_id=ANY(:ids)"
            ),
            {"u": user.id, "ids": list(ids)},
        )
    )
    actions = {
        t: Action(t, REVIEW_MINUTES, frozenset(a for a, b in edges if b == t))
        for t in ids
    }
    return actions, known, edges


def lock(db: DB, user: User) -> None:
    db.execute(text("SELECT id FROM users WHERE id=:u FOR UPDATE"), {"u": user.id})


def latest_saved(db: DB, user: User) -> UUID | None:
    value = db.scalar(
        text(
            "SELECT id FROM study_plans WHERE owner_id=:u AND saved_at IS NOT NULL ORDER BY saved_at DESC,id LIMIT 1"
        ),
        {"u": user.id},
    )
    return UUID(str(value)) if value else None


@router.post("/plans/preview")
def preview(data: PlanRequest, db: DB, user: User) -> Plan:
    return build_preview(data, db, user, None)


@router.post("/plans/{pid}/recalculate")
def recalculate(pid: UUID, data: PlanRequest, db: DB, user: User) -> Plan:
    lock(db, user)
    if not db.scalar(
        text(
            "SELECT id FROM study_plans WHERE id=:id AND owner_id=:u AND saved_at IS NOT NULL"
        ),
        {"id": pid, "u": user.id},
    ):
        raise HTTPException(404)
    if latest_saved(db, user) != pid:
        raise HTTPException(409)
    return build_preview(data, db, user, pid)


def build_preview(data: PlanRequest, db: DB, user: User, parent: UUID | None) -> Plan:
    today = date.today()
    span = (data.deadline - today).days
    if not 1 <= span <= 60:
        raise HTTPException(422)
    actions, known, edges = curriculum(db, user)
    if not (set(data.topics) | data.durations.keys()) <= actions.keys():
        raise HTTPException(404)
    for topic, minutes in data.durations.items():
        actions[topic] = Action(topic, minutes, actions[topic].requires)
    days = [today + timedelta(days=i) for i in range(span)]
    result = schedule(
        actions,
        set(data.topics),
        known,
        [
            (
                d,
                max(
                    0,
                    (data.weekend_minutes if d.weekday() >= 5 else data.weekday_minutes)
                    - data.reserved_minutes,
                ),
            )
            for d in days
        ],
    )
    plan = Plan(deadline=data.deadline, schedule=result)
    if result.status == "feasible":
        lock(db, user)
        db.execute(
            text(
                "DELETE FROM study_plans WHERE owner_id=:u AND saved_at IS NULL AND created_at < now()-interval '30 minutes'"
            ),
            {"u": user.id},
        )
        plan.id = db.scalar(
            text(
                "INSERT INTO study_plans(owner_id,snapshot,basis,deadline) VALUES(:u,:s,:b,:d) RETURNING id"
            ),
            {
                "u": user.id,
                "s": Jsonb(result.model_dump(mode="json")),
                "b": Jsonb(
                    [
                        today.isoformat(),
                        sorted(actions),
                        sorted(known),
                        edges,
                        str(parent) if parent else None,
                    ]
                ),
                "d": data.deadline,
            },
        )
    return plan


@router.post("/plans/{pid}/confirm")
def confirm(pid: UUID, data: Confirmation, db: DB, user: User) -> Plan:
    lock(db, user)
    row = db.execute(
        text("""SELECT *,created_at>=now()-interval '30 minutes' AS fresh
        FROM study_plans WHERE id=:id AND owner_id=:u FOR UPDATE"""),
        {"id": pid, "u": user.id},
    ).one_or_none()
    if row is None:
        raise HTTPException(404)
    if row.saved_at:
        if row.confirm_key != data.key:
            raise HTTPException(409)
    else:
        actions, known, edges = curriculum(db, user)
        if not row.fresh or row.basis[:4] != [
            date.today().isoformat(),
            sorted(actions),
            sorted(known),
            edges,
        ]:
            raise HTTPException(409)
        if (
            len(row.basis) > 4
            and row.basis[4]
            and row.basis[4] != str(latest_saved(db, user))
        ):
            raise HTTPException(409)
        db.execute(
            text("UPDATE study_plans SET saved_at=now(),confirm_key=:k WHERE id=:id"),
            {"id": pid, "k": data.key},
        )
    return Plan(
        id=pid, deadline=row.deadline, schedule=Schedule.model_validate(row.snapshot)
    )


@router.get("/plans")
def plans(db: DB, user: User) -> list[Plan]:
    return [
        Plan(id=r.id, deadline=r.deadline, schedule=Schedule.model_validate(r.snapshot))
        for r in db.execute(
            text(
                "SELECT id,deadline,snapshot FROM study_plans WHERE owner_id=:u AND saved_at IS NOT NULL ORDER BY saved_at DESC,id LIMIT 10"
            ),
            {"u": user.id},
        )
    ]


class QuizRequest(Input):
    topics: Topics
    duration_minutes: int | None = Field(default=None, ge=1, le=60, strict=True)


class Question(BaseModel):
    topic: str
    prompt: str
    choices: list[str]


class Rubric(Question):
    answer: int
    explanation: str


class Quiz(BaseModel):
    id: UUID
    questions: list[Question]
    expires_at: datetime | None = None
    remaining_seconds: int | None = None
    draft_choices: list[int | None] | None = None
    can_resume: bool = True


class TimedChoice(Input):
    question: int = Field(ge=0, le=16, strict=True)
    choice: int | None = Field(ge=0, strict=True)


class Submission(Input):
    choices: list[Annotated[int, Field(ge=0, strict=True)]] = Field(
        min_length=1, max_length=17
    )


class Feedback(BaseModel):
    topic: str
    correct: bool
    answer: str
    explanation: str


class Grade(BaseModel):
    id: UUID
    score: int
    total: int
    feedback: list[Feedback]


def clock(db: DB) -> datetime:
    return cast(datetime, db.execute(text("SELECT clock_timestamp()")).scalar_one())


def quiz_view(
    identifier: UUID,
    rubrics: list[Rubric],
    now: datetime,
    expires_at: datetime | None = None,
    draft_choices: list[int | None] | None = None,
) -> Quiz:
    return Quiz(
        id=identifier,
        questions=[
            Question(topic=r.topic, prompt=r.prompt, choices=r.choices) for r in rubrics
        ],
        expires_at=expires_at,
        remaining_seconds=max(0, ceil((expires_at - now).total_seconds()))
        if expires_at
        else None,
        draft_choices=draft_choices,
    )


@router.get("/quizzes/active")
def active_quiz(db: DB, user: User) -> Quiz | None:
    row = db.execute(
        text("""SELECT id,rubric,expires_at,draft_choices FROM exam_quizzes
        WHERE owner_id=:u AND expires_at IS NOT NULL AND result IS NULL
        ORDER BY created_at DESC LIMIT 1"""),
        {"u": user.id},
    ).one_or_none()
    if row is None:
        return None
    rubrics = [Rubric.model_validate(r) for r in row.rubric]
    try:
        for rubric in rubrics:
            access(db, user, rubric.topic)
    except HTTPException as exc:
        if exc.status_code != 404:
            raise
        # Allow the owner to discard an inaccessible session without disclosing the
        # snapshot of a subject they are no longer enrolled in.
        return Quiz(
            id=row.id, questions=[], expires_at=row.expires_at, can_resume=False
        )
    return quiz_view(row.id, rubrics, clock(db), row.expires_at, row.draft_choices)


@router.delete("/quizzes/{qid}", status_code=204)
def discard_quiz(qid: UUID, db: DB, user: User) -> None:
    removed = db.execute(
        text("""DELETE FROM exam_quizzes WHERE id=:id AND owner_id=:u
        AND expires_at IS NOT NULL AND result IS NULL RETURNING id"""),
        {"id": qid, "u": user.id},
    ).scalar_one_or_none()
    if removed is None:
        raise HTTPException(404)


@router.post("/quizzes", status_code=201)
def quiz(data: QuizRequest, db: DB, user: User) -> Quiz:
    # A timed session must be resumed or finished, not silently replaced.
    if data.duration_minutes is not None:
        lock(db, user)
        if db.scalar(
            text("""SELECT 1 FROM exam_quizzes WHERE owner_id=:u
            AND expires_at IS NOT NULL AND result IS NULL"""),
            {"u": user.id},
        ):
            raise HTTPException(409)
    rubrics = []
    for topic in sorted(set(data.topics)):
        access(db, user, topic)
        row = db.execute(
            text("SELECT question,choices,answer,definition FROM topics WHERE id=:id"),
            {"id": topic},
        ).one()
        rubrics.append(
            Rubric(
                topic=topic,
                prompt=row.question,
                choices=row.choices,
                answer=row.answer,
                explanation=row.definition,
            )
        )
    now = clock(db)
    expires_at = (
        now + timedelta(minutes=data.duration_minutes)
        if data.duration_minutes
        else None
    )
    choices: list[int | None] | None = [None] * len(rubrics) if expires_at else None
    identifier = db.execute(
        text("""INSERT INTO exam_quizzes(owner_id,rubric,expires_at,draft_choices)
        VALUES(:u,:r,:e,:d) RETURNING id"""),
        {
            "u": user.id,
            "r": Jsonb([r.model_dump() for r in rubrics]),
            "e": expires_at,
            "d": Jsonb(choices) if choices is not None else None,
        },
    ).scalar_one()
    return quiz_view(identifier, rubrics, now, expires_at, choices)


@router.put("/quizzes/{qid}/answers")
def timed_answer(qid: UUID, data: TimedChoice, db: DB, user: User) -> Quiz:
    row = db.execute(
        text("""SELECT rubric,expires_at,draft_choices,result FROM exam_quizzes
        WHERE id=:id AND owner_id=:u FOR UPDATE"""),
        {"id": qid, "u": user.id},
    ).one_or_none()
    if row is None or row.expires_at is None:
        raise HTTPException(404)
    # clock_timestamp is evaluated after the row lock, unlike transaction-start now().
    now = clock(db)
    if row.result is not None or now >= row.expires_at:
        raise HTTPException(409)
    questions = [Rubric.model_validate(r) for r in row.rubric]
    if data.question >= len(questions):
        raise HTTPException(422)
    q = questions[data.question]
    for question in questions:
        access(db, user, question.topic)
    if data.choice is not None and data.choice >= len(q.choices):
        raise HTTPException(422)
    choices = list(row.draft_choices)
    choices[data.question] = data.choice
    db.execute(
        text("UPDATE exam_quizzes SET draft_choices=:d WHERE id=:id"),
        {"d": Jsonb(choices), "id": qid},
    )
    return quiz_view(qid, questions, now, row.expires_at, choices)


@router.post("/quizzes/{qid}/finish")
def finish_timed_quiz(qid: UUID, db: DB, user: User) -> Grade:
    row = db.execute(
        text("""SELECT rubric,expires_at,draft_choices,result FROM exam_quizzes
        WHERE id=:id AND owner_id=:u FOR UPDATE"""),
        {"id": qid, "u": user.id},
    ).one_or_none()
    if row is None or row.expires_at is None:
        raise HTTPException(404)
    if row.result is not None:
        return Grade.model_validate(row.result)
    questions = [Rubric.model_validate(r) for r in row.rubric]
    return score_quiz(qid, questions, list(row.draft_choices), db, user)


@router.post("/quizzes/{qid}/attempts")
def grade(qid: UUID, data: Submission, db: DB, user: User) -> Grade:
    row = db.execute(
        text(
            "SELECT rubric,responses,result,expires_at FROM exam_quizzes WHERE id=:id AND owner_id=:u FOR UPDATE"
        ),
        {"id": qid, "u": user.id},
    ).one_or_none()
    if row is None:
        raise HTTPException(404)
    if row.expires_at is not None:
        # Timed exams are graded from server-saved answers only.
        raise HTTPException(409)
    if row.result:
        if row.responses != data.choices:
            raise HTTPException(409)
        return Grade.model_validate(row.result)
    questions = [Rubric.model_validate(r) for r in row.rubric]
    if len(questions) != len(data.choices) or any(
        c >= len(q.choices) for q, c in zip(questions, data.choices, strict=True)
    ):
        raise HTTPException(422)
    return score_quiz(qid, questions, list(data.choices), db, user)


def score_quiz(
    qid: UUID,
    questions: list[Rubric],
    choices: list[int | None],
    db: DB,
    user: User,
) -> Grade:
    feedback = []
    for q, choice in zip(questions, choices, strict=True):
        access(db, user, q.topic)
        correct = choice == q.answer
        event(db, user, q.topic, "Practiced", choice, correct)
        if not correct:
            db.execute(
                text("""INSERT INTO revision_items(owner_id,topic_id,difficult)
                VALUES(:u,:t,true) ON CONFLICT(owner_id,topic_id) DO UPDATE SET difficult=true"""),
                {"u": user.id, "t": q.topic},
            )
        feedback.append(
            Feedback(
                topic=q.topic,
                correct=correct,
                answer=q.choices[q.answer],
                explanation=q.explanation,
            )
        )
    result = Grade(
        id=qid,
        score=sum(f.correct for f in feedback),
        total=len(feedback),
        feedback=feedback,
    )
    db.execute(
        text(
            "UPDATE exam_quizzes SET responses=:a,result=:r,submitted_at=now() WHERE id=:id"
        ),
        {
            "id": qid,
            "a": Jsonb(choices),
            "r": Jsonb(result.model_dump(mode="json")),
        },
    )
    return result


@router.get("/quizzes/attempts")
def attempts(db: DB, user: User) -> list[Grade]:
    return [
        Grade.model_validate(r)
        for r in db.scalars(
            text(
                "SELECT result FROM exam_quizzes WHERE owner_id=:u AND submitted_at IS NOT NULL ORDER BY submitted_at DESC,id LIMIT 10"
            ),
            {"u": user.id},
        )
    ]


class TopicEvidence(BaseModel):
    topic: str
    attempts: int
    correct: int
    recommendation: str


@router.get("/analytics/learning")
def analytics(db: DB, user: User) -> list[TopicEvidence]:
    rows = db.execute(
        text("""WITH recent AS (
      SELECT a.topic_id, a.correct,
        row_number() OVER(PARTITION BY a.topic_id ORDER BY a.id DESC) AS attempt
      FROM activity_events a JOIN topics t ON t.id=a.topic_id
      JOIN modules m ON m.id=t.module_id
      JOIN enrollments e ON e.owner_id=a.owner_id AND e.subject_id=m.subject_id
      WHERE a.owner_id=:u AND a.correct IS NOT NULL
    )
    SELECT topic_id, count(*) AS attempts, count(*) FILTER(WHERE correct) AS correct
    FROM recent WHERE attempt<=5 GROUP BY topic_id
    ORDER BY (count(*) FILTER(WHERE correct))::float/count(*), topic_id"""),
        {"u": user.id},
    )
    return [
        TopicEvidence(
            topic=r.topic_id,
            attempts=r.attempts,
            correct=r.correct,
            recommendation="Review foundations"
            if r.correct * 2 < r.attempts
            else "Try an application example"
            if r.attempts >= 3 and r.correct == r.attempts
            else "Continue concept practice",
        )
        for r in rows
    ]
