from time import perf_counter_ns
from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, HTTPException, Query
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field
from sqlalchemy import text

from .auth import DB, User
from .engines.horn import Inference, infer, unify
from .engines.logic import Table, truth
from .engines.robot import Trial, World, simulate
from .engines.search import Algorithm, Graph, Result, Strict, example, search

router = APIRouter(prefix="/lab")


class Label(Strict):
    name: str = Field(default="Study example", min_length=1, max_length=80)


class Experiment(Label):
    mode: Literal[
        "search", "compare", "logic", "forward", "backward", "unify", "agents"
    ] = "search"
    algorithm: Algorithm = "BFS"
    graph: Graph = Field(default_factory=example)
    world: World = Field(default_factory=World)
    expression: str = Field(default="P → Q", max_length=250)
    other: str = Field(default="¬P ∨ Q", max_length=250)
    facts: str = Field(
        default="Student(Anu)\nStudies(Anu,AI)\nCompleted(Anu,BFS)", max_length=3000
    )
    rules: str = Field(
        default="Completed(x,BFS) → KnowsFundamentals(x)\nKnowsFundamentals(x) → EligibleForAdvancedSearch(x)",
        max_length=3000,
    )
    query: str = Field(default="EligibleForAdvancedSearch(Anu)", max_length=160)
    left: str = Field(default="Knows(x,AI)", max_length=160)
    right: str = Field(default="Knows(Anu,AI)", max_length=160)


class Snapshot(BaseModel):
    id: UUID = Field(default_factory=uuid4)
    version: Literal[1] = 1
    experiment: Experiment
    searches: list[Result] = []
    trials: list[Trial] = []
    table: Table | None = None
    proof: Inference | None = None
    error: str = ""


class Entry(BaseModel):
    id: UUID
    name: str
    mode: str


def execute(e: Experiment) -> Snapshot:
    r = Snapshot(experiment=e)
    try:
        if e.mode == "agents":
            r.trials = [simulate(e.world, k) for k in (True, False)]
        elif e.mode == "logic":
            r.table = truth(e.expression, e.other)
        elif e.mode == "unify":
            r.proof = unify(e.left, e.right)
        elif e.mode in ("forward", "backward"):
            r.proof = infer(e.facts, e.rules, e.query, e.mode == "backward")
        else:
            algorithms: list[Algorithm] = (
                ["BFS", "DFS", "UCS", "A*"] if e.mode == "compare" else [e.algorithm]
            )
            r.searches = [search(e.graph, k) for k in algorithms]
    except ValueError as exc:
        r.error = str(exc)
    return r


@router.get("/examples")
def examples(user: User) -> list[Experiment]:
    basic = example(True)
    campus = example(True)
    for node, label in zip(
        campus.nodes, ["Gate", "Hall", "Library", "Cafe", "Quad", "Lab"], strict=True
    ):
        for edge in campus.edges:
            if edge.a == node.id:
                edge.a = label
            if edge.b == node.id:
                edge.b = label
        node.id = label
    campus.start = "Gate"
    campus.goal = "Lab"
    return [
        Experiment(name="Weighted routes"),
        Experiment(name="Six stops", graph=basic),
        Experiment(name="Campus", graph=campus),
    ]


@router.post("/run")
def run(e: Experiment, user: User) -> Snapshot:
    return execute(e)


def save(r: Snapshot, name: str, db: DB, user: User) -> Snapshot:
    if r.error:
        raise HTTPException(422)
    db.execute(
        text(
            "INSERT INTO lab_projects(id,name,owner_id,snapshot) VALUES(:id,:n,:u,:s)"
        ),
        {"id": r.id, "n": name, "u": user.id, "s": Jsonb(r.model_dump(mode="json"))},
    )
    return r


@router.post("/projects", status_code=201)
def create(e: Experiment, db: DB, user: User) -> Snapshot:
    return save(execute(e), e.name, db, user)


@router.get("/projects")
def listing(db: DB, user: User, offset: int = Query(0, ge=0)) -> list[Entry]:
    return [
        Entry.model_validate(row)
        for row in db.execute(
            text(
                "SELECT id,name,snapshot->'experiment'->>'mode' AS mode FROM lab_projects WHERE owner_id=:u ORDER BY created_at DESC LIMIT 20 OFFSET :o"
            ),
            {"u": user.id, "o": offset},
        ).mappings()
    ]


@router.get("/projects/{key}")
def read(key: UUID, db: DB, user: User) -> Snapshot:
    raw = db.scalar(
        text("SELECT snapshot FROM lab_projects WHERE id=:id AND owner_id=:u"),
        {"id": key, "u": user.id},
    )
    if not raw:
        raise HTTPException(404)
    return Snapshot.model_validate(raw)


@router.post("/projects/{key}/copy", status_code=201)
def duplicate(key: UUID, label: Label, db: DB, user: User) -> Snapshot:
    return save(
        read(key, db, user).model_copy(update={"id": uuid4()}), label.name, db, user
    )


@router.put("/projects/{key}", status_code=204)
def rename(key: UUID, label: Label, db: DB, user: User) -> None:
    if not db.scalar(
        text(
            "UPDATE lab_projects SET name=:n WHERE owner_id=:u AND id=:id RETURNING id"
        ),
        {"u": user.id, "id": key, "n": label.name},
    ):
        raise HTTPException(404)


@router.delete("/projects/{key}", status_code=204)
def delete(key: UUID, db: DB, user: User) -> None:
    if not db.scalar(
        text("DELETE FROM lab_projects WHERE owner_id=:u AND id=:id RETURNING id"),
        {"u": user.id, "id": key},
    ):
        raise HTTPException(404)


@router.get("/benchmark")
def benchmark(user: User) -> dict[str, int]:
    start = perf_counter_ns()
    r = execute(Experiment(mode="compare"))
    proof = execute(Experiment(mode="forward")).proof
    try:
        truth("(", "")
        rejected = False
    except ValueError:
        rejected = True
    checks = {
        "BFS path": search(example(True), "BFS").path == list("ACF"),
        "DFS path": r.searches[1].path == list("ABCD"),
        "UCS optimum": r.searches[2].cost == 4,
        "A* optimum": r.searches[3].cost == 4,
        "Trace": all(x.steps[-1].g["D"] == x.cost for x in r.searches),
        "Equivalence": truth("P→Q", "¬P∨Q").equivalent,
        "Inference": bool(proof and proof.status == "entailed"),
        "Goal agent": simulate(World(), True).reason == "complete",
        "Syntax rejection": rejected,
    }
    return {"ns": perf_counter_ns() - start, **{k: int(v) for k, v in checks.items()}}
