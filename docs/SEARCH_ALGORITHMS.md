# Search algorithms

[Python engine](../apps/api/app/engines/search.py) accepts at most 50 named nodes and 150 directed or undirected edges. Endpoints must exist. Edges must be unique and integer weights range from zero to one million. Names order neighbors lexically. Priority ties use node ID.

| Algorithm | Data structure and operation | Guarantees and complexity |
|---|---|---|
| BFS | Append undiscovered neighbors to the queue and remove its head | Fewest edges. Theoretical queue traversal O(V+E) time and O(V) space. The small implementation uses a list and shifts its head. |
| DFS | Explore the first unseen neighbor on the stack. Pop when exhausted. | First discovered route. Conventional DFS O(V+E) time and O(V) space. This implementation rescans a node's adjacency on return. |
| UCS | Pop the minimum g. Relax outgoing edges and discard outdated entries. | Minimum cost for nonnegative weights. O((V+E) log E) time and O(V+E) space with a heap. |
| A* | Pop minimum g+h. Reopen a closed node on strictly better g. | Optimal with admissible h and h(goal)=0. Inconsistent h can require repeated expansion. |

Admissibility compares h to actual remaining distance. Consistency checks h(u) ≤ w(u,v)+h(v). The distance heuristic scales Euclidean distance by the smallest cost-per-distance ratio. Zero gives UCS behavior. An inadmissible heuristic has no optimality guarantee.

Every step contains an ordinal, elapsed nanoseconds, node, examined edge where relevant, frontier, visited set, parents, g-scores and explanation. The enclosing snapshot supplies run ID and algorithm. Search stops at the goal, an empty frontier or a trace limit near 800 steps. Snapshot copying and heuristic verification add cost beyond textbook complexity. Animation waits are separate from measured search time.
