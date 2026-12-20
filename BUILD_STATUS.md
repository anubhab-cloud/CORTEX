# Build status
Stage 3 local implementation verified on 18 December 2026. **Live provider acceptance pending.** No key or approved provider spend was available. [Results](docs/AI_EVALUATION_RESULTS.md) and [setup](docs/AI_PROVIDER_SETUP.md).

Stage 2 passed local acceptance on Windows on 18 December 2026. [Commands, results and screenshots](docs/EVIDENCE.md#stage-2--18-december-2026) and [setup](README.md) are available.

| Stage | Status | Evidence |
|---|---|---|
| 0 | Drafted | PRD/TRD/design/agent/skills/roadmap |
| 1 | Local foundation verified | 5 pytest cases and 8 browser cases passed, production build, lint, type checks and PostgreSQL verified |
| 2 | Local personalized workspace verified | PostgreSQL 0002, 9 pytest cases, 12 browser cases, lint, type checks and production build passed |
| 3 | Local pass, live gate open | 0003, 17 backend and 16 browser tests, 60 local benchmark turns, 132 source checks |
| 4 | Local lab verified, provider explanation pending | Revision 0004, 136 backend tests, 19 Chromium tests. [Evidence](docs/EVIDENCE.md#stage-4) |
| 5 | Local planning, quiz and formative viva verified. Expanded assessment pending. | Confirmed plan revisions, server-side scoring, response-derived recommendations and text viva |
| 6 | Private documents and voice setup verified locally. Live provider gate open. | Page citations, private deletion, consent, token fixture and mic-denied fallback |
| 7 | Local visual canvas, private collaboration and direct audio. Full gate open. | 0010, validated frames, invitations, synchronized cards, private practice, room calls |
| 8 | Local faculty demo and container smoke verified. Hosted release gate open. | 149 backend tests, 32 Chromium tests, 32 executed deterministic cases and PostgreSQL 0010 |

Open decisions include faculty approval, initial course and material permissions, model availability, language review, budget, hosting, authentication provider, repository visibility and final design. No cloud resources were provisioned. No provider calls or accuracy measurements were made.

Docker Desktop was offline. Compose configuration validated and standalone PostgreSQL 19 handled migrations and real API checks. Container startup remains unverified. Keep all data synthetic. Local email/password accounts use saved recovery codes. Supabase, SMTP and Google OAuth remain unconfigured. Before Stage 4, verify real Gemini access, consent, spend, live multilingual tutoring, citations and embeddings. Review the results and authorize Stage 4 separately.
