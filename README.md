# CORTEX AI

**Beyond Conversation. Beyond Language.**

CORTEX is an academic workspace for engineering students: learn from course material, prepare for exams, ask evidence-grounded questions, review private PDFs and explore algorithms in an interactive laboratory.

**Live:** [CORTEX](https://cortex-lab27.vercel.app/) · [Faculty demo](https://cortex-lab27.vercel.app/demo) · [Engineering validation report](docs/ENGINEERING_VALIDATION_2027-01-02.md)

The deployed application uses its own CORTEX account system; a Vercel account is not required. The public demo uses synthetic academic content. CORTEX is a student project, not an official university or examination service.

## Features

| Area | Route | What it does |
|---|---|---|
| Study desk | `/workspace` | Personal courses, focus, revision planning, progress and saved activity |
| Learn and Knowledge Map | `/learn`, `/knowledge` | Course lessons, prerequisites, saved resources and visual explanations |
| Study Assistant | `/assistant` | Approved-course retrieval, cited private-subject answers, reviewed study actions and configured general AI |
| Last-day exam prep | `/exam#last-day` | Theory/PYQ library, faculty priorities, time-budgeted revision, cited answers and printable notes |
| AI Laboratory | `/lab` | Deterministic BFS, DFS, A*, logic inference and planning simulations |
| Private library and live tools | `/live` | PDF page citations and optional consent-based provider features |
| Study rooms | `/rooms` | Invitation-only discussion, shared graph cards and two-person audio controls |
| Demonstration | `/demo` | Synthetic walkthrough and academic evaluation evidence |

The course-first assistant and private-source retrieval work without external models. When configured, the general tutor can request a general answer from Groq; it is labelled **General AI — not course verified**. External integrations have independent readiness, consent and usage limits; not all voice, vision, recovery and model integrations are guaranteed to be enabled.

![Learning studio with synthetic content](docs/screens/stage2/lesson-1440.png)

## Exam and notes workflow

1. Open **Exam preparation → Last-day exam prep**. Create a private subject and add syllabus topics, theory notes and previous-year papers (PYQs). Tag irregular questions manually; supply paper year and marks where known.
2. Add faculty-important questions as a separate revision signal. Rank questions using recurrence, faculty emphasis, recency, marks, syllabus and notes. These are **revision priorities, not predictions of actual exam questions**.
3. Select a question or type your own. Choose Quick answer, 5 marks, 10 marks or Revision notes. The local evidence path retrieves supporting passages, provides filename/page citations, and returns insufficient evidence when it cannot support an answer. Questions alone are not factual answer evidence, including bullet-form worksheet prompts.
4. Review and print/save the revision sheet. **Local handwriting font · Print notes or save as PDF** uses local fonts, not an external image model. The optional Eruku preview separately generates one short English line (up to 80 characters), not a full handwritten notebook.
5. For scans and diagrams, select only necessary pages and explicitly consent to OCR.Space and Groq/Qwen processing. Review uncertain or partial results before saving selected text. Draft recognition does not automatically write into the private library.

Browser-based selectable-text PDF import supports up to 50 MB and 120 pages per file, subject to extracted-text, page and library limits. Large raw PDFs are read on-device and extracted page text is sent to the API; the direct raw-PDF endpoint caps at 2 MB. Image-only pages need the separate OCR workflow or reviewed manual transcription.

[Exam workflow](docs/LAST_NIGHT_EXAM.md) · [OCR](docs/NOTES_OCR.md) · [Handwriting preview](docs/HANDWRITING_PREVIEW.md)

## Architecture

- **Frontend:** Next.js App Router, TypeScript, responsive desktop/mobile UI, browser-side PDF extraction and print styles.
- **Backend:** Python 3.12+, FastAPI, SQLAlchemy, Alembic, deterministic AI lab, private retrieval and reviewed actions. Process liveness and database readiness are separate endpoints.
- **Database:** PostgreSQL (Neon on the hosted deployment); server-side identities, sessions, private materials, revision state and durable API rate limits. Production includes migration 0018.
- **AI boundary:** Private-subject answers do not send source pages to a general external model. Consented OCR sends only selected rendered page images. Credentials stay server-side.
- **Deployment:** Vercel hosts the public release. Docker Compose supports development and production-mode container testing. GitHub Quality verifies code, not infrastructure provisioning or deployment.

[Architecture](docs/ARCHITECTURE.md) · [API reference](docs/API_REFERENCE.md) · [Data model](docs/DATA_MODEL.md) · [Security](docs/SECURITY.md) · [Deployment](docs/DEPLOYMENT.md)

## Verified engineering snapshot

As measured on **2 January 2027**:

- Full Quality baseline `1ecfeac`: 307 backend tests, 125 browser tests, all three CI jobs green.
- Follow-up release `4395f97`: 309/309 backend tests locally, including 10/10 focused authenticated exam-answer tests. Vercel deployment succeeded; backend and container CI passed; its web job was cancelled when superseded.
- CSS follow-up `cb4fc63`: live health returned HTTP 200 and four responsive layout checks passed, with measured CLS between 0.000414 and 0.043529. Its backend and container gates passed; web was pending at this snapshot.
- Finite authorized functional check: 94 PDF pages imported, five tested grounded answers and seven OCR draft pages.
- Safe performance checks: 50/50 sequential public HTTP successes and 2,966/2,966 attempted local synthetic HTTP successes, with four additional scheduled arrivals dropped before sending. Not a production capacity claim.

See the [dated engineering report](docs/ENGINEERING_VALIDATION_2027-01-02.md) for latency distributions, environment, methodology, limitations and newer local layout validation. The [Quality workflow](https://github.com/anubhab-cloud/CORTEX/actions/workflows/quality.yml) shows current CI results.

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

See [.env.example](.env.example) for exact browser origins and optional API base URL. Keep the public URL in `apps/web/.env.local` and rebuild after changes. Keep credentials server-side. No external AI keys are needed for local course search, private exam retrieval and deterministic lab flows. External AI, OCR, voice, identity and image preview require their own configuration, consent and quotas.

## Explore and verify locally

Register a **synthetic** account on loopback with a dedicated migrated development/test database; never seed production with sample users. Keep the same loopback host (127.0.0.1) for both services so the session cookie travels correctly. Save the recovery code privately; Google sign-in and email verification/reset are separately configurable ([setup guide](docs/EXTERNAL_AUTH_SETUP.md)).

- Open `/learn` to explore synthetic AI and Discrete Mathematics lessons.
- In `/assistant`, ask an approved-course question, expand a citation and preview a study action; confirm or cancel it.
- In `/exam`, attach a synthetic theory note/PYQ, select a topic, check the citation page and insufficient-evidence response, then print the revision sheet.
- In `/lab`, replay graph traversal/inference. Use two disposable accounts to test room invitations and shared board editing.
- Service probes: `/health`, `/api/v1/health`, `/api/v1/ready` and `/api/v1/system/status`. Interactive OpenAPI documentation is local-only.

With a dedicated database and API running, stop the web dev server before building. From the repository root:

```sh
uv run --directory apps/api --locked ruff check app tests
uv run --directory apps/api --locked mypy --strict app tests
uv run --directory apps/api --locked pytest -q
npm run lint
npm run typecheck
npm run build
npm run start -w apps/web -- --hostname 127.0.0.1
# In another terminal, with the API still running
npx playwright install chromium --only-shell
npm test
```

Playwright expects loopback ports 3000 and 8000 and writes test evidence locally. Use a disposable database; the migration regression needs CREATE SCHEMA privileges. CI keeps optional providers disabled and uses synthetic/mocked provider-contract tests. Regenerate TypeScript contracts after API changes with `npm run contracts` against the local API.

## Limits and next steps

- Grounded answers can still be incomplete; check original citation pages and lecturer expectations. No prediction or grade guarantee.
- Provider access and free quotas may change. OCR is a review draft; Eruku is one line only. No automatic paid fallback is assumed.
- Two-person direct audio exists; cross-network media/relay and actual device interoperability need separate acceptance. Group video and translated captions are not implemented.
- No validated production concurrency SLA, long-duration soak, exhaustive security certification or PageSpeed score is claimed. The measured mobile layout shift improved in local and four live checks; broader field/device validation remains separate.
- No official attendance, grade or university-system integration.

## Documentation

- [Product requirements](PRD.md) · [Technical requirements](TRD.md) · [Design system](DESIGN.md) · [Roadmap](ROADMAP.md)
- [User guide](docs/USER_GUIDE.md) · [Faculty demo](docs/DEMO.md) · [Project report](docs/PROJECT_REPORT.md) · [Course outcomes](docs/COURSE_OUTCOME_MAPPING.md)
- [RAG pipeline](docs/RAG_PIPELINE.md) · [Provider setup](docs/AI_PROVIDER_SETUP.md) · [General tutor](docs/GROQ_FREE_TUTOR.md)
- [API reference](docs/API_REFERENCE.md) · [Database model](docs/DATA_MODEL.md) · [Security](docs/SECURITY.md) · [Deployment](docs/DEPLOYMENT.md)
- [Current validation snapshot](docs/ENGINEERING_VALIDATION_2027-01-02.md) · [Historical evidence register](docs/EVIDENCE.md) · [Historical performance report](docs/PERFORMANCE_REPORT.md)
- [Contributor guidance](CONTRIBUTING.md) · [Agent instructions](AGENTS.md)

Earlier phase reports are historical evidence; the dated engineering validation report records the newer hosted and local verification snapshot.
