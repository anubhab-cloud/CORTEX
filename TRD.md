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

## Stage 2 implemented API

Current endpoints live under `/api/v1`. The proposals above describe later stages. [OpenAPI-derived types](packages/contracts/api.ts) are generated from FastAPI with `npm run contracts`. Use JSON, credentials included, the same site and a configured browser origin. Send `X-Cortex: web` on writes. The UI sends X-Account after identifying the session to reject stale-tab requests. It never grants access. Error bodies expose only code, generic message and request ID.

| Methods | Paths | Behavior |
|---|---|---|
| POST | /auth/register, /auth/login, /auth/recover, /auth/logout | Issue, replace or revoke local cookies. Registration and recovery return a single-use recovery code |
| GET | /auth/me, /auth/admin | Current account and admin-only role check |
| GET, PUT | /profile | Null before setup. Replace validated preferences and selection atomically |
| POST | /onboarding | Save initial profile, settings and enrollment |
| PUT | /enrollments, /settings/locale | Replace selected subject IDs or change just interface language |
| GET | /catalog, /courses, /subjects, /modules, /topics, /graph | Signed-in synthetic catalog, including prerequisites and approved resource metadata |
| GET | /search?q=…&offset=0 | Parameterized substring search, 20 matches per page |
| GET | /topics/{topic} | Enrolled lesson, excludes answer key |
| POST | /topics/{topic}/visit, /topics/{topic}/practice | Save last access or check zero-based choice against an authored answer |
| GET | /dashboard, /progress, /activity?offset=0 | Owner-scoped state, aggregate and 20 recent events per page |
| PUT | /progress/{topic} | Set explicit completion flag |
| PUT, DELETE | /revision/{topic}, /bookmarks/{resource} | Set or clear revision and saved cards |
| POST | /topics/{topic}/notes | Create one private note per topic |
| GET, PUT, DELETE | /notes/{uuid} | Read, replace or delete own note |
| GET | /context/{topic} | Enrolled topic, module, subject, course and user references, learning language, resource IDs, progress summary, study budget, style and revision IDs |

Auth failures return 401, forbidden origins or roles 403, absent or inaccessible records 404, conflicts 409, invalid bodies 422 and throttled requests 429. No message generation or tool invocation occurs. The small catalog and current dashboard are bounded by the seeded curriculum. Revisit pagination and query plans before expanding it.

## Stage 3 assistant API

All paths below require the Stage 2 session and use /api/v1. Writes require X-Cortex: web. Browser requests also supply X-Account to catch stale tabs. See [generated types](packages/contracts/api.ts) and [tool schemas](docs/TOOL_REGISTRY.md).

| Verb | Path | Contract |
|---|---|---|
| GET | /ai/status?probe=false | Availability including model, retrieval mode, chunks and budget. Optional provider lookup |
| GET | /ai/usage, /ai/evaluation | UTC daily owner usage or deterministic routing report |
| POST | /conversations | Title → Thread, 201 |
| GET | /conversations?q=&offset=0 | Own title and message search, 30 per page |
| GET, PUT, DELETE | /conversations/{cid} | History with latest 40 messages and optional offset, Title → Thread or delete 204 |
| POST | /chat, /chat/stream | Ask → PublicEvent array or authenticated text/event-stream |
| GET | /runs/{rid}, /runs/{rid}/events?after=0 | Run or up to 500 ordered events |
| POST | /runs/{rid}/cancel | Terminal cancellation event for running turn |
| POST | /actions/{aid}/confirm, /actions/{aid}/cancel | Empty JSON object → 204 |
| GET | /sources/{key} | Authorized Source for current course version |
| POST | /ai/feedback | run_id and rating -1 or 1 → 204 |

SSE uses id and JSON data containing run_id, seq, created_at, kind, summary, payload and status. Invalid configuration returns 503 for an opted-in turn. Conflicts return 409 and rate limits 429. After streaming begins check run.failed or run.cancelled even with HTTP 200. Local results explicitly identify lexical or workspace mode. No ingestion endpoint is exposed.

## Stage 4 Laboratory API

All routes are authenticated under /api/v1. POST /lab/run validates an Experiment and returns a versioned Snapshot. Validation of malformed schema returns 422. A syntactically valid experiment with invalid engine inputs returns a safe error in the snapshot. POST /lab/projects computes and saves a new snapshot. GET /lab/projects?offset=0 returns up to 20 metadata entries. GET, PUT and DELETE /lab/projects/{id} reopen, rename and delete owned projects. POST /lab/projects/{id}/copy duplicates an owned result with a new ID. GET /lab/chat/{rid} restores a verified conversation card and enforces ownership. GET /lab/examples serves synthetic inputs. GET /lab/benchmark computes the version 1 examples and measured timing. [Generated TypeScript contracts](packages/contracts/api.ts).

## Phase 5 and 6 contracts

[Exam contracts](docs/EXAMS.md#api) cover saved schedules and formative testing. [Live and document contracts](docs/LIVE_DOCUMENTS.md#contracts) cover consent, limited token issuance and private page retrieval. The [OpenAPI types](packages/contracts/api.ts) are generated from the local API.

## Phase 7 contracts

[Visual and room contracts](docs/PHASE7.md#api-and-data) define one-frame extraction, room membership, optimistic board writes and discussion. Optional provider use defaults off.

## Optional external authentication API (revision 0015)

| Methods | Paths | Behavior |
| --- | --- | --- |
| GET | /auth/options | Explicit provider configuration status |
| POST | /auth/google/start | CSRF-protected browser-bound Google authorization URL |
| GET | /auth/google/callback | Consumes one-time state and verifies Google ID token before creating a CORTEX session |
| POST | /auth/email/resend | Authenticated, durable-rate-limited delivery of a fresh verification link |
| POST | /auth/email/verify | Consumes a matching unexpired single-use token, authenticated as its owner |

`/auth/me` reports verification status even for restricted sessions. All other personal API routes require a verified email when policy is enabled. See [setup](docs/EXTERNAL_AUTH_SETUP.md).
