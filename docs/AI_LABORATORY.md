# AI Laboratory

Run the [local setup](../README.md#run-locally), including `alembic upgrade head`, then sign in with a synthetic account. Open /lab, /lab/search, /lab/compare, /lab/logic, /lab/inference, /lab/agents or /lab/history.

Change a synthetic graph, drag nodes, set weights, choose endpoints and run a search. Undo and redo apply to configuration edits. The lesson graph copy creates independent laboratory inputs. Playback reads server-produced snapshots and supports stepping, seeking, speed and full screen. The accessible graph list describes links and costs. A run leaves academic progress alone. Open the related lesson to practice, queue revision or explicitly mark it complete.

Run & save creates a new project with an immutable version 1 input and result snapshot. History opens that trace directly. Duplicating preserves the trace, renaming updates the listing and deleting removes it. JSON import and export use the experiment schema. Import is capped at 64 KB in the browser and revalidates and executes on the server. Projects and chat replay are private.

From a lab page ask “Find the cheapest path from A to D” or “Compare BFS and DFS on this graph”. The assistant receives the active experiment. A request elsewhere uses a labeled synthetic fixture or asks for inputs. Select “Open in laboratory” to replay the stored chat component. Stage 4 descriptions use deterministic English. Live multilingual explanation remains pending.

See [search](SEARCH_ALGORITHMS.md), [logic](LOGICAL_REASONING.md), [inference](FIRST_ORDER_LOGIC.md), [agents](AGENT_SIMULATOR.md), [benchmarks](ALGORITHM_BENCHMARKS.md) and [course mapping](COURSE_OUTCOME_MAPPING.md).
