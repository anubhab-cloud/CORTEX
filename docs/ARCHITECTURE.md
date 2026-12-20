# Architecture and decisions

```mermaid
flowchart TD
 U[Student web workspace] --> A[Authenticated API]
 A --> R[Intent router / orchestrator]
 R --> P[LLM provider adapter]
 R --> T[Typed tool registry]
 T --> K[Retrieval + knowledge graph]
 T --> S[Search and inference engines]
 T --> L[Classical planner + quiz service]
 K --> D[(PostgreSQL / vector index)]
 L --> D
 R --> V[Evidence and schema validation]
 V --> E[SSE event stream]
 E --> U
 U --> M[Consent-gated live session]
 M --> P
```

## Boundaries
- Web renders validated data, holds ephemeral UI state, no provider secrets.
- API authenticates, authorizes, validates, owns transaction boundaries and SSE streams.
- Orchestrator routes with explicit intents and confidence/ambiguity fallback; bounded tool loop (initial 4 calls), no arbitrary code execution.
- Deterministic engines are pure Python modules with tests and no provider dependency.
- Retrieval indexes approved sources and returns page spans and scores. Uploaded text is untrusted data, never agent instruction.
- Voice adapter connects a compatible provider via documented transport, scoped session token or server proxy; no direct long-lived key to browser. Group voice uses separate room membership authorization.

## Decisions
ADR-001: modular monolith for P0; no microservices overhead.
ADR-002: provider adapter and config IDs; verify availability before selecting model. Start with text-only fallback.
ADR-003: typed dynamic UI components over arbitrary generated web code.
ADR-004: actual trace event instrumentation; no private model reasoning shown.
ADR-005: synthetic curriculum first; no scraping private course material or real student records.
ADR-006: store minimal progress and reviewed citations; raw recordings off by default.

## Failure cases
Provider unavailable → deterministic lab remains usable; assistant reports unavailable, not a fake AI reply. Retrieval no evidence → ask for approved source or label general explanation. Tool fails → terminal failure event and retry option. Voice unavailable → text. Plan impossible → show unmet constraints. SSE interrupted → resume by sequence; never duplicate writes.

## Stage 3

[Assistant data flow](AI_ARCHITECTURE.md) connects the existing authenticated shell to FastAPI via POST and SSE. PostgreSQL holds private conversation state, ordered operations and reusable synthetic course chunks. Local workspace and course queries run without provider credentials. The provider boundary is app/ai/provider.py. See [setup](AI_PROVIDER_SETUP.md).

## Stage 4 Laboratory

The protected Next.js workspace sends a typed Experiment to FastAPI. The lab dispatcher invokes pure Python engines for graph search, logic, Horn rules or grid simulation. A Snapshot carries inputs and verified results to the replay renderer. PostgreSQL stores private saved snapshots and existing chat history stores laboratory cards. See [laboratory guide](AI_LABORATORY.md).

## Phase 5 and 6 data flow

The exam center sends typed inputs to FastAPI. The planner, quiz scorer and viva handlers produce locally computed results and owner-scoped snapshots. The PDF worker returns extracted pages to the API. The document viewer queries them with ownership checks before rendering text and citations. Gemini Live uses a consent-gated session mint and a browser WebSocket with scoped credentials. Voice audio remains outside CORTEX persistence.

## Phase 7

The client captures video locally and encodes one reviewed JPEG. Authenticated FastAPI calls a separately enabled Gemini adapter. Pydantic validates the extraction, and the existing lab operates on the reviewed graph. Study rooms use authenticated polling and transactional board revisions. [Architecture and limits](PHASE7.md).

## Phase 8 release boundary

The workspace lazily loads lab, graph, lesson, exam, live, rooms and evaluation views. The local faculty route links to those real features. /health serves as process liveness and /api/v1/ready probes PostgreSQL. The proposed hosted topology uses a same-site HTTPS Vercel frontend and a Caddy-proxied persistent API with private PostgreSQL. The locally tested container runs as UID 10001. GitHub Actions defines quality checks and has no deployment job. [Deployment and rollback](DEPLOYMENT.md).
