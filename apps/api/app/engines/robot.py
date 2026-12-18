from pydantic import BaseModel, Field

from .search import Edge, Graph, Node, Strict, search


class World(Strict):
    size: int = Field(default=4, ge=2, le=6)
    start: int = 0
    dirt: list[int] = Field(default=[1, 6, 15], max_length=36)
    walls: list[int] = Field(default=[5, 9], max_length=36)
    limit: int = Field(default=50, ge=1, le=100)


class Move(BaseModel):
    before: int
    after: int
    dirt: list[int]
    percept: str
    action: str


class Trial(BaseModel):
    policy: str
    moves: list[Move]
    cost: int
    reason: str


def simulate(w: World, goal: bool) -> Trial:
    n = w.size
    pos = w.start
    cells = set(range(n * n))
    free = cells - set(w.walls)
    if not set(w.walls) <= cells or not {pos, *w.dirt} <= free:
        raise ValueError("Place robot and dirt on open cells")

    def adjacent(i: int) -> list[int]:
        return [
            j for j in sorted(free) if abs(i % n - j % n) + abs(i // n - j // n) == 1
        ]

    nodes = [Node(id=str(i), x=i % n, y=i // n) for i in sorted(free)]
    edges = [
        Edge(a=str(i), b=str(j)) for i in sorted(free) for j in adjacent(i) if i < j
    ]
    dirt = set(w.dirt)
    moves = []
    cost = 0
    reason = "limit"
    for _ in range(w.limit):
        old = pos
        near = adjacent(pos)
        percept = (
            f"Cell {pos} · {'dirty' if pos in dirt else 'clean'} · open {near}"
            + (f" · map dirt {sorted(dirt)}" if goal else "")
        )
        if pos in dirt:
            action = "Clean"
            dirt.remove(pos)
        elif not goal and near:
            pos = near[0]
            action = "Move"
        elif goal and dirt:
            target = min(dirt)
            result = search(
                Graph(
                    nodes=nodes,
                    edges=edges,
                    start=str(pos),
                    goal=str(target),
                    directed=False,
                ),
                "BFS",
            )
            if result.path:
                pos = int(result.path[1])
                action = "Move"
            else:
                action = "Stop"
                reason = result.reason
        else:
            action = "Stop"
            reason = "complete" if not dirt else "blocked"
        cost += int(old != pos)
        moves.append(
            Move(
                before=old, after=pos, dirt=sorted(dirt), percept=percept, action=action
            )
        )
        if not dirt:
            reason = "complete"
        if action == "Stop" or not dirt:
            break
    return Trial(
        policy="Goal · BFS" if goal else "Simple reflex",
        moves=moves,
        cost=cost,
        reason=reason,
    )
