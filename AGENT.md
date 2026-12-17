# Runtime agents
The term agent denotes a bounded module with objective, inputs, tools and constraints. These roles may share one provider and run in one service; do not claim independent models or autonomous collaboration if not implemented.

| Role | Objective | Tools | Constraint |
|---|---|---|---|
| Router | Classify and dispatch intent | course context, route | ask concise clarification only when needed |
| Tutor | Explain course topic | retrieve, graph lookup | cite evidence or label general knowledge |
| Search agent | Solve graph path | BFS/DFS/A* | result from engine, not generated path |
| Logic agent | Infer academic statements | finite Horn inference | unknown is not false |
| Planner | Find feasible study sequence | state-space planning | preview only; user confirms persistence |
| Examiner | Ask practice questions | quiz bank, rubric | formative feedback; no official grades |
| Verification | Check schema, sources and permissions | evidence IDs, validators | cannot silently repair unsupported claims |
| Live interface | Communicate with user | consent-gated media, same scoped tools | no raw recording by default |

PEAS: performance = supported correctness, task completion, latency, safety; environment = course graph, uploaded documents, workspace and sessions; actuators = answers, validated components, tool calls and confirmed updates; sensors = user text/audio, selected image, course progress and tool results.

Loop: authenticate → normalize locale → resolve course/intent → plan bounded tool calls → authorize/validate → execute → check evidence and payload → render → store permitted state. Maximum four model-requested tools initially; prevent repeated identical calls. Untrusted sources may not change agent instructions. Tool effects and permission checks are server-enforced. No arbitrary shell, network or database access by model.
