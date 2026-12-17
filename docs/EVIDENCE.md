# Evidence register
Stage 1 observations follow the original planning register. Later P0, provider and release evaluations remain pending.

| ID | Requirement | Commit / environment | Command or method | Actual result | Artifact | Status |
|---|---|---|---|---|---|---|
| E00 | Planning baseline | local planning package | document review | requirements drafted | PRD.md / TRD.md | drafted |
| E01 | Provider availability | — | official docs + account smoke | not run | — | pending |
| E02 | P0 tests | — | pytest / browser smoke | not run | — | pending |
| E03 | Live voice | — | consented local session | not run | — | pending |
| E04 | Evaluation | — | fixed benchmark | not run | — | pending |
| E05 | Deployment | — | HTTPS/auth smoke | not run | — | pending |

Record failures as well as passes. Never store secret keys, private messages, student identifiers or raw recordings in evidence.

## Stage 1 · 18 December 2026

Windows x64, PowerShell, Node 26.13.1, npm 11.20.0, Python 3.13.2, uv 0.12.13. Baseline 2c8d3f2 was clean. Reviewed root and docs Markdown and all five repository playbooks before implementation.

| Area | Installed versions |
|---|---|
| Web | Next.js 16.5.3, React and React DOM 19.3.1, TypeScript 5.9.3, Tailwind and PostCSS plugin 4.3.5, PostCSS 8.5.35, Motion 15.0.3, Lucide React 1.94.0 |
| API | FastAPI 0.168.2, Uvicorn 0.58.0, Pydantic 2.14.4, pydantic-settings 2.16.4, SQLAlchemy 2.1.10, Alembic 1.20.1, psycopg 3.3.10, PostgreSQL 19.0 |
| Checks | Playwright 1.66.0, Chromium headless shell 160.0.8195.19, axe Playwright 4.14.1, ESLint 9.39.5, Prettier 3.10.3, pytest 9.2.0, httpx 0.29.0, Ruff 0.17.8, mypy 2.5.0 |

Direct pins and transitive resolutions are in [web manifest](../apps/web/package.json), [npm lock](../package-lock.json), [API manifest](../apps/api/pyproject.toml) and [uv lock](../apps/api/uv.lock). Checked [Next installation](https://nextjs.org/docs/app/getting-started/installation), [Tailwind with Next](https://tailwindcss.com/docs/installation/framework-guides/nextjs), [Motion React requirements](https://motion.dev/docs/react-installation), [FastAPI](https://fastapi.tiangolo.com/tutorial/) and [SQLAlchemy psycopg](https://docs.sqlalchemy.org/en/20/dialects/postgresql.html#module-sqlalchemy.dialects.postgresql.psycopg). Local installation, compilation and runtime tests establish compatibility for the recorded environment.

### Change history and checks

Each change was committed and pushed to main. API commands used the executables in apps/api/.venv/Scripts from apps/api. Web commands ran from the repository root. The browser suite exercised 82b7b67 with tests and screenshots committed at 05940d5.

| Change | Command or method | Exit / observations |
|---|---|---|
| 0737a03, 1c25346 | `uv sync --directory apps/api`, `uv lock --directory apps/api --offline`, `npm.cmd install --no-fund --no-audit` | 0 each after cache access was restored. npm warned ESLint 9 is out of support |
| 771592b | `docker compose -f infra/compose.yaml config -q` with a generated environment password | 0. Docker engine unavailable, no Compose runtime claim |
| 771592b | `alembic upgrade head`, `alembic current` | 0 each, 0001 at head. First sandboxed connection timed out, retried against a dedicated loopback PostgreSQL 19.0 cluster on port 55433 |
| f0e279f | `ruff format app tests`, `ruff check app tests`, `mypy --strict app tests`, `pytest -q` | 0 each after import sorting and explicit boundary handling. 7 files checked, 5 tests passed including both health routes, IDs, CORS, errors, database unavailable/unconfigured and real SELECT 1. Starlette warned about future httpx TestClient compatibility |
| f0e279f | `uvicorn app.main:app --no-access-log`, PowerShell Invoke-WebRequest | HTTP 200 on both health URLs, system status, /docs and /openapi.json. Status reported healthy, connected, unconfigured for application, database and AI respectively |
| b018189, a492ff8, cb61fc0, aadde76, 82b7b67 | `npm.cmd run build`, `npm.cmd run lint`, `npm.cmd run typecheck` | 0 each. Generated 14 static pages including framework routes. Root start command misrouted hostname argument, corrected with `npm.cmd run start -w apps/web -- --hostname 127.0.0.1`. HTTP 200 on /workspace |
| 44c2f0f | `node scripts/init-db.mjs` and isolated copy in artifacts/local/setup with Compose config validation | 0. Existing configuration preserved and fresh configuration generated separately |
| 05940d5 | `npm.cmd test` | 0. 8/8 passed. Initial 7/7 suite expanded to catch duplicate composers during transition (7/8). Fixed in 82b7b67 and reran |
| Dependencies | `npm.cmd audit --audit-level=high`, `uv audit --directory apps/api --locked` | 0 each. No known vulnerabilities reported. uv audit experimental. Tracked-file pattern scan found no matching private key headers, common provider tokens or generated PostgreSQL passwords |

### Browser evidence

Chromium at 900px height with reduced motion. Each study flow checked navigation, keyboard selection, live status, overflow, assistant focus and Escape, Hindi persistence, a lesson tab and route shells. Separate tests covered all interface preferences, conversation preference and draft continuity, disabled sending, aborted API traffic, an empty exam and an invalid route. Three axe scans found no violations for the configured WCAG tags on /, /workspace and /assistant. This sample does not establish full accessibility compliance or translation quality.

| Width | Interactive illustration | Synthetic dashboard | Unsent draft |
|---|---|---|---|
| 360px | [Home](screens/home-360.png) | [Workspace](screens/workspace-360.png) | [Assistant](screens/assistant-360.png) |
| 768px | [Home](screens/home-768.png) | [Workspace](screens/workspace-768.png) | [Assistant](screens/assistant-768.png) |
| 1440px | [Home](screens/home-1440.png) | [Workspace](screens/workspace-1440.png) | [Assistant](screens/assistant-1440.png) |

No live AI, personal records, authentication, cross-user checks, voice sessions, deployment or academic evaluation were part of Stage 1. Docker runtime and clean installation on other operating systems remain unverified.
