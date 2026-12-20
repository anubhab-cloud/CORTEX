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

## Stage 3 implemented PEAS roles

Each row identifies the objective through its performance measure. Sensors are inputs and actuators are permitted outputs. These modules share a process. See [registry](docs/TOOL_REGISTRY.md).

| Role | Performance | Environment | Actuators | Sensors | Failure boundary |
|---|---|---|---|---|---|
| Orchestrator | Correct intent and scoped context | Current request and session | Route or refuse, dispatch bounded reads | Ask, preferences, conversation and page | Reject bad ownership, options or repeated tools |
| Tutor | Clear, supported explanation | Opted-in provider | Structured paragraphs and citation IDs | Language, style, evidence and limited history | Abstain or return sanitized failure |
| Retrieval | Relevant authorized passages | Course index | Rank distinct sections | Query, filters and enrollment | Label lexical fallback or return empty evidence |
| Workspace | Accurate academic records | Student database | Read cards, navigation and proposal previews | Authenticated profile, progress, graph and dates | Require explicit decision on each change |
| Verification | Valid payloads and sources | Active turn | Validate or reject before persistence | Schema, source set, action state and session | Invalid IDs or unsafe markup fail the turn |

Search, logic, planning, examinations and live tutoring are reserved protocols in app/ai/extensions.py. No executable future agent is registered.

## Stage 4 deterministic laboratory dispatch

An allowlisted intent selects a search, comparison, truth table, unification, Horn inference or grid simulation. The server validates experiment inputs and returns version 1 laboratory cards. Reopening a card reads the authenticated owner's original snapshot. No persistent project is created from an assistant turn. Text explanations in replay come from deterministic engine events.

## Planning, assessment and voice workflows

Schedule actions run in the bounded Python planner. Confirmation persists the exact feasible proposal. Quiz keys and viva reference text come from the course catalog. Viva's lexical cue check selects follow-up questions and awards no grades. Reviewed live transcript text can become an editable assistant draft. The existing text assistant validates tools and persistent actions when the student submits that draft.

## Phase 7 constrained visual extraction

Visual input is untrusted. The provider emits bounded structured extraction and uncertainty notes, with no tool bindings. A learner reviews graph inputs before dispatch to the deterministic lab. Room board commands are explicit, typed user submissions.
