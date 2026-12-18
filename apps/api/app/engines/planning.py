"""Bounded state-space search. A topic action occupies one contiguous study block."""

from dataclasses import dataclass
from datetime import date
from typing import Literal

from pydantic import BaseModel


@dataclass(frozen=True)
class Action:
    topic: str
    minutes: int
    requires: frozenset[str]


class Slot(BaseModel):
    day: date
    topic: str
    minutes: int


class Schedule(BaseModel):
    status: Literal["feasible", "infeasible", "limit"]
    reason: str
    explored: int = 0
    slots: list[Slot] = []


class BudgetExceeded(Exception):
    pass


def schedule(
    actions: dict[str, Action],
    goals: set[str],
    known: set[str],
    availability: list[tuple[date, int]],
    cap: int = 20000,
) -> Schedule:
    pending = sorted(goals)
    needed: set[str] = set()
    while pending:
        topic = pending.pop()
        if topic in needed or topic in (known - goals):
            continue
        if topic not in actions:
            return Schedule(
                status="infeasible", reason="A prerequisite is unavailable."
            )
        needed.add(topic)
        pending.extend(sorted(actions[topic].requires))
    if len(needed) > 40:
        return Schedule(status="limit", reason="Choose fewer topics per plan.")
    days = sorted(availability)
    completed = frozenset(known - goals)
    if sum(actions[t].minutes for t in needed) > sum(m for _, m in days):
        return Schedule(
            status="infeasible", reason="The required minutes exceed your availability."
        )
    failed: set[tuple[frozenset[str], int, int]] = set()
    explored = 0

    def visit(done: frozenset[str], day: int, left: int) -> list[Slot] | None:
        nonlocal explored
        if needed <= done:
            return []
        state = (done, day, left)
        if day == len(days) or state in failed:
            return None
        if explored >= cap:
            raise BudgetExceeded
        explored += 1
        remaining = needed - done
        if sum(actions[t].minutes for t in remaining) <= left + sum(
            m for _, m in days[day + 1 :]
        ):
            for topic in sorted(remaining, key=lambda t: (-actions[t].minutes, t)):
                action = actions[topic]
                if action.minutes <= left and action.requires <= done:
                    tail = visit(done | {topic}, day, left - action.minutes)
                    if tail is not None:
                        return [
                            Slot(day=days[day][0], topic=topic, minutes=action.minutes),
                            *tail,
                        ]
            if day + 1 < len(days):
                tail = visit(done, day + 1, days[day + 1][1])
                if tail is not None:
                    return tail
        failed.add(state)
        return None

    try:
        slots = (
            visit(completed, 0, days[0][1]) if days else ([] if not needed else None)
        )
    except BudgetExceeded:
        return Schedule(
            status="limit",
            reason="Search budget exhausted. Try fewer topics or more time.",
            explored=explored,
        )
    if slots is None:
        return Schedule(
            status="infeasible",
            reason="No ordering fits the available blocks and prerequisites.",
            explored=explored,
        )
    return Schedule(
        status="feasible",
        reason="All requested topics fit before the deadline.",
        slots=slots,
        explored=explored,
    )
