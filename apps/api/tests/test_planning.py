from datetime import date

from app.engines.planning import Action, schedule

days = [(date(2026, 1, 1), 45), (date(2026, 1, 2), 45)]
actions = {
    t: Action(t, m, frozenset(p))
    for t, m, p in [("A", 30, []), ("B", 25, ["A"]), ("C", 20, [])]
}


def test_prerequisites_and_capacity() -> None:
    result = schedule(actions, {"B", "C"}, set(), days)
    assert result.status == "feasible"
    assert [(s.day, s.topic) for s in result.slots] == [
        (days[0][0], "A"),
        (days[1][0], "B"),
        (days[1][0], "C"),
    ]


def test_limits_and_known_prerequisite() -> None:
    assert schedule(actions, {"B"}, set(), [(days[0][0], 50)]).status == "infeasible"
    assert schedule(actions, {"B"}, set(), days, 0).status == "limit"
    assert [s.topic for s in schedule(actions, {"B"}, {"A"}, days).slots] == ["B"]


def test_backtracking_and_cycle() -> None:
    items = {
        t: Action(t, m, frozenset())
        for t, m in [("A", 6), ("B", 5), ("C", 3), ("D", 2)]
    }
    result = schedule(items, set(items), set(), [(days[0][0], 8), (days[1][0], 8)])
    assert result.status == "feasible"
    assert (
        schedule({"A": Action("A", 1, frozenset({"A"}))}, {"A"}, set(), days).status
        == "infeasible"
    )
