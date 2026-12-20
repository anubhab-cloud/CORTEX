# API reference

Use /openapi.json on a development server or inspect the [generated types](../packages/contracts/api.ts). Production omits the interactive schema routes. Private routes require the session cookie. Browser writes use X-Cortex: web and the same authenticated account.

| Area | Endpoints under /api/v1 |
|---|---|
| System | GET /health, /ready, /system/status |
| Accounts and academics | /auth, /onboarding, /profile, /catalog, /topics, /progress, /dashboard |
| Assistant | /conversations, /chat/stream, /sources, /runs and /actions |
| Algorithms | POST /lab/run and GET /lab/benchmark |
| Assessment | /plans, /quizzes, /analytics/learning and /viva |
| Visual, documents and live | /vision, /documents and /live |
| Collaboration | /rooms, /rooms/{id}/board, /rooms/{id}/messages and /rooms/{id}/call |
| Verification | GET /evaluation/cases returns input, expected and observed results, microseconds and case status |

[Stage 3 API details](../TRD.md#stage-3-assistant-api) · [Exams](EXAMS.md#api) · [Live and documents](LIVE_DOCUMENTS.md#contracts) · [Rooms and visual](PHASE7.md#api-and-data).
