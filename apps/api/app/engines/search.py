from heapq import heappop, heappush
from math import dist, inf
from time import perf_counter_ns
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Algorithm = Literal["BFS", "DFS", "UCS", "A*"]
Name = Annotated[str, Field(pattern=r"^[A-Za-z0-9_-]{1,18}$")]
Cost = Annotated[int, Field(ge=0, le=1000000)]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Node(Strict):
    id: Name
    x: float = Field(ge=0, le=600)
    y: float = Field(ge=0, le=400)
    h: Cost = 0


class Edge(Strict):
    a: Name
    b: Name
    w: Cost = 1


class Graph(Strict):
    version: Literal[1] = 1
    id: Name = "demo"
    nodes: list[Node] = Field(min_length=1, max_length=50)
    edges: list[Edge] = Field(max_length=150)
    start: Name
    goal: Name
    directed: bool
    heuristic: Literal["manual", "zero", "distance"] = "manual"

    @model_validator(mode="after")
    def valid(self) -> "Graph":
        ids = {n.id for n in self.nodes}
        if len(ids) != len(self.nodes) or not {self.start, self.goal} <= ids:
            raise ValueError("Invalid node or endpoint")
        seen = set()
        for e in self.edges:
            key = (e.a, e.b) if self.directed else tuple(sorted([e.a, e.b]))
            if key in seen or not set(key) <= ids:
                raise ValueError("Duplicate or unknown edge")
            seen.add(key)
        return self


class Step(BaseModel):
    seq: int
    kind: str
    node: str
    edge: list[str]
    frontier: list[str]
    visited: list[str]
    parent: dict[str, str]
    g: dict[str, int]
    explanation: str
    ns: int


class Result(BaseModel):
    algorithm: Algorithm
    steps: list[Step]
    order: list[str]
    path: list[str]
    cost: int | None
    peak: int
    h: dict[str, float]
    admissible: bool
    consistent: bool
    reason: str
    ns: int


def search(graph: Graph, algorithm: Algorithm) -> Result:
    s, t = graph.start, graph.goal
    xy = {n.id: (n.x, n.y) for n in graph.nodes}
    adj: dict[str, list[tuple[str, int]]] = {i: [] for i in xy}
    for e in graph.edges:
        adj[e.a].append((e.b, e.w))
        if not graph.directed:
            adj[e.b].append((e.a, e.w))
    for row in adj.values():
        row.sort()
    scale = min(
        (e.w / dist(xy[e.a], xy[e.b]) for e in graph.edges if xy[e.a] != xy[e.b]),
        default=0.0,
    )
    h = {
        n.id: 0.0
        if graph.heuristic == "zero"
        else round(scale * dist(xy[n.id], xy[t]), 8)
        if graph.heuristic == "distance"
        else float(n.h)
        for n in graph.nodes
    }
    d = {i: 0.0 if i == t else inf for i in xy}
    for _ in xy:
        for a, row in adj.items():
            for b, w in row:
                d[a] = min(d[a], w + d[b])
    admissible = all(h[i] <= d[i] + 1e-7 for i in xy)
    consistent = h[t] == 0 and all(
        h[a] <= w + h[b] + 1e-7 for a, row in adj.items() for b, w in row
    )
    begin = perf_counter_ns()
    steps: list[Step] = []
    order: list[str] = []
    closed: set[str] = set()
    parent: dict[str, str] = {}
    g = {s: 0}
    peak = 1
    path: list[str] = []
    dfs = algorithm == "DFS"
    weighted = algorithm in ("UCS", "A*")

    def priority(i: str) -> float:
        return g[i] + (h[i] if algorithm == "A*" else 0)

    heap = [(priority(s), s, 0)]
    stack = [s]

    def emit(kind: str, i: str, why: str, j: str = "") -> None:
        nonlocal peak
        f = (
            [b for _, b, c in sorted(heap) if g[b] == c and b not in closed]
            if weighted
            else stack[::-1]
            if dfs
            else stack.copy()
        )
        peak = max(peak, len(f))
        steps.append(
            Step(
                seq=len(steps) + 1,
                kind=kind,
                node=i,
                edge=[i, j] if j else [],
                frontier=f,
                visited=sorted(closed),
                parent=parent.copy(),
                g=g.copy(),
                explanation=why,
                ns=perf_counter_ns() - begin,
            )
        )

    emit("start", s, "Initialize frontier at " + s)
    while (heap if weighted else stack) and len(steps) < 800:
        if weighted:
            _, i, c = heappop(heap)
            if g[i] != c or i in closed:
                continue
        else:
            i = stack[-1] if dfs else stack.pop(0)
        if i not in closed:
            closed.add(i)
            order.append(i)
            emit(
                "expand",
                i,
                f"Expand {i} at cost {g[i]}"
                + (
                    f" with f = {g[i]} + {h[i]} = {priority(i)}"
                    if algorithm == "A*"
                    else ""
                ),
            )
            if i == t:
                path = [i]
                while path[0] != s:
                    path.insert(0, parent[path[0]])
                break
        for j, w in adj[i]:
            new = g[i] + w
            if j in g and (not weighted or new >= g[j]):
                if not dfs:
                    emit(
                        "reject",
                        i,
                        f"Skip {j}, already reached without needing an update.",
                        j,
                    )
                continue
            reopen = j in closed
            closed.discard(j)
            g[j] = new
            parent[j] = i
            if weighted:
                heappush(heap, (priority(j), j, new))
            else:
                stack.append(j)
            emit(
                "reopen" if reopen else "discover",
                i,
                f"Set {j} via {i}. g = {g[i]} + {w} = {new}",
                j,
            )
            if dfs:
                break
        else:
            if dfs:
                stack.pop()
                emit("backtrack", i, "Return from " + i)
    reason = "goal" if path else "limit" if len(steps) >= 800 else "unreachable"
    emit("finish", order[-1], reason)
    return Result(
        algorithm=algorithm,
        steps=steps,
        order=order,
        path=path,
        cost=g[t] if path else None,
        peak=peak,
        h=h,
        admissible=admissible,
        consistent=consistent,
        reason=reason,
        ns=perf_counter_ns() - begin,
    )


def example(basic: bool = False) -> Graph:
    return Graph(
        nodes=[
            Node(
                id=k,
                x=80 + (i % 3) * 220,
                y=90 + 210 * (i // 3),
                h=0 if basic else [4, 3, 1, 0][i],
            )
            for i, k in enumerate("ABCDEF" if basic else "ABCD")
        ],
        edges=[
            Edge(a=v[0], b=v[1], w=int(v[2]))
            for v in (
                "AB1 AC1 BD1 BE1 CF1 EF1" if basic else "AB1 AC4 BC2 BD5 CD1"
            ).split()
        ],
        start="A",
        goal="F" if basic else "D",
        directed=not basic,
    )
