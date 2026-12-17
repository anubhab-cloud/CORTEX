# Technical requirements
Status: proposed. Exact dependency versions, provider model IDs and quotas will be verified and pinned during foundation.

## Architecture constraints
Web: Next.js with strict TypeScript and accessible HTML. API: FastAPI with Pydantic validation. Store: PostgreSQL, optional pgvector for retrieval. Gemini adapter for text and compatible live provider for voice; provider key stays server-side. SSE for trace/text events, authenticated WebSocket or provider-supported live transport for media. Supabase auth/storage and LiveKit group rooms are proposed integrations, not required for local P0. Vercel frontend + persistent backend host (AWS EC2 or equivalent) only after local acceptance. No Kubernetes or extra orchestration framework by default.

## Contracts (proposed /api/v1)
| Endpoint | Request | Result |
|---|---|---|
| GET /courses/{id} | scoped course id | modules, version, progress |
| POST /chat | session_id, course_id, message, locale | run_id and event stream URL |
| GET /runs/{id}/events | authenticated run id, Last-Event-ID | SSE sequence with terminal event |
| POST /search/run | graph, start, goal, algorithm, heuristic? | path, cost, visited, trace |
| POST /logic/infer | bounded facts, rule set, query | entailed/unknown/explicitly false, proof |
| POST /plans/preview | tasks, availability, goals | proposal or infeasible reason |
| POST /plans/{id}/confirm | proposal version, idempotency key | saved plan |
| POST /quizzes/{id}/attempts | answer list | rubric feedback, progress update |
| POST /documents | multipart PDF | document id and indexing status |
| DELETE /documents/{id} | authenticated id | deletion status |
| POST /live/session | locale, capability request | short-lived scoped session credentials if supported |

Every operation checks ownership/authorization. Use consistent errors {code,message,request_id}; return 400/422 invalid input, 401/403 unauthorized, 404 absent or inaccessible where appropriate, 409 stale state, 429 quota, 503 provider unavailable. Validate all tool args and returned UI schemas; cap graph and upload sizes.

## Event schema
{run_id, seq, timestamp, type, status, public_summary, data, duration_ms?}. Types: run.started, route.selected, retrieval.completed, tool.started, search.step, logic.rule_applied, plan.step, tool.completed, citation.checked, answer.delta, run.completed, run.failed, run.cancelled. Events represent actual execution, no speculative chain of thought. Monotonic seq per run, reconnect from last event, terminal status mandatory; no raw secrets or private model prompts.

## Response component contract
Discriminated union: text, source_list, graph_trace, inference_proof, plan_preview, quiz, progress_summary, error. Each has schema_version, id, typed payload; frontend renders allowlisted components only, never model-provided HTML/JS. Proposed tool actions: navigate(view_id), retrieve(course_id, query), run_search, infer, preview_plan, start_quiz; save_plan requires UI confirmation and ownership.

## Classical AI specifications
BFS shortest unweighted path (queue), DFS traversal (stack), A* priority by g+h with nonnegative edges and admissible heuristic for optimality; reopen nodes as required, reject invalid weights, use zero heuristic fallback. Include deterministic ordering for tests.
Logic: function-free Horn rules with finite constants, unification and forward chaining to fixed point; proof IDs and bounded iterations. Not a complete arbitrary FOL theorem prover. Explicit negative facts only; absence is unknown.
Planning: finite states (completed topics, remaining slots), actions with preconditions/effects/duration, goal completion; bounded state-space search or backtracking with deterministic tie breaks; distinguish proven infeasible from search-budget exhaustion. Optional OR-Tools optimization separate from classical planner. Never use model prose as authoritative schedule.

## Nonfunctional requirements
Responsive 360px–1440px, keyboard operable, reduced motion, semantic regions and visible focus. Target P95 text first-token ≤3s, deterministic small graph ≤200ms, voice turn latency ≤2.5s on test connection (not guaranteed). Enforce rate limits, cancellation, max tokens, retries with jitter and deadlines. Structured logs use request ids and redacted metadata. No public service without TLS, auth, CORS allowlist and secrets validation.

## Initial data model
users, profiles, courses, modules, topics, topic_edges, documents, chunks, sessions, messages, runs, run_events, plans, plan_tasks, quizzes, attempts, progress. Every personal row has owner_id, timestamps; course sources have version and provenance. Role separation student/admin. Store embeddings with model/version metadata. Detailed invariants in docs/DATA_MODEL.md.
