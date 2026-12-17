# CORTEX AI
**Beyond Conversation. Beyond Language.**

An academic workspace for engineering students. Read a sample lesson, compare concepts and draft a study question. Syllabus-grounded tutoring, multilingual communication, executable AI demonstrations, planning and assessment are roadmap features.

## Status
Stage 1 runs locally. See [build status](BUILD_STATUS.md), [verification](docs/EVIDENCE.md) and [screenshots](docs/screens). Use synthetic data only. There is no authentication, private storage, model integration or deployment.

![Interactive platform preview](docs/screens/home-1440.png)

## Run locally

Use Node 24+ with npm, Python 3.12+ with uv, and Docker Compose v2 or an existing PostgreSQL instance. See [tested versions](docs/EVIDENCE.md). Start from the repository root. On Windows PowerShell use `npm.cmd` and `npx.cmd` if script execution is restricted.

### Fresh setup in PowerShell

```powershell
npm.cmd ci
uv sync --directory apps/api --locked
node scripts/init-db.mjs
docker compose --env-file apps/api/.env -f infra/compose.yaml up -d --wait
uv run --directory apps/api --locked alembic upgrade head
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
uv run --directory apps/api --locked uvicorn app.main:app --no-access-log
# In a second terminal from the repository root
npm run dev -w apps/web -- --hostname 127.0.0.1
```

Open [CORTEX](http://127.0.0.1:3000), [workspace](http://127.0.0.1:3000/workspace) and [API docs](http://127.0.0.1:8000/docs). Stop the servers with Ctrl+C. Run `docker compose --env-file apps/api/.env -f infra/compose.yaml down` to stop the database while retaining its volume. Keep the generated password with its volume.

### Configuration

The setup script generates a random password and matching URL in ignored `apps/api/.env` only if absent. Compose binds PostgreSQL to loopback port 5432. For an existing database, skip the script and Compose. Set `DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:PORT/DB` in that file with URL-encoded values. Use a dedicated development database. The baseline migration only records a revision. Without DATABASE_URL the API reports an unconfigured database. Omit the variable entirely for this mode.

See [.env.example](.env.example) for exact browser origins and optional API base URL. Keep the public URL in `apps/web/.env.local` and rebuild after changes. Keep credentials server-side. No AI keys are needed.

## Explore and test

- Use the model on `/` to switch between illustrative workflows. Visit `/workspace` and `/learn` for sample objectives and lessons. Checklists reset on navigation.
- Search for pages or open the mobile drawer. `/live`, `/knowledge`, `/exam`, `/lab`, `/evaluation` and `/rooms` describe planned tools.
- Change the interface preference in `/settings`. English is the default and fallback. Hindi, Hinglish, Kannada and Bengali labels are partial, unreviewed previews. Open the assistant dock or `/assistant` to draft locally. Conversation language is independent. Reloading clears the draft.
- GET `/health` and `/api/v1/health` check the application. GET `/api/v1/system/status` checks PostgreSQL and reports AI availability. The workspace retries every 15 seconds. OpenAPI is at `/openapi.json`.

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

Playwright expects a connected database, loopback ports 3000 and 8000 and regenerates `docs/screens`. Review screenshots before committing. The backend integration test skips if DATABASE_URL is absent.

## Start here
- [Product requirements](PRD.md) — audience, problem, scope, acceptance criteria.
- [Technical requirements](TRD.md) and [architecture](docs/ARCHITECTURE.md) — system and contracts.
- [Design system](DESIGN.md) and [conversation flows](docs/CONVERSATION_FLOW.md).
- [Agent instructions](AGENTS.md), [agent roles](AGENT.md), [skills](SKILL.md).
- [Roadmap](ROADMAP.md), [testing](docs/EVALUATION.md), [privacy](docs/SECURITY.md), [assignment mapping](docs/ASSIGNMENT.md), [demo](docs/DEMO.md), [report outline](docs/REPORT_OUTLINE.md).

## Initial scope
Student academic information and assistance, with an initial synthetic AI course and optional user-provided materials. No official college integration, attendance management or real student records. Faculty approval for expanded scope is pending.

Proposed stack: Next.js/TypeScript, FastAPI/Python, PostgreSQL with pgvector, Gemini through a provider adapter, SSE, and a verified live voice integration. Group rooms and video are staged extensions. Exact model IDs, prices and quotas are not assumed.
