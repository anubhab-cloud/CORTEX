"""Private subject retrieval and source-based recall practice."""

import re
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field
from sqlalchemy import Connection, text

from .ai.retrieval import terms
from .auth import DB, Account, Input, User

router = APIRouter(prefix="/cram")


class SubjectInput(Input):
    title: str = Field(min_length=1, max_length=70)
    syllabus: str = Field(default="", max_length=4000)


class PersonalSubject(SubjectInput):
    id: UUID


class SourceInput(Input):
    document_id: UUID
    kind: Literal["theory", "pyq"]
    paper_year: int | None = Field(default=None, ge=1900, le=2100)


class PersonalSource(SourceInput):
    name: str


class PaperQuestion(Input):
    question: str = Field(min_length=3, max_length=700)
    marks: int | None = Field(default=None, ge=1, le=100)


class StudyInput(Input):
    topic: str = Field(min_length=2, max_length=160)


class PassageHit(BaseModel):
    document_id: UUID
    name: str
    page: int
    excerpt: str
    paper_year: int | None = None
    marks: int | None = None


class PracticePrompt(BaseModel):
    id: UUID
    question: str


class StudyResult(BaseModel):
    theory: list[PassageHit]
    questions: list[PassageHit]
    practice: PracticePrompt | None = None


class PracticeAnswer(Input):
    answer: str = Field(min_length=1, max_length=160)


class PracticeResult(BaseModel):
    correct: bool
    answer: str
    source: PassageHit


class StudyEvidence(BaseModel):
    topic: str
    attempted: int
    correct: int
    first_correct: bool
    latest_correct: bool
    reminder: PassageHit | None = None


def authorize(sid: UUID, db: Connection, user: Account) -> None:
    if not db.scalar(
        text("SELECT id FROM personal_subjects WHERE id=:s AND owner_id=:u"),
        {"s": sid, "u": user.id},
    ):
        raise HTTPException(404)


@router.get("/subjects")
def subjects(db: DB, user: User) -> list[PersonalSubject]:
    return [
        PersonalSubject.model_validate(r)
        for r in db.execute(
            text(
                "SELECT id,title,syllabus FROM personal_subjects WHERE owner_id=:u ORDER BY title"
            ),
            {"u": user.id},
        ).mappings()
    ]


@router.post("/subjects", status_code=201)
def create(data: SubjectInput, db: DB, user: User) -> PersonalSubject:
    name = data.title.strip()
    if not name:
        raise HTTPException(422)
    db.execute(text("SELECT id FROM users WHERE id=:u FOR UPDATE"), {"u": user.id})
    if (
        db.scalar(
            text("SELECT count(*) FROM personal_subjects WHERE owner_id=:u"),
            {"u": user.id},
        )
        >= 50
    ):
        raise HTTPException(409)
    result = db.scalar(
        text(
            "INSERT INTO personal_subjects(owner_id,title,syllabus) VALUES(:u,:t,:s) ON CONFLICT DO NOTHING RETURNING id"
        ),
        {"u": user.id, "t": name, "s": data.syllabus},
    )
    if not result:
        raise HTTPException(409)
    return PersonalSubject(id=result, title=name, syllabus=data.syllabus)


@router.delete("/subjects/{sid}", status_code=204)
def delete(sid: UUID, db: DB, user: User) -> None:
    if not db.scalar(
        text("DELETE FROM personal_subjects WHERE id=:s AND owner_id=:u RETURNING id"),
        {"s": sid, "u": user.id},
    ):
        raise HTTPException(404)


@router.post("/subjects/{sid}/sources", status_code=204)
def attach(sid: UUID, data: SourceInput, db: DB, user: User) -> None:
    authorize(sid, db, user)
    if not db.scalar(
        text("SELECT id FROM study_documents WHERE id=:d AND owner_id=:u"),
        {"d": data.document_id, "u": user.id},
    ):
        raise HTTPException(404)
    db.execute(
        text("""INSERT INTO personal_sources VALUES(:s,:d,:k,:y)
        ON CONFLICT(subject_id,document_id) DO UPDATE SET kind=:k,paper_year=:y"""),
        {
            "s": sid,
            "d": data.document_id,
            "k": data.kind,
            "y": data.paper_year if data.kind == "pyq" else None,
        },
    )


@router.get("/subjects/{sid}/sources")
def sources(sid: UUID, db: DB, user: User) -> list[PersonalSource]:
    authorize(sid, db, user)
    return [
        PersonalSource.model_validate(r)
        for r in db.execute(
            text("""SELECT s.document_id,d.name,s.kind,s.paper_year FROM personal_sources s
        JOIN study_documents d ON d.id=s.document_id
        WHERE s.subject_id=:s AND d.owner_id=:u ORDER BY d.name,d.id"""),
            {"s": sid, "u": user.id},
        ).mappings()
    ]


@router.put("/subjects/{sid}/sources/{doc}/pages/{page}/question", status_code=204)
def save_paper_question(
    sid: UUID, doc: UUID, page: int, data: PaperQuestion, db: DB, user: User
) -> None:
    authorize(sid, db, user)
    row = db.scalar(
        text("""INSERT INTO personal_paper_questions(subject_id,document_id,page,question,marks)
            SELECT s.subject_id,s.document_id,p.page,:question,:marks
            FROM personal_sources s JOIN study_documents d ON d.id=s.document_id
            JOIN study_document_pages p ON p.document_id=d.id
            WHERE s.subject_id=:s AND s.document_id=:d AND p.page=:p AND s.kind='pyq' AND d.owner_id=:u
            ON CONFLICT (subject_id,document_id,page) DO UPDATE
            SET question=excluded.question,marks=excluded.marks RETURNING page"""),
        {
            "s": sid,
            "d": doc,
            "p": page,
            "u": user.id,
            "question": data.question,
            "marks": data.marks,
        },
    )
    if row is None:
        raise HTTPException(404)


# A numeric label alone is ambiguous (e.g. "30 minutes"). Require either
# punctuation, a compound label such as 2(a), or the explicit Q prefix.
QUESTION = re.compile(
    r"^(?:(?:q(?:uestion)?[ \t]*\.?[ \t]*)?"
    r"(?:\(\d{1,2}\)|\d{1,2}[.):]?(?P<part>[ \t]*(?:\([a-z]\)|[a-z][.):]))|\d{1,2}[.):])"
    r"|q(?:uestion)?[ \t]*\.?[ \t]*\d{1,2})(?=[ \t]|$)",
    re.IGNORECASE,
)
SUBPART = re.compile(r"^(?:\([a-z]\)|[a-z][.):])(?=[ \t]|$)", re.IGNORECASE)
MARKS = re.compile(r"(?i)(\d{1,2})\s*(?:marks?|pts?)\b")


def excerpts(body: str, kind: str) -> list[str]:
    if kind == "pyq":
        blocks: list[list[str]] = []
        in_parts = False
        heading_only = False
        for raw in body.splitlines():
            line = raw.strip()
            if not line:
                continue
            header = QUESTION.match(line)
            if header:
                heading_only = line == header[0]
                in_parts = bool(header["part"]) or heading_only
                blocks.append([line])
            elif in_parts and not heading_only and SUBPART.match(line):
                blocks.append([line])
            elif blocks:
                # Plain a)/b) options belong to the current multiple-choice
                # question. Only a multipart question opens new lettered prompts.
                blocks[-1].append(line)
                if heading_only:
                    in_parts = bool(SUBPART.match(line))
                    heading_only = False
        return [" ".join(" ".join(block).split())[:700] for block in blocks]
    return [" ".join(body[i : i + 650].split()) for i in range(0, len(body), 520)]


def find_passages(
    sid: UUID, topic: str, db: Connection, user: Account
) -> tuple[list[PassageHit], list[PassageHit]]:
    authorize(sid, db, user)
    words = terms(topic)
    if not words:
        return [], []
    matched: dict[str, list[tuple[int, PassageHit]]] = {"theory": [], "pyq": []}
    for row in db.execute(
        text("""SELECT d.id,d.name,p.page,p.body,s.kind,s.paper_year,q.question,q.marks
        FROM personal_sources s JOIN study_documents d ON d.id=s.document_id JOIN study_document_pages p ON p.document_id=d.id
        LEFT JOIN personal_paper_questions q ON q.subject_id=s.subject_id AND q.document_id=d.id AND q.page=p.page
        WHERE s.subject_id=:s AND d.owner_id=:u ORDER BY d.id,p.page"""),
        {"s": sid, "u": user.id},
    ):
        tagged = (
            [(row.question, row.marks)] if row.kind == "pyq" and row.question else []
        )
        for excerpt, tagged_marks in tagged + [
            (item, None)
            for item in excerpts(row.body, row.kind)
            if item != row.question
        ]:
            score = len(words & terms(excerpt))
            if score:
                mark = MARKS.search(excerpt) if row.kind == "pyq" else None
                matched[row.kind].append(
                    (
                        score,
                        PassageHit(
                            document_id=row.id,
                            name=row.name,
                            page=row.page,
                            excerpt=excerpt,
                            paper_year=row.paper_year,
                            marks=tagged_marks
                            if tagged_marks is not None
                            else int(mark[1])
                            if mark
                            else None,
                        ),
                    )
                )
    return (
        [item for _, item in sorted(matched["theory"], key=lambda x: -x[0])[:6]],
        [item for _, item in sorted(matched["pyq"], key=lambda x: -x[0])[:6]],
    )


@router.post("/subjects/{sid}/study")
def study(sid: UUID, data: StudyInput, db: DB, user: User) -> StudyResult:
    theory, questions = find_passages(sid, data.topic, db, user)
    words = terms(data.topic)
    topic = " ".join(data.topic.casefold().split())
    practice = None
    # Use only a sentence that appears in the student's uploaded notes.
    candidates: dict[str, tuple[PassageHit, str]] = {}
    for source in theory:
        for sentence in re.split(r"(?<=[.!?])\s+", source.excerpt):
            if not 25 <= len(sentence) <= 260:
                continue
            answer = next(
                (m for m in re.finditer(r"[\w-]{3,}", sentence) if terms(m[0]) & words),
                None,
            )
            if answer:
                clue = sentence[: answer.start()] + "____" + sentence[answer.end() :]
                candidates.setdefault(clue, (source, answer[0]))
    if candidates:
        params = {"s": sid, "t": topic}
        db.execute(
            text("SELECT id FROM personal_subjects WHERE id=:s FOR UPDATE"), params
        )
        # Keep a pending prompt reusable across refreshes, but discard older drafts.
        db.execute(
            text("""DELETE FROM personal_practice WHERE subject_id=:s
                AND answered_at IS NULL AND created_at < now() - interval '1 day'"""),
            params,
        )
        drafts = db.execute(
            text("""SELECT id,prompt->>'question' AS clue,prompt->'source'->>'document_id' AS doc
                FROM personal_practice WHERE subject_id=:s AND topic=:t
                AND answered_at IS NULL ORDER BY created_at DESC LIMIT 1"""),
            params,
        ).one_or_none()
        if (
            drafts
            and drafts.clue in candidates
            and str(candidates[drafts.clue][0].document_id) == drafts.doc
        ):
            return StudyResult(
                theory=theory,
                questions=questions,
                practice=PracticePrompt(id=drafts.id, question=drafts.clue),
            )
        attempted = db.scalar(
            text("""SELECT count(*) FROM personal_practice
                WHERE subject_id=:s AND topic=:t AND answered_at IS NOT NULL"""),
            params,
        )
        clue, (source, answer_text) = list(candidates.items())[
            (attempted or 0) % len(candidates)
        ]
        if not db.scalar(
            text(
                "SELECT id FROM study_documents WHERE id=:d AND owner_id=:u FOR KEY SHARE"
            ),
            {"d": source.document_id, "u": user.id},
        ):
            return StudyResult(theory=[], questions=[])
        identifier = db.scalar(
            text(
                """INSERT INTO personal_practice(subject_id,topic,prompt,answer) VALUES(:s,:t,:p,:a) RETURNING id"""
            ),
            {
                "s": sid,
                "t": topic,
                "p": Jsonb(
                    {"source": source.model_dump(mode="json"), "question": clue}
                ),
                "a": answer_text,
            },
        )
        practice = PracticePrompt(id=identifier, question=clue)
    return StudyResult(theory=theory, questions=questions, practice=practice)


@router.post("/subjects/{sid}/practice/{pid}")
def grade(
    sid: UUID, pid: UUID, data: PracticeAnswer, db: DB, user: User
) -> PracticeResult:
    authorize(sid, db, user)
    row = db.execute(
        text(
            "SELECT prompt,answer,correct FROM personal_practice WHERE id=:p AND subject_id=:s FOR UPDATE"
        ),
        {"p": pid, "s": sid},
    ).one_or_none()
    if row is None:
        raise HTTPException(404)
    if "source" not in row.prompt:
        raise HTTPException(404)
    source = PassageHit.model_validate(row.prompt["source"])
    if not db.scalar(
        text("SELECT id FROM study_documents WHERE id=:d AND owner_id=:u"),
        {"d": source.document_id, "u": user.id},
    ):
        raise HTTPException(404)
    correct = (
        row.correct
        if row.correct is not None
        else row.answer.casefold() == data.answer.strip().casefold()
    )
    if row.correct is None:
        db.execute(
            text(
                "UPDATE personal_practice SET correct=:c,answered_at=now() WHERE id=:p"
            ),
            {"p": pid, "c": correct},
        )
    return PracticeResult(correct=correct, answer=row.answer, source=source)


@router.get("/subjects/{sid}/evidence")
def evidence(sid: UUID, db: DB, user: User) -> list[StudyEvidence]:
    authorize(sid, db, user)
    return [
        StudyEvidence.model_validate(r)
        for r in db.execute(
            text("""SELECT topic,count(*) attempted,count(*) FILTER(WHERE correct) correct,
      (array_agg(correct ORDER BY answered_at,p.id))[1] first_correct,
      (array_agg(correct ORDER BY answered_at DESC,p.id))[1] latest_correct,
      (array_agg(prompt->'source' ORDER BY answered_at DESC,p.id)
        FILTER (WHERE NOT correct AND d.id IS NOT NULL))[1] reminder
      FROM personal_practice p LEFT JOIN study_documents d
      ON d.id=(p.prompt->'source'->>'document_id')::uuid AND d.owner_id=:u
      WHERE subject_id=:s AND answered_at IS NOT NULL GROUP BY topic
      ORDER BY count(*) FILTER(WHERE NOT correct) DESC,topic"""),
            {"s": sid, "u": user.id},
        ).mappings()
    ]
