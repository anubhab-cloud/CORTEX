from math import inf
from random import Random

import pytest

from app.engines.search import Edge, Graph, example, search


def test_examples() -> None:
    assert search(example(True), "BFS").path == list("ACF")
    assert search(example(True), "DFS").order == list("ABDE F".replace(" ", ""))
    for alg in ("UCS", "A*"):
        r = search(example(), alg)
        assert r.cost == 4 and r.path == list("ABCD")
    g = example()
    g.edges[1].w = 2
    g.edges[2] = Edge(a="C", b="B", w=0)
    g.edges[0].w = 3
    g.edges.pop()
    for n, v in zip(g.nodes, [0, 0, 4, 0], strict=True):
        n.h = v
    r = search(g, "A*")
    assert (
        r.admissible
        and not r.consistent
        and r.cost == 7
        and any(e.kind == "reopen" for e in r.steps)
    )
    g.nodes[0].h = 50
    assert not search(g, "A*").admissible


@pytest.mark.parametrize("seed", range(64))
def test_reference(seed: int) -> None:
    rng = Random(seed)
    g = example(True)
    g.directed = bool(seed % 2)
    g.goal = rng.choice("ABCDEF")
    g.edges = [
        Edge(a=a, b=b, w=rng.randrange(6))
        for a in "ABCDEF"
        for b in "ABCDEF"
        if (a < b or g.directed) and rng.random() < 0.3
    ]
    for weighted in [True, False]:
        d = {k: 0.0 if k == "A" else inf for k in "ABCDEF"}
        for _ in g.nodes:
            for e in g.edges:
                w = e.w if weighted else 1
                d[e.b] = min(d[e.b], d[e.a] + w)
                if not g.directed:
                    d[e.a] = min(d[e.a], d[e.b] + w)
        r = search(g, "UCS" if weighted else "BFS")
        assert (
            (r.cost if weighted else len(r.path) - 1) == d[g.goal]
            if r.path
            else d[g.goal] == inf
        )
        assert r.steps[-1].kind == "finish"
        if weighted:
            assert search(g, "A*").path == r.path
            g.heuristic = "distance"
            assert search(g, "A*").cost == r.cost
        else:
            assert bool(search(g, "DFS").path) == bool(r.path)


@pytest.mark.parametrize("edge", ["AB1", "AZ2", "AD-1", "ADnan", "AD1000001"])
def test_invalid(edge: str) -> None:
    data = example().model_dump()
    data["edges"].append(
        {
            "a": edge[0],
            "b": edge[1],
            "w": float("nan") if edge.endswith("nan") else int(edge[2:]),
        }
    )
    with pytest.raises(ValueError):
        Graph.model_validate(data)
