# Build status

## Landing and workspace navigation refresh

Green navigation, Lucide icons and an animated lesson link to the search lab passed local verification. `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run build` and `npm.cmd run test -- landing-edition.spec.ts landing-edge-cases.spec.ts rail-stability.spec.ts` each exited 0 (18 pages generated, 10 browser tests passed). See [navigation evidence](docs/EVIDENCE.md#landing-and-workspace-navigation-refresh).

Last-night exam preparation now includes evidence-ranked PYQ/faculty priorities, time budgeting, private reviewed-text imports and source-grounded exam answer formats. Production build, 226-test backend regression (before final retrieval refinement), 11 final PostgreSQL tests on revision 0014, and two browser workflows passed. See [last-night exam evidence](docs/EVIDENCE.md#last-night-exam-priorities-and-source-grounded-answers). External model/handwriting OCR is not activated.

Landing typography and tool grid correction verified with six responsive browser cases and a production build. See [layout evidence](docs/EVIDENCE.md#tool-directory-layout).

The public landing page now leads with exam practice from course notes and past papers. Nova's launcher sits inside the hero. [Landing verification](docs/EVIDENCE.md#landing-hero-and-nova-placement) covers both themes and three viewport widths.

Light and dark appearance modes follow the system preference until the user chooses a mode. The browser remembers that choice. Local browser, type, lint and build results are recorded in [appearance verification](docs/EVIDENCE.md#appearance-verification).

## Restricted Vercel Services staging candidate · 29 December 2026

The same-origin Next.js/FastAPI Services configuration now supports HTTPS-only restricted synthetic staging with an isolated TLS database and an explicit guarded offline bootstrap. External providers and the background webhook worker remain disabled on Vercel until separately qualified. See [Vercel staging guide](docs/VERCEL_STAGING.md). This is configuration/test evidence, not confirmation of a hosted deployment.

## Chat reliability and optional signed lifecycle webhooks · 29 December 2026

Client-selected request IDs bind stream recovery to a single owner-scoped run, preventing duplicate chat writes after a lost response. The production-built UI now restores an unaccepted draft or reads the committed response. Migration 0014 supplies a durable, opt-in metadata-only signed webhook queue with bounded retries and deletion cascade. The receiver and secret are not configured; external delivery and provider integration remain unverified. See [webhook setup](docs/CHAT_WEBHOOKS.md) and [verification](docs/EVIDENCE.md#chat-reliability-and-webhooks).

## Workspace and timed exam upgrade · 28 December 2026

The study dashboard and grouped navigation now expose real progress, direct study shortcuts and keyboard search, with responsive motion. Migration `0013` adds server-enforced timed mock exams, saved answers and recovery upon reload; unfinished attempts can be safely discarded. Retains ordinary untimed practice. See [verification](docs/EVIDENCE.md#workspace-and-timed-exam-upgrade). Local tests passed; hosted deployment and live providers are still unverified.

## Hosted frontend preflight · 28 December 2026

Vercel preview/production builds now reject missing or incompatible API URLs rather than silently targeting loopback in visitors' browsers. Local builds are unaffected. See [verification](docs/EVIDENCE.md#hosted-frontend-preflight). This does not establish a hosted deployment.

Audit follow-up adds migration `0012`, a question-tagging and page-preview workflow, private PDF excerpt cleanup, and a public synthetic exam walkthrough. Windows verification and remaining hosted checks are recorded in [the audit follow-up evidence](docs/EVIDENCE.md#exam-audit-follow-up).

## Redesign and production audit · 27 December 2026

The revised interface and performance/security changes are recorded in the [release audit](docs/RELEASE_AUDIT_2026-12-27.md). Local PostgreSQL-backed pytest passed 161 tests; the first complete independent GitHub Quality run is green. Later evaluation fallback and Lab replay control regressions passed targeted local browser checks. Controlled staging is recommended; live-provider, real-device, data lifecycle and final exact-SHA CI gates remain open.


Last-day exam prep is implemented in the Exam workspace. Local PostgreSQL is at `0011`. The workflow covers private subjects and PDFs, previous-year question matching, locally grounded assistant turns, rotating recall prompts and a printable revision sheet. See the [exam-prep verification record](docs/EVIDENCE.md#last-day-exam-prep).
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

## Audit & fixes · 25 December 2026

- **Backend fixes:** Trimmed/validated `CORS_ALLOWED_ORIGINS` (`Settings.allowed_origins`), added stale-key eviction to the in-memory auth rate limiter, made DB pool sizing configurable (`db_pool_size=10`, `db_max_overflow=10`, `db_pool_timeout=5`), and surfaced safe field-level 422 validation messages. Verified with `ruff check app tests` (0), `mypy --strict app tests` (0, 57 files), and `pytest -q tests/test_api.py -k "not test_postgres"` (4 passed, 1 deselected).
- **Frontend fixes:** Surfaced backend error messages in `ApiError`, added `NEXT_PUBLIC_ICE_SERVERS` support and adaptive polling in `RoomAudio`, and stopped silently swallowing `/live/status` failures in `LiveStudio`.
- **Docs alignment:** Merged remote docs checklists (`caa9224`..`3d8a724`) and updated `README.md` and `ROADMAP.md` to reflect Stages 1–8 implemented locally.
- **Still requiring external setup/services:** Live voice model verification (`LIVE_ENABLED` remains `false`), production TURN server / HTTPS hosting, and SMTP/OAuth/Supabase for email-based account recovery. Note: Playwright E2E (`npm test`) and local API startup on port `8000` require stopping the unrelated `terrasentinel_api` container currently bound to port `8000` (or configuring a free port).
- **Gemini text & embeddings verified locally · 26 December 2026:** Configured local ignored `apps/api/.env` (`AI_ENABLED=true`, `AI_DAILY_COST_LIMIT=1.0`, `GEMINI_API_KEY` kept private and gitignored). Verified `Settings().ai_state == "configured"`, `Gemini(Settings()).health_check() == True`, and model availability (`gemini-3.5-flash-lite`, `gemini-3.6-flash`, `gemini-embedding-2`) via `google.genai.Client`. Also created gitignored `apps/web/.env.local` with `NEXT_PUBLIC_API_BASE_URL` and `NEXT_PUBLIC_ICE_SERVERS`.
- **Docker PostgreSQL & full backend test suite verified · 26 December 2026:** Started `cortex-db-1` (`postgres:19.0` via `infra/compose.yaml` with `POSTGRES_PORT=55433`), ran `alembic upgrade head`, `python -m app.seed`, and `python -m app.ai.retrieval` (`85 course chunks indexed`). Ran `uv run --directory apps/api --locked pytest -q` (**149 passed in 75.14s**) and `npm.cmd run build` (exit 0, 15/15 static pages).

## RAG calibration · 29 December 2026

The lexical/hybrid passage ranker now uses normalized technical terms, topic-frequency weighting and intent-aware section preference, with explicit comparison topic coverage. Two validated server-side ranking weights were calibrated on 13 development queries; 15 held-out queries were reported separately. The [retrieval tuning report](docs/RAG_TUNING_REPORT.md) records baseline and new retrieval metrics, including held-out requested-section selection improving from 1/4 to 4/4. This is not LLM weight fine-tuning. Offline routing evaluation passed 60/60, strict lint/type checks passed, and the PostgreSQL-backed backend suite passed 190 tests. Live provider, private-PDF ranking and hosted deployment remain outside this change.
## Field Desk visual revision · 30 December 2026 (IST)

The component-level revision replaces the prior violet cinematic template with an original product-focused study desk: interactive learning/assistant/knowledge/assessment preview, navigable product footer, updated brand and typography, collapsible sticky sidebar, real-progress dashboard, accessible auto-growing prompt input and consistent lesson/lab/exam/live/room/evaluation controls. The backend and RAG contracts were unchanged. [Reference and license register](docs/UI_COMPONENT_SOURCES.md). Final lint and production build (including strict TypeScript) passed. A local PostgreSQL-backed browser run passed 13/14, finding low sidebar-label contrast; the revised rail/contrast, desktop study flow, three WCAG accessibility scans and new preview/rail/composer interaction regression passed all five targeted final checks. Desktop/tablet/phone flows and chat reconnect were verified in the first run. Hosted deployment is deferred at the owner's request.

The concurrent persistent-theme commit `8ebd22331cc43e865d792b8fcae25a297911297b` was integrated without discarding its theme preference, hydration and switching logic. Both light and dark Field Desk appearances were redesigned; dark uses charcoal-forest surfaces, readable mint/cream accents and explicitly themed product previews, navigation, forms and graph controls. Final lint/build passed; integrated browser regression passed 12/12 (including three accessibility scans in each theme, assistant/mobile flow and persisted system/user preference at 360, 768 and 1440px). Local-only work; AWS cancelled, Vercel deferred.

## Supervised RAG section selection · 30 December 2026

Trained a compact offline intent model on 65 authored query templates, with
13/14 held-out classifications correct. Integrated it as a bounded section
preference after authorization and relevance scoring, with an opt-out and
fall-back to the existing ranker. Desired first-section selection improved
from 2/10 to 9/10 in the expanded benchmark; the previous benchmark retained
13/13 topic coverage, 4/4 section selection and 2/2 abstentions. The local
exporter produces 52 grounded training and 16 validation examples separated
by topic, plus fingerprints. [Pipeline and limitations](docs/RAG_PIPELINE.md).
This is training of a small retrieval-intent model, not a fine-tuned Gemini LLM.

## External identity — Google OIDC and email ownership verification

Optional Google sign-in and verified email registration use the existing CORTEX session and account schema. Additive revision 0015, provider configuration, short-lived browser-bound PKCE/nonce flows, single-use email tokens, restricted unverified sessions, resend limits and a mobile-compatible verification flow are implemented. No live provider credentials were available; neither provider was activated. [Setup and rollback](docs/EXTERNAL_AUTH_SETUP.md). Local evidence covers isolated PostgreSQL, actual signed fixture ID-token validation, and Chromium UI; real credentials and inbox receipt remain release gates.

## Multi-provider cited tutoring · 31 December 2026

Opt-in Gemini / Groq / DeepSeek routing, independent evidence review, strict
citation and schema validation, bounded fallback, conservative token/cost
reservation and real provider events implemented. Existing local retrieval,
private-document answers, deterministic tools and auth paths stay intact.
[Configuration and constraints](docs/AI_PROVIDER_SETUP.md). Provider keys,
approved budget and live credentialed evaluation remain release gates.

### DeepSeek free route · 31 December 2026
OpenRouter's exact free DeepSeek variant is the default route; direct paid
inference requires explicit configuration. Zero-price and privacy routing
guards fail closed to other configured providers or local search. No live
OpenRouter inference or billing is verified until a key is configured.

## Scanned study material and handwritten notes · 31 December 2026

Dedicated OCR.Space Engine 3 plus Groq Qwen 3.8 vision extraction supports
consented image/PDF input, isolated page rendering, separate text/visual
evidence, uncertainty flags, editable drafts, and explicit private-library
save. Notebook print uses selectable handwriting-style type; an experimental
Eruku public-Space line preview is separate and consent-gated. Both hosted
features require approved free-tier credentials, and are disabled by default.
[OCR setup](docs/NOTES_OCR.md) · [Eruku trial](docs/HANDWRITING_PREVIEW.md).

## Admin payment sandbox

Implemented the optional Razorpay test-only checkout under Settings. Disabled by default; there are no student charges or access changes. See [setup and limits](docs/PAYMENT_SANDBOX.md) and [verification](docs/EVIDENCE.md#admin-payment-sandbox).
The assistant answer feedback slider passed persisted-rating checks on local PostgreSQL and desktop/mobile Chromium. See [feedback evidence](docs/EVIDENCE.md#answer-feedback-slider); this is not production deployment confirmation.

## Production regression hardening · 2 January 2027

PDF import now rejects oversized selectable-page text rather than silently clipping it, and reports missing pages for review. OCR drafts disclose dedicated or selectable text shortened to output bounds. Exam answers exclude faculty-priority material from theory evidence and recognize equivalent cost terminology without weakening evidence thresholds. General AI respects the selected response language and uses an empty-citations JSON instruction. The consolidated candidate passed all 287 isolated PostgreSQL API tests, strict Python checks, frontend lint/typecheck, production build, and 8 focused real-browser integration tests. See [regression evidence](docs/EVIDENCE.md#production-regression-hardening-2-january-2027). Live provider/deployment verification is a separate gate.
