"""Enrollment and course catalog. All identity comes from the session."""

from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field, StringConstraints, field_validator
from sqlalchemy import text

from .auth import DB, Input, User

router = APIRouter()
Language = Literal["en", "hi", "hinglish", "kn", "bn"]
Label = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True, min_length=1, max_length=100, pattern=r"^[^\x00-\x1f]+$"
    ),
]


class Enrollment(Input):
    subjects: list[Label] = Field(min_length=1, max_length=12)

    @field_validator("subjects")
    @classmethod
    def unique(cls, items: list[str]) -> list[str]:
        if len(set(items)) != len(items):
            raise ValueError("Repeated subject")
        return sorted(items)


class Profile(Enrollment):
    name: Label
    university: Label
    degree: Label
    branch: Label
    semester: int = Field(ge=1, le=12)
    minutes: int = Field(ge=5, le=1440)
    style: Literal["Examples first", "Concepts first"]
    goal: Label
    exams: list[date] = Field(max_length=12)
    locale: Language
    language: Language
    show_activity: bool


class Course(BaseModel):
    id: str
    title: str
    institution: str
    degree: str
    scheme: str
    branch: str
    semester: int
    synthetic: bool
    version: int


class Subject(BaseModel):
    id: str
    title: str
    description: str
    course_id: str


class Module(BaseModel):
    id: str
    subject_id: str
    title: str


class Topic(BaseModel):
    id: str
    title: str
    module_id: str
    subject_id: str


class Resource(BaseModel):
    id: str
    topic_id: str
    title: str
    body: str


class Edge(BaseModel):
    source: str
    target: str


class Graph(BaseModel):
    nodes: list[Topic]
    edges: list[Edge]


class Lesson(BaseModel):
    id: str
    definition: str
    example: str
    term: str
    diagram: list[str]
    question: str
    choices: list[str]


class Catalog(BaseModel):
    courses: list[Course]
    subjects: list[Subject]
    modules: list[Module]
    graph: Graph
    resources: list[Resource]


class Hit(BaseModel):
    id: str
    title: str
    kind: Literal["Subject", "Module", "Topic", "Resource"]
    subject_id: str
    topic_id: str | None


@router.get("/courses")
def courses(db: DB, user: User) -> list[Course]:
    return [
        Course.model_validate(r)
        for r in db.execute(
            text(
                "SELECT c.*,i.name institution FROM courses c JOIN institutions i ON c.institution_id=i.id ORDER BY c.id"
            )
        ).mappings()
    ]


@router.get("/subjects")
def subjects(db: DB, user: User) -> list[Subject]:
    return [
        Subject.model_validate(r)
        for r in db.execute(text("SELECT * FROM subjects ORDER BY id")).mappings()
    ]


@router.get("/modules")
def modules(db: DB, user: User) -> list[Module]:
    return [
        Module.model_validate(r)
        for r in db.execute(
            text("SELECT * FROM modules ORDER BY subject_id,position")
        ).mappings()
    ]


@router.get("/topics")
def topics(db: DB, user: User) -> list[Topic]:
    return [
        Topic.model_validate(r)
        for r in db.execute(
            text(
                "SELECT t.id,t.title,t.module_id,m.subject_id FROM topics t JOIN modules m ON m.id=t.module_id ORDER BY m.subject_id,m.position,t.position"
            )
        ).mappings()
    ]


@router.get("/graph")
def graph(db: DB, user: User) -> Graph:
    return Graph(
        nodes=topics(db, user),
        edges=[
            Edge.model_validate(r)
            for r in db.execute(
                text("SELECT source,target FROM topic_edges ORDER BY source,target")
            ).mappings()
        ],
    )


@router.get("/catalog")
def catalog(db: DB, user: User) -> Catalog:
    return Catalog(
        courses=courses(db, user),
        subjects=subjects(db, user),
        modules=modules(db, user),
        graph=graph(db, user),
        resources=[
            Resource.model_validate(r)
            for r in db.execute(
                text("SELECT * FROM resources WHERE approved ORDER BY id")
            ).mappings()
        ],
    )


def access(db: DB, user: User, topic: str) -> None:
    if not db.scalar(
        text("""SELECT 1 FROM topics t JOIN modules m ON m.id=t.module_id JOIN enrollments e ON e.subject_id=m.subject_id
    WHERE e.owner_id=:u AND t.id=:t"""),
        {"u": user.id, "t": topic},
    ):
        raise HTTPException(404)


@router.get("/topics/{topic}")
def lesson(topic: str, db: DB, user: User) -> Lesson:
    access(db, user, topic)
    return Lesson.model_validate(
        db.execute(text("SELECT * FROM topics WHERE id=:t"), {"t": topic})
        .mappings()
        .one()
    )


@router.get("/search")
def search(
    db: DB,
    user: User,
    q: Annotated[str, Query(min_length=1, max_length=100)],
    offset: Annotated[int, Query(ge=0)] = 0,
) -> list[Hit]:
    return [
        Hit.model_validate(r)
        for r in db.execute(
            text("""
    SELECT * FROM (
    SELECT id,title,'Subject' kind,id subject_id,NULL::text topic_id,description body FROM subjects
    UNION ALL SELECT id,title,'Module',subject_id,NULL,'' FROM modules
    UNION ALL SELECT t.id,t.title,'Topic',m.subject_id,t.id,t.term FROM topics t JOIN modules m ON t.module_id=m.id
    UNION ALL SELECT r.id,r.title,'Resource',m.subject_id,t.id,r.body FROM resources r JOIN topics t ON r.topic_id=t.id JOIN modules m ON m.id=t.module_id WHERE r.approved
    ) hits WHERE strpos(lower(title||' '||id||' '||body), lower(:q))>0 ORDER BY title,id LIMIT 20 OFFSET :offset"""),
            {"q": q.strip(), "offset": offset},
        ).mappings()
    ]


@router.get("/profile")
def profile(db: DB, user: User) -> Profile | None:
    row = (
        db.execute(
            text("""SELECT p.*,s.locale,s.language,s.show_activity,
    ARRAY(SELECT subject_id FROM enrollments WHERE owner_id=p.owner_id ORDER BY subject_id) subjects
    FROM profiles p JOIN user_settings s USING(owner_id) WHERE owner_id=:u"""),
            {"u": user.id},
        )
        .mappings()
        .first()
    )
    return (
        Profile.model_validate({k: row[k] for k in Profile.model_fields})
        if row
        else None
    )


@router.put("/enrollments")
def enroll(data: Enrollment, db: DB, user: User) -> Enrollment:
    db.execute(text("SELECT id FROM users WHERE id=:u FOR UPDATE"), {"u": user.id})
    if not db.scalar(text("SELECT 1 FROM profiles WHERE owner_id=:u"), {"u": user.id}):
        raise HTTPException(409)
    if not set(data.subjects) <= {s.id for s in subjects(db, user)}:
        raise HTTPException(404)
    db.execute(
        text("DELETE FROM enrollments WHERE owner_id=:u AND NOT(subject_id=ANY(:s))"),
        {"u": user.id, "s": data.subjects},
    )
    db.execute(
        text(
            "INSERT INTO enrollments(owner_id,subject_id) VALUES(:u,:s) ON CONFLICT DO NOTHING"
        ),
        [{"u": user.id, "s": s} for s in data.subjects],
    )
    return Enrollment(subjects=data.subjects)


@router.put("/profile")
@router.post("/onboarding")
def save(data: Profile, db: DB, user: User) -> Profile:
    params = {**data.model_dump(), "u": user.id}
    db.execute(text("SELECT id FROM users WHERE id=:u FOR UPDATE"), params)
    db.execute(
        text("""INSERT INTO profiles(owner_id,name,university,degree,branch,semester,minutes,style,goal,exams)
    VALUES(:u,:name,:university,:degree,:branch,:semester,:minutes,:style,:goal,:exams)
    ON CONFLICT(owner_id) DO UPDATE SET name=:name,university=:university,degree=:degree,branch=:branch,semester=:semester,
    minutes=:minutes,style=:style,goal=:goal,exams=:exams,updated_at=now()"""),
        params,
    )
    db.execute(
        text("""INSERT INTO user_settings(owner_id,locale,language,show_activity) VALUES(:u,:locale,:language,:show_activity)
    ON CONFLICT(owner_id) DO UPDATE SET locale=:locale,language=:language,show_activity=:show_activity,updated_at=now()"""),
        params,
    )
    enroll(data, db, user)
    return data


class LocaleUpdate(Input):
    locale: Language


@router.put("/settings/locale")
def update_locale(data: LocaleUpdate, db: DB, user: User) -> LocaleUpdate:
    if not db.scalar(
        text(
            "UPDATE user_settings SET locale=:value,updated_at=now() WHERE owner_id=:u RETURNING owner_id"
        ),
        {"u": user.id, "value": data.locale},
    ):
        raise HTTPException(404)
    return data
