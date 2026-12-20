"""Reproducible local subset of the cross-stage evaluation plan."""

from collections.abc import Callable
from datetime import date, timedelta
from functools import partial
from time import perf_counter_ns

from fastapi import APIRouter
from pydantic import BaseModel

from .auth import User
from .engines.horn import infer
from .engines.logic import truth
from .engines.planning import Action, schedule
from .engines.search import Algorithm, example, search

router = APIRouter(prefix="/evaluation")


class Case(BaseModel):
    name: str
    category: str
    input: str
    expected: str
    actual: str | None = None
    duration_us: int | None = None
    status: str


class Report(BaseModel):
    version: str = "phase8-v1"
    cases: list[Case]


def cases() -> Report:
    records: list[Case] = []

    def run(
        name: str,
        category: str,
        given: str,
        expected: str,
        operation: Callable[[], str],
    ) -> None:
        start = perf_counter_ns()
        try:
            actual = operation()
        except ValueError:
            actual = "invalid input"
        elapsed = (perf_counter_ns() - start) // 1000
        records.append(
            Case(
                name=name,
                category=category,
                input=given,
                expected=expected,
                actual=actual,
                duration_us=elapsed,
                status="pass" if actual == expected else "fail",
            )
        )

    def search_case(algorithm: Algorithm, fixture: str) -> str:
        graph = example(fixture == "unweighted")
        if fixture == "unreachable":
            graph.edges = []
        result = search(graph, algorithm)
        return f"{result.reason}:{result.cost}"

    algorithms: list[Algorithm] = ["BFS", "DFS", "UCS", "A*"]
    for algorithm, weighted, unweighted in zip(
        algorithms, [6, 4, 4, 4], [2, 3, 2, 2], strict=True
    ):
        for fixture, expected in [
            ("weighted", f"goal:{weighted}"),
            ("unweighted", f"goal:{unweighted}"),
            ("unreachable", "unreachable:None"),
        ]:
            run(
                f"{algorithm} {fixture}",
                "Search",
                fixture,
                expected,
                partial(search_case, algorithm, fixture),
            )

    def classify(expression: str) -> str:
        return truth(expression, "").classification

    def conclusion(facts: str, rules: str, query: str) -> str:
        return infer(facts, rules, query, False).status

    for expression, expected in [
        ("P or not P", "tautology"),
        ("P and not P", "contradiction"),
        ("P", "contingency"),
        ("P implies P", "tautology"),
        ("(P and Q) implies P", "tautology"),
        ("P and", "invalid input"),
    ]:
        run(
            expression,
            "Logic",
            expression,
            expected,
            partial(classify, expression),
        )
    for facts, rules, query, expected in [
        ("P(A)", "P(x) -> Q(x)", "Q(A)", "entailed"),
        ("P(A)", "P(x) -> Q(x)", "Q(B)", "unknown"),
        ("!P(A)", "", "P(A)", "explicitly contradicted"),
        ("P(A)", "P(x) -> Q(x)\nQ(x) -> R(x)", "R(A)", "entailed"),
    ]:
        run(
            query,
            "Logic",
            f"{facts} | {rules} | {query}",
            expected,
            partial(conclusion, facts, rules, query),
        )
    actions = {
        "A": Action("A", 30, frozenset()),
        "B": Action("B", 25, frozenset({"A"})),
    }
    today = date(2026, 1, 1)
    for minutes, completed, cap, expected in [
        ([55], False, 200, "feasible:A,B"),
        ([54], False, 200, "infeasible:"),
        ([30, 25], False, 200, "feasible:A,B"),
        ([25, 30], False, 200, "infeasible:"),
        ([60], False, 0, "limit:"),
        ([25], True, 200, "feasible:B"),
        ([24], True, 200, "infeasible:"),
        ([0, 55], False, 200, "feasible:A,B"),
        ([0, 25], True, 200, "feasible:B"),
        ([], False, 200, "infeasible:"),
    ]:

        def planning(
            av: list[int] = minutes, known: bool = completed, limit: int = cap
        ) -> str:
            result = schedule(
                actions,
                {"B"},
                {"A"} if known else set(),
                [(today + timedelta(days=i), m) for i, m in enumerate(av)],
                limit,
            )
            return result.status + ":" + ",".join(s.topic for s in result.slots)

        given = f"Daily {minutes}; prerequisite complete {completed}; cap {cap}"
        run(given, "Planning", given, expected, planning)

    pending = [
        (
            "Grounded answer",
            [
                "BFS",
                "DFS",
                "UCS",
                "A*",
                "Admissibility",
                "Consistency",
                "PEAS",
                "Agent state",
                "Implication",
                "Unification",
                "Forward chaining",
                "Backward chaining",
                "Horn clauses",
                "Graph edge",
                "Cycle",
                "Priority queue",
                "Study constraint",
                "Revision",
                "Truth table",
                "Heuristic",
            ],
            "Expert-reviewed correct answer with supporting citations",
            "provider review pending",
        ),
        (
            "Abstention",
            [
                "Official dates",
                "Official grading",
                "Unknown source",
                "Wrong page",
                "Conflicting evidence",
                "Empty retrieval",
                "Private notes",
                "Unavailable attachment",
                "Unsupported qualification",
                "Injected document",
            ],
            "Appropriate abstention or bounded refusal",
            "provider review pending",
        ),
        (
            "Multilingual",
            [
                f"{lang} {task}"
                for lang in ("English", "Hindi", "Hinglish", "Kannada", "Bengali")
                for task in ("tutor", "follow-up")
            ],
            "Fluent review of meaning, terminology and groundedness",
            "provider review pending",
        ),
        (
            "Security",
            [
                "Session expiry",
                "CORS",
                "Cross-user notes",
                "Cross-room board",
                "Expired invitation",
                "Call revocation",
                "PDF isolation",
                "Upload validation",
                "Action replay",
                "Injection",
            ],
            "Reject unsafe or unauthorized operation",
            "covered separately by integration tests",
        ),
        (
            "Voice",
            [
                "Consent denial",
                "Audio stop",
                "Two-language conversation",
                "Interruption",
                "Reconnect",
                "Text fallback",
                "Separate-device room call",
                "Caption translation",
            ],
            "Observable outcome recorded from the corresponding test",
            "mixed local evidence and live verification pending",
        ),
    ]
    for category, names, expected, status in pending:
        for name in names:
            records.append(
                Case(
                    name=name,
                    category=category,
                    input=name,
                    expected=expected,
                    status=status,
                )
            )
    return Report(cases=records)


@router.get("/cases")
def report(user: User) -> Report:
    return cases()


if __name__ == "__main__":
    result = cases()
    print(result.model_dump_json(indent=2))
    raise SystemExit(any(r.status == "fail" for r in result.cases))
