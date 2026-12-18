# Algorithm benchmarks

The local /evaluation page runs nine synthetic checks through /api/v1/lab/benchmark and exports their version 1 results as JSON. The duration covers the checks in that request. Repeat runs vary with system load.

The six-node fixture expects BFS A → C → F with two edges. On the directed weighted fixture BFS chooses A → B → D with cost 6. DFS, UCS and A* follow A → B → C → D with cost 4 in lexical order. DFS reaches that cost on this particular graph. The fixture also checks final cost snapshots against the reported route.

The engine suite uses 64 seeded graph cases and an independent relaxation baseline for hop and cost checks. Additional fixtures exercise reopening, disconnected goals, zero-cost edges, invalid weights, recursive rules, malformed expressions and blocked agents. Run `uv run --directory apps/api --locked pytest -q` against the migrated local test database. See [observed evidence](EVIDENCE.md#stage-4).
