# CORTEX AI
**Beyond Conversation. Beyond Language.**

An academic workspace for engineering students. Read synthetic lessons, track progress, search approved passages and review study changes in the assistant.

## Status

**Stages 1–8 implemented locally; external provider, container and hosted release gates remain open.** The academic workspace, grounded text assistant, deterministic AI lab, study planning, formative practice, private PDF citations, teaching board/rooms and faculty demo have local verification. External Gemini text, embedding, live voice, STUN/TURN and hosted deployment still require approved configuration and testing.

| Workspace | What to explore | Local status |
|---|---|---|
| `/workspace` | Personalized study dashboard, progress and revision | Verified |
| `/assistant` | Course-grounded answers, source evidence and confirmed actions | Lexical mode verified; live provider pending |
| `/lab` | BFS/DFS/A*, logic inference and replayable simulations | Deterministic engines verified |
| `/exam` | Last-day exam prep, private subjects and question papers, study plans, quiz feedback and text viva | Local workspace |
| `/live` | Private text PDF library, page citations and consent-based voice setup | PDF and voice-token fixtures verified; real voice pending |
| `/rooms` | Invite-only discussion, shared graph cards and direct audio | Local preview; configure STUN/TURN for cross-network calls |
| `/demo` | Synthetic faculty demo and evaluation report | Local walkthrough verified |

See [build status](BUILD_STATUS.md), [evidence register](docs/EVIDENCE.md) and [provider setup](docs/AI_PROVIDER_SETUP.md). Use synthetic accounts only.

## Last-day exam prep

Use the [last-night exam workflow](docs/LAST_NIGHT_EXAM.md) to rank likely questions across uploaded papers and faculty priorities, then prepare source-based answers and revision notes. These are revision priorities, not predictions of guaranteed exam questions.

Open **Try Exam Prep** on the running CORTEX site for a synthetic walkthrough without an account. It covers a BFS lesson, a sample paper question, recall practice and feedback.

Open **Exam preparation → Last-day exam prep**. Create a private subject and list syllabus topics on separate lines. Add selectable-text PDFs as theory notes or previous-year papers. To see matching excerpts, enter a topic from the course. Previous-year questions include the source filename and page, paper year when supplied, and marks when the text explicitly identifies them.

Practice prompts reuse sentences from your notes. Your revision sheet uses recorded attempts to show recent misses, topics with a correct answer after an initial miss, and syllabus topics you have yet to test. Enter the minutes you have available to split that time across up to three review priorities. Use **Print revision sheet** to print or save to PDF.

In the assistant on the Exam and Assistant pages, select your private subject under **Answer from**. CORTEX matches passages locally and cites the filename and page. Answer excerpts appear in your private conversation history. Scanned PDFs require a text layer and previous-year extraction expects numbered questions. Search uses keyword matching.

For an irregular paper, open **Preview and tag a question** on an attached previous-year paper. Review the extracted text and save one custom question and its optional marks per page. Use **Remove saved PDF excerpts** in the private PDF library to clear excerpts across your saved private-source assistant answers. This keeps the conversation and its questions.

![Learning studio with synthetic content](docs/screens/stage2/lesson-1440.png)

## Run locally

Use Node 24+ with npm, Python 3.12+ with uv, and Docker Compose v2 or an existing PostgreSQL instance. See [tested versions](docs/EVIDENCE.md). Start from the repository root. On Windows PowerShell use `npm.cmd` and `npx.cmd` if script execution is restricted.

### Fresh setup in PowerShell

```powershell
npm.cmd ci
uv sync --directory apps/api --locked
node scripts/init-db.mjs
docker compose --env-file apps/api/.env -f infra/compose.yaml up -d --wait
uv run --directory apps/api --locked alembic upgrade head
uv run --directory apps/api --locked python -m app.seed
uv run --directory apps/api --locked python -m app.ai.retrieval
uv run --directory apps/api --locked uvicorn app.main:app --no-access-log
# In a second PowerShell window from the repository root
npm.cmd run dev -w apps/web -- --hostname 127.0.0.1
```

### Fresh setup in a POSIX shell

```sh
npm ci
uv sync --directory apps/api --locked
node scripts/init-db.mjs
docker compose --env-file apps/api/.env -f infra/compose.yaml up -d --wait
uv run --directory apps/api --locked alembic upgrade head
uv run --directory apps/api --locked python -m app.seed
uv run --directory apps/api --locked python -m app.ai.retrieval
uv run --directory apps/api --locked uvicorn app.main:app --no-access-log
# In a second terminal from the repository root
npm run dev -w apps/web -- --hostname 127.0.0.1
```

Open [CORTEX](http://127.0.0.1:3000), [workspace](http://127.0.0.1:3000/workspace) and [API docs](http://127.0.0.1:8000/docs). Stop the servers with Ctrl+C. Run `docker compose --env-file apps/api/.env -f infra/compose.yaml down` to stop the database while retaining its volume. Keep the generated password with its volume.

### Configuration

The setup script generates a random password and matching URL in ignored `apps/api/.env` only if absent. Compose binds PostgreSQL to loopback port 5432. For an existing database, skip the script and Compose. Set `DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:PORT/DB` in that file with URL-encoded values. Use a dedicated development database. Migration 0002 creates the academic schema. The repeatable seed inserts missing synthetic records. Migration 0003 adds the assistant. Existing checkouts need dependency sync, migrations, seed and retrieval indexing above. Keep an existing DATABASE_URL if that database is already running. Without DATABASE_URL the API reports an unconfigured database. Omit the variable entirely for this mode.

See [.env.example](.env.example) for exact browser origins and optional API base URL. Keep the public URL in `apps/web/.env.local` and rebuild after changes. Keep credentials server-side. No AI keys are needed.

## Explore and test

1. Open [the local workspace](http://127.0.0.1:3000/workspace). Use 127.0.0.1 for both services so the strict session cookie travels with API calls. Register with a synthetic email and a unique test password of 15–256 characters. Save the one-time recovery code privately. Reset password accepts that code, rotates it and invalidates earlier sessions. There is no email delivery, identity verification or fallback if both secrets are lost.
2. Enter a display alias, interface and learning languages, academic details, enrolled subjects, study goal, daily minutes and optional exam dates. Check the review page before saving. Edit everything from Settings, including timeline visibility. Sign out there.
3. Choose Artificial Intelligence or Discrete Mathematics in Learn. The two synthetic subjects cover six modules and 17 topics. They do not represent an official university syllabus. Filter lessons by status or use global search for a subject, module, topic or approved card.
4. Try a question. Save a note or recall card, queue a topic, mark it difficult, or mark completion explicitly. Revisit the dashboard to resume. Opening a lesson and answering a question leave completion unchanged. Only saved notes persist.
5. Open Knowledge to explore prerequisite arrows, select nodes, pan, zoom or use list view. Visit Exam to review dates. Open [Assistant](http://127.0.0.1:3000/assistant), try “Explain BFS”, expand a source, then ask “Add BFS to revision”. Confirm or cancel. Inspect [Evaluation](http://127.0.0.1:3000/evaluation) for routing checks and your usage. See [assistant API](TRD.md#stage-3-assistant-api).
6. The language selector updates the account. English is the fallback for partial Hindi, Hinglish, Kannada and Bengali interface previews. Learning language is a separate preference. The sample lessons are in English.
7. See [API contracts](TRD.md#stage-2-implemented-api) and [data ownership](docs/DATA_MODEL.md). With the API running, use `npm run contracts` after schema changes to regenerate [TypeScript types](packages/contracts/api.ts). GET `/health`, `/api/v1/health` and `/api/v1/system/status` remain public. OpenAPI is at `/openapi.json`.

With the database and API running, stop the web dev process before building. Run these commands from the root in either shell.

```sh
uv run --directory apps/api --locked ruff check app tests
uv run --directory apps/api --locked mypy --strict app tests
uv run --directory apps/api --locked pytest -q
npm run lint
npm run typecheck
npm run build
npm run start -w apps/web -- --hostname 127.0.0.1
# In another terminal
npx playwright install chromium --only-shell
npm test
```

Use a dedicated migrated, seeded test database. Playwright expects loopback ports 3000 and 8000, creates random synthetic accounts that remain in that database and writes screenshots under test-results. Set `CORTEX_EVIDENCE=1` to refresh `docs/screens/stage3`. Review screenshots before committing. DB-backed pytest checks skip without DATABASE_URL. The migration test requires CREATE SCHEMA privileges.

## Start here
- [Product requirements](PRD.md) — audience, problem, scope, acceptance criteria.
- [Technical requirements](TRD.md) and [architecture](docs/ARCHITECTURE.md) — system and contracts.
- [Design system](DESIGN.md) and [conversation flows](docs/CONVERSATION_FLOW.md).
- [Agent instructions](AGENTS.md), [agent roles](AGENT.md), [skills](SKILL.md).
- [Roadmap](ROADMAP.md), [testing](docs/EVALUATION.md), [privacy](docs/SECURITY.md), [assignment mapping](docs/ASSIGNMENT.md), [demo](docs/DEMO.md), [report outline](docs/REPORT_OUTLINE.md).

## Initial scope
Student academic information and assistance, with an initial synthetic AI course and optional user-provided materials. No official college integration, attendance management or real student records. Faculty approval for expanded scope is pending.

Next.js and FastAPI use PostgreSQL and authenticated SSE. [Retrieval](docs/RAG_PIPELINE.md) supports optional Gemini vectors in PostgreSQL arrays and calibrated topic-aware passage ranking ([evaluation](docs/RAG_TUNING_REPORT.md)). The local algorithm lab, classical planner, quiz and formative text viva are implemented. Private PDF search supports lexical page citations. Real voice acceptance, collaboration and generated exams remain open.

## Stage 4 AI Laboratory

Open [AI Laboratory](http://127.0.0.1:3000/lab) after logging in. Try graph search, truth tables, Horn inference or the cleaning simulator. Run the usual migration command to apply 0004 to an existing database. See the [laboratory guide](docs/AI_LABORATORY.md) and [course outcomes](docs/COURSE_OUTCOME_MAPPING.md).

## Phase 5 and 6 local demo

Open `/exam` for study planning, quiz feedback, evidence-based recommendations and text viva. Open `/live` for the private PDF library, page citations and optional realtime voice. Apply migrations through 0008 and sign in using a synthetic account.

1. Open `/exam`, select BFS and preview a plan with a limited daily budget. Confirm a feasible schedule, then change the constraints and preview a revision.
2. Submit a quiz to inspect course feedback and learning recommendations. Try the reference-based text viva; it provides formative feedback, not official grades.
3. Open `/live`, upload a synthetic text-layer PDF, search for a phrase, open its cited page and delete the document.
4. Keep voice disabled unless provider availability, consent and budget have been approved. The text assistant remains the fallback.

[Exam workflow](docs/EXAMS.md) · [Voice setup and privacy](docs/LIVE_DOCUMENTS.md) · [Faculty demo walkthrough](docs/DEMO.md)

## Phase 7 local preview

Open `/live` for selected visual frames or `/rooms` for invite-only discussion, shared graph cards and direct audio. Apply migrations through 0010. [Phase 7 guide](docs/PHASE7.md).

## Phase 8 faculty and release checklist

Open [Faculty Demo](http://127.0.0.1:3000/demo) for the synthetic walkthrough. [Feature audit](docs/FEATURE_AUDIT.md) · [Deployment runbook](docs/DEPLOYMENT.md) · [Project report](docs/PROJECT_REPORT.md) · [Viva questions](docs/VIVA_QUESTIONS.md) · [Evidence](docs/EVIDENCE.md#phase-8). No public service has been deployed.

### Remaining acceptance gates

- Complete the expanded Phase 5 assessment scope.
- Verify actual provider audio, two spoken languages, session cleanup and voice latency.
- Configure STUN/TURN (`NEXT_PUBLIC_ICE_SERVERS`) for cross-network WebRTC room audio.
- Verify Docker container startup, SMTP/OAuth account recovery and HTTPS production deployment.

See the [roadmap](ROADMAP.md) for the remaining scope.

## Optional external authentication

Google OpenID Connect sign-in and verified email registration are implemented as opt-in providers on the existing account/session database. See the [authentication setup guide](docs/EXTERNAL_AUTH_SETUP.md) for migration 0015, Google callback and secure Resend configuration. Both are disabled until configured; real OAuth and email delivery acceptance must be verified after provisioning credentials.
