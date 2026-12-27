# Feature audit

Earlier baseline `cfbf985`; subsequent local evidence is in BUILD_STATUS and EVIDENCE. The production gate remains open. Earlier stage labels document observed local results. They do not establish internet deployment, live provider access or spoken-language quality.

| Feature | State and severity | Implementation | Required verification or follow-up |
|---|---|---|---|
| Registration, sign-in, recovery and roles | Functional locally · high release risk if exposed | app/auth.py | Token expiry, recovery, test-account isolation and HTTPS same-site cookies. Add enforced account enrollment policy before general public use. |
| Onboarding, dashboard, learning state | Functional locally | app/academic.py, app/study.py | Chromium journey and isolated PostgreSQL records. |
| Prerequisite graph and citations | Functional locally | app/academic.py, app/ai/retrieval.py | Run seeded graph and verify source identifiers. |
| Assistant routing and authorized tools | Functional locally | app/ai/tools.py, app/ai/service.py | Sixty routing cases and access tests. Routing does not measure answer quality. |
| Gemini text generation and semantic embeddings | Configuration/model availability probe reported locally; actual answer quality and embeddings acceptance open | app/ai/provider.py | Approved live calls under budget, retrieval recall, entailment, translation and failure/retry checks. |
| Private PDF retrieval | Functional locally, limited | app/documents.py, app/pdf_worker.py | Dependency audit, page citations, deletion and isolation. OCR and live PDF discussion remain open. |
| BFS, DFS, UCS, A*, logic, replay | Functional locally | app/engines, components/replay.tsx | Compare against fixed outputs and an independent relaxation baseline. Verify displayed traces from API results. |
| Planning and confirmation | Functional locally | app/engines/planning.py, app/exams.py | Budget limits, prerequisites, rescheduling and stale confirmation. |
| Quiz and viva | Partially functional | app/exams.py, app/viva.py | Curricular quiz scoring and formative text viva pass. Timed mock exams, generated questions and semantic viva grading remain open. |
| Live Gemini audio and voice viva | Blocked or incomplete · high | app/live.py, components/live.tsx | Real device, provider access, cancellation and fluent review. Token fixtures do not establish live audio. |
| Visual capture and screen analysis | Partially functional | components/visual.tsx, app/vision.py | Synthetic track cleanup and unsupported-browser fallback tested. Physical camera, screen picker and real provider extraction remain open. |
| Whiteboard and collaboration | Partially functional | app/rooms.py, components/teaching-board.tsx | Invite-only text, notes, graph cards, revisions, private practice and recap work. Shared freehand drawing, cursors and AI intervention are absent. |
| Room audio | Functional for two local Chromium contexts | app/room_calls.py, components/room-audio.tsx | Direct network only. Secure cross-device origin and managed relay qualification remain open. |
| Translated captions and room video | Not implemented | room interface availability notice | Implement independent consent and run multilingual real-device tests. |
| Provider fixtures | Test-only mocks | tests/test_live.py, tests/test_vision.py and chat provider tests | Keep test doubles out of the production runtime. |
| Production readiness and deployment | Partial · high | app/routes.py, infra, .github/workflows/quality.yml | Fixed liveness/readiness distinction and added HTTPS-origin startup validation. Pass independent backend, web/browser and production container CI jobs, plus separately approved hosted smoke checks before release. |

Baseline problems fixed in this phase include an HTTP liveness result being unsuitable for database-dependent routing, production accepting development origins, and stale navigation descriptions after feature implementation. Heavy sections are split from the common workspace shell. [Evidence](EVIDENCE.md#phase-8).
