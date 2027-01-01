# Evidence register

## Landing and workspace navigation refresh

- Based on upstream 2f246be. Local FastAPI and Next.js, synthetic accounts only. `npm.cmd run lint`, `npm.cmd run typecheck` and `npm.cmd run build` each exited 0. The final build generated 18 pages.
- `npm.cmd run test -- landing-edition.spec.ts landing-edge-cases.spec.ts rail-stability.spec.ts` exited 0, 10 passed. Includes 320px keyboard menu, 360/768/1440 light and dark landing checks with axe and reduced motion, and animated rail geometry and destination checks. The rail test disables WebGL, triggering a Three.js context warning and avatar fallback. It does not validate the renderer.
- Local screenshot review caught a graph width selector enlarging the link arrow. Scoped it to the diagram and added a keyboard regression that checks the arrow width and Search selection after switching to Logic. Additional Chromium captures at 360/768/981/1440 on the landing page and 360/768/1440 in the signed-in workspace matched viewport widths. No production authentication or backend changes tested.

## Tool directory layout

`npm.cmd run test -- landing-edition.spec.ts` exited 0 with six cases across light and dark mode at 360, 768 and 1440 px. The tests now check for collisions between individual tool row elements and for clipped content. Screenshots are in `test-results/landing-edition-{360,1440}-{light,dark}.png`. `npm.cmd run build` exited 0 with 16 static pages.

## Landing hero and Nova placement

- `npm.cmd run lint`, `npm.cmd run typecheck` and `npm.cmd run build` exited 0. The build generated 16 static pages.
- `npx.cmd playwright test --config apps/web/playwright.config.ts landing-edition.spec.ts landing-edge-cases.spec.ts landing-planner.spec.ts journey-guide.spec.ts --grep "landing edition|mobile navigation|public lab|study goal|visitor guide"` exited 0 with 10 passing tests. The checks include both themes at 360, 768 and 1440 px, a 320 px keyboard navigation check, automated accessibility checks, Nova focus restoration and separation between the launcher and preview. The edition tests capture `landing-edition-{width}-{theme}.png` for the 360 and 1440 px cases in their test-results output.

## Appearance verification

- `npx.cmd playwright test --config apps/web/playwright.config.ts theme.spec.ts exam.spec.ts exam-demo.spec.ts` exited 0 with 9 passing Chromium tests. Covers appearance and navigation at 360, 768 and 1440 px, keyboard activation, reload persistence, the signed-in mobile exam screen and the public demo. The first merged run exposed a hard-coded light workspace header. The full rerun passed after the header used the theme's surface color.
- `npm.cmd run lint`, `npm.cmd run typecheck` and `npm.cmd run build` exited 0 on the merged web application. The build generated 16 static pages.

## Exam audit follow-up

| Check | Exit | Observed result |
|---|---:|---|
| `uv sync --directory apps/api --locked` | 0 | Installed the merged parser dependency `pypdf==7.4.2`. |
| `uv audit --directory apps/api --locked` | 0 | No known vulnerabilities or adverse project statuses across 57 packages. The earlier GitHub check failed on the old parser. |
| `alembic upgrade head` and `alembic current` | 0 | Local database advanced to `0012 (head)`. |
| `pytest -q tests/test_cram.py tests/test_pdf_worker.py --tb=short` | 0 | 6 passed and 1 Linux-only resource-limit test skipped on Windows. The first run found a 500 after a manual tag was saved, which the rerun verified as fixed. |
| `ruff check app tests` and `mypy --strict app tests` | 0 | No findings across 60 checked Python files. |
| `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run build` | 0 | Build generated 16 static pages including the public exam walkthrough. |
| `npx.cmd playwright test --config apps/web/playwright.config.ts exam-demo.spec.ts` | 0 | Mobile Chromium verified the path from the landing page through wrong-to-correct feedback without a login. |

OCR and hosted staging acceptance remain open. The tagging workflow uses selectable PDF text or a question the student types in. A student can clear saved PDF excerpts across private-source replies from the PDF library.

## Last-day exam prep

Verified on local Windows with PostgreSQL and synthetic accounts only.

| Command or method | Exit | Observed result |
|---|---:|---|
| `alembic upgrade head` and `alembic current` | 0 | Database at `0011 (head)`. The first attempt inside the network sandbox timed out. |
| `pytest -q --tb=short` | 0 | 151 passed after qualifying the practice-row ID in the revision query. The preceding run caught the ambiguous SQL column (150 passed, 1 failed). |
| `pytest -q tests/test_cram.py tests/test_chat.py --tb=short` | 0 | 10 passed following the final prompt rotation and reuse changes. |
| `ruff check app tests` and `mypy --strict app tests` | 0 | No findings across 59 checked Python files. |
| `npm.cmd run lint`, `npm.cmd run typecheck` and `npm.cmd run build` | 0 | Lint and type checks passed, and the build generated 15 static pages. |
| `npx.cmd playwright test --config apps/web/playwright.config.ts exam.spec.ts` | 0 | Four browser tests passed, covering private-subject persistence, print controls and the existing exam flow at 360, 768 and 1440 px. The first run timed out on a test locator, then passed using the combobox role. |

The API tests check same-account source access, two-account isolation, question-year and marks metadata, repeated submissions, revision evidence and private-source assistant turns. Scanned papers still require a selectable text layer. No hosted environment or model training was exercised.

## Original evidence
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

## Stage 2 · 18 December 2026

Windows and local PostgreSQL 19.0 as above. No external identity or mail settings found. Local accounts use saved recovery codes. The Stage 1 services were still running outside the sandbox, so duplicate launch attempts reported ports in use. Reused the working cluster and replaced the original API and web processes with the new builds. Docker runtime remains untested.

| Scope and commit | Commands (API executables from apps/api/.venv/Scripts in apps/api, npm from root) | Observed result |
|---|---|---|
| Audit 3e58de1 | `git status -sb`, `alembic current`, `pytest -q`, `npm.cmd test` | Exit 0 each. Clean main, 0001, 5 API and 8 browser checks passed before changes |
| Database fd0ec7b, 6ed4e48, 3f786db | `alembic upgrade head`, `alembic current`, `python -m app.seed` twice | Exit 0 each, 0002 at head. Separate transactional schema test upgraded 0002, seeded twice, found 17 topics and 17 approved resources, downgraded and verified removal |
| Accounts b665ebc, 8a29312 | `pytest -q --tb=short` | Tested missing write header, disallowed origin, role injection, student rejection, administrator success, invalid password, logout, rotating recovery, previous token revocation and forced session expiration |
| Academic API 4b85a82, 2193b3e, 1b59978 | Same pytest suite | Two unique synthetic accounts. Second account received 404 for first owner's note read/edit/delete and bookmark/revision removal, 401 for stale owner assertion. Its dashboard and context contained none of the other's records. Re-login confirmed original note remained. Also checked enrollment changes, 404 on missing and unenrolled topic, 1/15 rounded to 7%, practice, invalid edges and no completion on visit |
| Final backend 3f786db | `ruff check app tests`, `mypy --strict app tests`, `pytest -q --tb=short` | Exit 0 each, 14 Python files type checked, 9/9 pytest checks passed with one Starlette httpx deprecation warning |
| Web ab2be86 through 975e395 | `npm.cmd run contracts`, `npm.cmd run lint`, `npm.cmd run typecheck`, `npm.cmd run build` | Exit 0 each. Generated types with openapi-typescript 7.13.0 and built 14 static pages including framework routes |
| Browser b0a36b3 | `npm.cmd test` against production Next and Uvicorn | Exit 0, 12/12 passed. Three registration-to-resume flows, three navigation flows, preferences and assistant, outage and missing route, three axe checks, recovery and account edit. Browser tests leave synthetic accounts in the development database |
| Runtime and dependencies | `npm.cmd audit --audit-level=high`, `uv audit --directory apps/api --locked`, PowerShell Invoke-WebRequest | Exit 0 audits, no known vulnerabilities reported. Workspace HTTP 200, unauthenticated dashboard API 401, status healthy/connected/AI unconfigured. Tracked secret-pattern scan returned no matching files |

### Failures resolved

Initial static checks flagged import order, response type inference, the generic empty response, React effect and ref usage, and navigation markup. Corrected these and reran the checks. The first three browser journeys hit an ambiguous graph locator after completing the lesson. Selecting the list item by its accessible name fixed the test. Reviewing mobile screenshots revealed a partially visible selected node, now centered. The first combined run passed 10/11 with an unknown route mounting the protected shell. The layout now bypasses the shell for invalid routes. The final suite also covers recovery and profile editing.

### Actual browser screenshots

Each screenshot used a synthetic account at 900px viewport height. The dashboard shows a real completion from the test flow, 1/17 rounded to 6%. No secrets or recovery screens are included.

| Width | Registration | Onboarding | Dashboard | Subjects | Studio | Knowledge |
|---|---|---|---|---|---|---|
| 360px | [register](screens/stage2/register-360.png) | [onboarding](screens/stage2/onboarding-360.png) | [dashboard](screens/stage2/dashboard-360.png) | [explorer](screens/stage2/explorer-360.png) | [lesson](screens/stage2/lesson-360.png) | [graph](screens/stage2/graph-360.png) |
| 768px | [register](screens/stage2/register-768.png) | [onboarding](screens/stage2/onboarding-768.png) | [dashboard](screens/stage2/dashboard-768.png) | [explorer](screens/stage2/explorer-768.png) | [lesson](screens/stage2/lesson-768.png) | [graph](screens/stage2/graph-768.png) |
| 1440px | [register](screens/stage2/register-1440.png) | [onboarding](screens/stage2/onboarding-1440.png) | [dashboard](screens/stage2/dashboard-1440.png) | [explorer](screens/stage2/explorer-1440.png) | [lesson](screens/stage2/lesson-1440.png) | [graph](screens/stage2/graph-1440.png) |

Chromium-only checks, no physical devices or independent penetration test. No external provider, model, official university syllabus, deployment, mail, OAuth or translation quality evaluation. See [local security limits](SECURITY.md) and [API contract](../TRD.md#stage-2-implemented-api).

## Stage 3 · 18 December 2026

Audited the existing instructions, local skills, Stage 2 records, contracts and authentication at 023d744 on main. Before Stage 3 changes, 9 backend and 12 browser tests passed at revision 0002. The existing scoped session and academic context were reused. Standalone PostgreSQL 19 on loopback lacked pgvector. The local environment had no Gemini key or approved spend. Skip paid calls.

| Final check | Observed outcome |
|---|---|
| Alembic current, seed and repeated lexical indexing | 0003 head, 17 synthetic topics, 85 chunks. Upgrade and downgrade tested in a transaction-local schema |
| API system status | healthy, database connected, AI unconfigured |
| Ruff, strict mypy | Passed across 28 Python files |
| pytest -qs | 17 passed in 34.81 seconds, including two-account isolation, expired sessions, confirmation replay, expired proposals, cancellation, injection screening, provider fixtures, version refresh and local benchmark |
| npm run typecheck, npm run lint, npm run build | Passed, Next.js production build generated 14 pages |
| npm test against production build | 16 Chromium tests passed in 1.1 minutes, including three axe checks, failure recovery and Stage 2 workflows |
| npm audit and uv audit --directory apps/api --locked | No known vulnerabilities reported. uv audit is experimental |
| [Local benchmark](AI_EVALUATION_RESULTS.md) | 60/60 routing cases, 132 exact passage checks, zero provider tokens |

The initial dependency selection reported four low-severity findings. The final renderer uses patched KaTeX directly. A SQLAlchemy deprecation warning in the benchmark was fixed before the last full run. Live generation, paid embeddings, provider health, translation accuracy and physical device testing are unverified. Stage 4 was not started.

### Chromium evidence

Synthetic AI101 account, 950px viewport height, reduced motion. Full-page captures show local output. Run the [README commands](../README.md#explore-and-test) with `$env:CORTEX_EVIDENCE='1'` in PowerShell or `CORTEX_EVIDENCE=1 npm test` in a POSIX shell to reproduce.

| Width | Assistant and events | Evaluation |
|---|---|---|
| 360 | [Assistant](screens/stage3/assistant-360.png) | [Evaluation](screens/stage3/evaluation-360.png) |
| 768 | [Assistant](screens/stage3/assistant-768.png) | [Evaluation](screens/stage3/evaluation-768.png) |
| 1440 | [Assistant](screens/stage3/assistant-1440.png) and [lesson dock](screens/stage3/dock-1440.png) | [Evaluation](screens/stage3/evaluation-1440.png) |

## Stage 4

Stage 3 baseline was 439a22d on main. The prior baseline passed 17 backend and 16 browser tests. Stage 4 reused its student authorization, chat history, streaming contracts, course links and evaluation screen. Gemini remained unconfigured.

| Command | Exit and observed result |
|---|---|
| alembic current | 0, revision 0004. Rollback also covered in a transaction-local schema. |
| ruff check app tests and mypy --strict app tests | 0, 37 Python source files checked |
| pytest -q --tb=short | 0, 136 passed in 44.01 seconds, including 117 deterministic engine cases and cross-account history checks |
| python -m app.ai.evaluate | 0, 60 of 60 Stage 3 routing cases |
| npm run typecheck, npm run lint and npm run build | 0 after fixing an evaluation state declaration |
| npm test | 0, 19 Chromium tests including Stage 1–3 regressions and lab at 1440, 768 and 360 pixels |

The first suite run caught tutor requests routed to graph comparison. Comparison now requires a graph, example or lab cue. An early Chromium attempt ran before the server started. The first ready attempt timed out on a textarea label selector and passed after using its accessible textbox role and name.

[Desktop search](screens/stage4/search-1440.png) · [Mobile search](screens/stage4/search-360.png) · [Tablet comparison](screens/stage4/compare-768.png) · [Inference](screens/stage4/forward-1440.png) · [Truth table](screens/stage4/logic-1440.png) · [Agent simulator](screens/stage4/agents-1440.png)

Run with LAB_SHOTS=1 to regenerate synthetic lab captures. The lab uses bounded synchronous engine execution and English descriptions. Provider-generated multilingual and bilingual explanations remain unverified and are absent from this implementation. Proof replay shows a bounded dependency tree and a sequential log. Stage 5 requires separate approval and planning-specific fixtures and contracts.

## Phases 5 and 6

Baseline d00d672 had 136 backend and 19 Chromium cases. The unified audit reused its authentication, student persistence, grounded text assistant and lab. The initial Phase 5 regression passed 140 backend cases and 22 browser cases. The expanded suite passed 143 backend cases in 54.29 s and 24 browser cases in 1.6 min. A test-only authentication rate-limit collision was corrected by assigning isolated client identities. The application limit was preserved.

| Verification | Observed outcome |
|---|---|
| alembic upgrade head and alembic current | 0008 at head on local PostgreSQL |
| ruff check app tests and mypy --strict app tests | Passed, 48 Python source files |
| pytest -q --tb=short | 143 passed. Targeted reschedule and viva tests also passed after the last plan API change. |
| npm run lint, npm run typecheck and npm run build | Passed |
| npm test | 24 passed. Focused exam and live suite passed again after provider, viva and plan changes. |
| uv audit --directory apps/api --locked and npm audit --omit=dev | Initial PDF parser findings resolved by upgrading pypdf to 6.21.4. No known advisories in the final audit. |
| External voice evaluation | Skipped. No configured approved Gemini Live project. No external audio request or charge was made. |

[Desktop exam](screens/stage5/exam-1440.png) · [Tablet exam](screens/stage5/exam-768.png) · [Mobile exam](screens/stage5/exam-360.png) · [Private document citation](screens/stage6/documents-360.png)

The browser document flow records real extraction time in the UI. The English local viva uses reference cues and shows its criteria. Timed mock exams, model-generated and descriptively graded assessments, drag-and-drop scheduling, vector document ingestion, assistant-led spoken tool execution, document conversation and voice viva remain pending. Voice token minting was tested with a fixture. Audio, language quality, interruption, resumption and voice latency need a real provider test. Both full phase gates remain open. Prior to Phase 7, finish the Phase 5 assessment scope and verify two spoken languages, session cleanup and the integrated planning-to-voice-viva demonstration.

The final responsive feature rerun passed all five cases in 13.0 s after correcting the mobile file-input overflow. The one-page synthetic PDF shown in the captured browser run took 496 ms to extract. This is one local observation. GitHub reported that the repository is public and uses main as its default branch. Screenshots and fixtures contain synthetic inputs only.
The final backend tree with the patched PDF parser passed all 143 tests in 53.87 s.

## Phase 7

The audit started at 73c647f on main. The local baseline passed 143 backend tests at migration 0008. Prior Phase 6 evidence verified the document library and disabled voice fallback. No configured project could verify live voice or multimodal calls.

| Verification | Observed result |
|---|---|
| alembic current | 0009 on local PostgreSQL |
| ruff check app tests and mypy --strict app tests | Passed |
| pytest -q --tb=short | 145 passed in 57.59 s. Final targeted room tests independently passed with the private practice card extension. |
| npm run lint, npm run typecheck and npm run build | Passed after renaming room schema components that collided with existing chat and notes types. |
| npm test | 28 passed in 2.3 minutes. First Phase 7 run selected both the page alerts and route announcer. Exact text selectors resolved the test failures. |
| Room board propagation | 1,426 ms at 360 px, 1,398 ms at 768 px and 1,423 ms at 1440 px. Measured from user click until a new note became visible in a second Chromium context on the same machine. Poll cadence is two seconds. |
| Provider visual analysis | Used a controlled server fixture for output and limits. Actual model media, translated captions and provider charges were not measured. |

[Mobile room](screens/stage7/rooms-360.png) · [Tablet room](screens/stage7/rooms-768.png) · [Desktop room](screens/stage7/rooms-1440.png) · [Local capture canvas](screens/stage7/visual-1440.png)

Screenshots contain synthetic accounts and media. Local capture cleanup was exercised using a synthetic MediaStream track. Physical cameras and a supported browser screen picker require manual verification. Room media transport, translated captions, room AI participation and the complete group assessment and media demonstration remain pending. [Reproduction instructions](DEMO.md#phase-7-local-faculty-demo).

### Phase 7 continuation

The backend suite passed 146 tests at migration 0010. The final focused room suite passed both tests, including stale edit rejection, board reordering, signaling isolation and call revocation. The production build, lint and TypeScript checks passed again.

The final Phase 7 Chromium run passed four tests in 56.4 s. The desktop test used two local Chromium contexts with separate student accounts, real WebRTC transport and a synthetic oscillator as microphone input. The measured time from opening the audio call to receipt of an unmuted remote track was 3,829 ms in that single run. Ending the call stopped the microphone track. Mobile, tablet and desktop room note propagation measured 1,409 ms, 1,466 ms and 1,424 ms respectively in the new run. Different-device hardware and network traversal, translated captions, camera-provider extraction and provider billing remain unverified.

## Phase 8

The audit began with local Phase 7 commit cfbf985 and a 146-test backend baseline. No external provider sessions or hosted deployment were made.

| Command or measurement | Actual result |
|---|---|
| pytest -q --tb=short | 149 passed in 58.52 seconds |
| npm test | 32 passed in 3.2 minutes, including the faculty fallback and three viewport widths |
| Ruff, mypy, ESLint, TypeScript and production build | Passed |
| python -m app.verification | 32 executed, 32 passed. 58 registered with separate or pending evidence |
| uv audit --directory apps/api --locked and npm audit --omit=dev | No known advisories reported |
| Initial /workspace scripts | 822,343 to 745,114 uncompressed bytes, 9.4% reduction |
| docker compose config --quiet and workflow YAML parse | Passed using synthetic paths and hostname |
| docker build and local container smoke | Passed with locked API dependencies, fresh PostgreSQL migrations, non-root runtime, readiness, HTTPS-origin CORS and closed schema |
| Caddy isolated configuration validation | Passed. No real certificate was requested |
| GitHub Actions, hosted TLS and live provider | No run. Hosted configuration and approval are pending |

Initial Docker CLI checks found the engine offline. Starting Docker Desktop resolved the local blocker. The smoke poll observed an expected startup refusal and then a working readiness response. Local production templates were verified in parts, with no public listener or hosted proxy chain tested.

[Desktop demo](screens/stage8/demo-1440.png) · [Mobile demo](screens/stage8/demo-360.png) · [Tablet demo](screens/stage8/demo-768.png) · [Evaluation](screens/stage8/evaluation-1440.png)

The faculty fallback used the real A* engine, the authenticated planner with explicit confirmation and the formative text viva. Real model-generated Hinglish explanation, voice viva, hosted CI and deployment remain acceptance gaps. [Audit](FEATURE_AUDIT.md) · [Report](PROJECT_REPORT.md) · [Deployment runbook](DEPLOYMENT.md).


## Hosted frontend preflight

28 December 2026, Linux cloud checkout based on `f0988c85f6098e671e838b365a5b84f9f6d8e417`, Node 24.24.0. No hosted project or provider call was made.

- `node --test scripts/test-hosted-config.mjs`: exit 0, 3 tests passed (24 invalid preview/production combinations, valid configurations, local development).
- `npm run typecheck`: exit 0. `npm run build`: exit 0, 16 static pages.
- `env -u NEXT_PUBLIC_API_BASE_URL VERCEL=1 VERCEL_ENV=preview npm run build`: expected exit 1, explicit missing API URL message.
- Actual HTTPS API reachability, database readiness, cookie round trips, and provider acceptance remain separate hosted gates.


## Workspace and timed exam upgrade

28 December 2026, separate Linux cloud checkouts of `f0988c85f6098e671e838b365a5b84f9f6d8e417`; incremental commits preserve the hosted configuration guard. All accounts, courses and database contents for verification were synthetic.

### Workspace

- `npm run lint`, `npm run typecheck` and `npm run build`: exit 0, 16 static pages. Actual Chromium against a local PostgreSQL-backed API at 1440, 768 and 360 CSS pixels: no horizontal overflow, zero automated WCAG 2.0/2.1 A/AA axe violations at those three widths. Ctrl+K opened the command palette, a FIFO query returned a real search result, Escape dismissed the palette, and the laboratory shortcut navigated correctly. Screenshots were reviewed and delivered privately; they are not evidence of a hosted service.

### Timed mock exams

- Isolated PostgreSQL 16.2, `alembic upgrade head` through `0013`, synthetic seed and 85 indexed course chunks. Full `pytest -q`: **163 passed** in 120.98 seconds; three exam integration cases passed. Deadline expiry, cross-account isolation, persisted choice validation, idempotent final grading and unenrollment discard were tested. Ruff and strict mypy passed.
- Production Next build generated 16 static pages. Local actual Chromium on 390 CSS pixels: `Timed mock exam saves answers and resumes on reload` passed, 1/1 in 14.9 seconds. Test created a timed attempt, persisted a choice, reloaded and restored it, finished the attempt, and confirmed persisted score history and no horizontal overflow. Initial browser launch limitations were resolved with an available Chromium binary. First actual run caught delayed radio selection; optimistic selection with rollback, a distinct saving label, and server-confirmed progress fixed the issue before the final passing test.
- No AI model, live voice provider, public deployment, or real learner records were used. Independent exact-release GitHub Quality run and hosted/provider acceptance remain separate checks.

Final follow-up: the active timed attempt hides the format and start controls, uses the workspace violet palette and semantic confirmed-answer progress bar, and restores controls after grading. Targeted ESLint and the production Next build (TypeScript, 16 static pages) passed. The expanded actual 390px Chromium test against fresh PostgreSQL passed again (1/1, **13.1 seconds**) after the final style/visibility changes. No new backend changes in this follow-up. Final screenshot reviewed.


## Chat reliability and webhooks

29 December 2026; isolated synthetic PostgreSQL 19.0 test database, Python
3.12.16, locked API/web dependencies. Migration 0014, seed and index passed.

- `ruff check app tests` and `mypy --strict app tests`: exit 0 (62 typed files).
- `pytest -q tests/test_chat.py tests/test_webhooks.py`: **17 passed**.
  Includes existing local and provider-fixture chat, request-ID duplicate
  suppression and replay, cross-account isolation, disabled webhook behavior,
  metadata-only signed payload, retry with stable delivery ID, cascade deletion,
  authorization of cancellation and five-attempt exhaustion.
- `npm run lint`, `npm run typecheck`, `npm run build`: exit 0; production
  build generated all 16 static pages. `npm run contracts` regenerated the
  optional request ID from the running API's OpenAPI schema.
- In production-built local Next.js and real API/DB, targeted Playwright
  `assistant.spec.ts` cases passed separately with Chromium 158 (alternate
  packaged binary because the standard download was unavailable): a dropped
  completed response on mobile 390px recovered exactly one saved question and
  answer without reposting (4.1s); a POST aborted before acceptance restored
  the draft and displayed a chat-scoped alert (4.9s). A combined alternate
  browser run closed between contexts; fresh processes passed both cases.
- No live AI/provider credentials, actual outbound receiver or public
  deployment were exercised. Webhook sending remains disabled until an
  explicitly approved HTTPS endpoint and dedicated secret are configured.

### SSE CI follow-up

Quality run 52431911505 passed backend and production containers; web lint,
typecheck, audit and build passed, but the full browser job reported 37 passed
and three stale SSE transport fixtures failed. The fixtures now use the
client-selected request UUID and separate stream POSTs from history GETs.
Malformed or mismatched event frames fail closed without history recovery;
recovery requests inherit caller cancellation and have a per-attempt timeout.
The six targeted SSE tests in `tests/stream.spec.ts` passed locally (4.5s),
including fragmented CRLF, duplicate/gap handling, truncated response,
partial replay, wrong run and abort. Local web lint and strict typecheck
passed. Full hosted provider and deployment remain unverified.


### Vercel Services staging candidate

Configuration tests: `node --test scripts/test-hosted-config.mjs`, 4 passed.
Backend strict lint/types (64 files) passed. An isolated PostgreSQL 19
test instance migrated/seeded/indexed, then the generated offline SQL
initialized a second distinct empty local database with revision 0014,
17 topics, 85 chunks, zero users; repeat bootstrap refused the non-empty
DB. `pytest -q tests/test_vercel_staging.py tests/test_readiness.py
tests/test_migration.py` passed 18/18 including real transaction-local
statement timeout, secure same-origin sessions, CSRF origin rejection, and
validation of hosted DSN/TLS, pool and feature gates. No hosted database,
provider, or deployment exercised during this code test.

### Retrieval calibration (29 December 2026)

Base commit: `89e595208839901d7b02b0dde50a2d597cda69e9`. Python 3.12.16, locked dependencies, isolated synthetic PostgreSQL 16.16 on loopback (no external database or provider). Migration to revision 0014, seed and index completed successfully, 85 chunks. `ruff check app tests` and `mypy --strict app tests` passed (66 source files); offline routing evaluation 60/60; `python -m app.ai.retrieval_evaluate --tune` ran 12 development-grid trials and reported 15 held-out cases. `pytest -q` passed 190/190 in 104.74 s including comparison, multilingual section selection, hybrid fixture and authorization. [Report](RAG_TUNING_REPORT.md). Actual Gemini calls, LLM weight training and hosted deployment were not exercised.
### Field Desk component revision (30 December 2026 IST)

Base SHA `0059af6364b26263923923059669c02aded004ea`. Web npm lockfile unchanged; MIT Prompt Kit auto-growing textarea adapted with an attribution notice. `npm run lint`, `npm run typecheck`, and `npm run build` passed. Browser: local production Next.js, FastAPI and isolated PostgreSQL 16.16 with synthetic users, Chromium 158.0.8127.0. `playwright test foundation.spec.ts assistant.spec.ts` initially passed 13/14 in 2.6 minutes; the single contrast failure was three sidebar section labels on the pale rail. Darkened labels and kept the assistant reachable on the sticky rail. Final build passed; `playwright test foundation.spec.ts --grep 'accessibility|field desk|study flow 1440'` passed 5/5 in 39.6 seconds, including WCAG automation for landing, workspace, assistant, and the preview quiz, collapsed rail, auto-growing textarea and Shift+Enter. The latest full GitHub check remains pending. No cloud deployment requested for this revision.

Integrated with main `8ebd22331cc43e865d792b8fcae25a297911297b` (persistent theme functionality) without history rewriting. Updated both visual themes, retained the system preference and explicit local-storage override. Production lint and build passed again. `playwright test foundation.spec.ts theme.spec.ts assistant.spec.ts --grep 'accessibility|field desk|appearance follows|study flow 360|Assistant 360'` passed 12/12 in 1.1 minutes using synthetic PostgreSQL and Chromium 158; zero automated WCAG violations on landing, workspace and assistant in both light and dark. Theme persisted across reload/navigation at 360, 768 and 1440px. No live provider or deployment was exercised.

## External identity acceptance

- Isolated PostgreSQL: `alembic upgrade head`, seed, retrieval ingest (85 course chunks), then `pytest -q tests/test_external_auth.py tests/test_accounts.py tests/test_vercel_staging.py`: **26 passed**. Wrong browser/state/nonce, OAuth cancellation, email collision, unverified email, expired token, wrong account, replay, cooldown, delivery failure, recovery gating and Google non-authoritative domains covered.
- Provider adapters: `pytest -q tests/test_auth_providers.py`: **6 passed**. Cryptographic signature, audience, issuer and expiry validated using a locally signed synthetic ID token and mocked certificate transport. Email request transport mocked. No external email or Google request was sent.
- Separate revision-0014 PostgreSQL database (both optional providers disabled): `pytest -q tests/test_accounts.py`: **1 passed**, validating pre-migration preview compatibility.
- Integrated full suite before the final focused edge-case additions: `pytest -q`: **213 passed**. Final changes retested with the 26 targeted PostgreSQL tests and 6 adapter tests.
- `ruff check app tests`, `mypy --strict app tests`, `npm run lint`, `npm run typecheck`, `npm run build`: successful. Production Next.js build includes static `/verify-email`.
- `playwright test tests/external-auth.spec.ts` with local Chromium, production web build and isolated PostgreSQL-backed API: **4 passed**. Browser mocks enabled-provider transport only; real API confirms unconfigured preview state. Protected workspace, settings, assistant, rooms, lab and learning routes all show the email gate rather than private content. Mobile verification card passed targeted WCAG2 A/AA scan and 360px overflow check.
- Real Google Cloud client and verified email sender/API key remain unconfigured. A real OAuth round trip and authorized test inbox receipt must be verified after setup.

## Last-night exam priorities and source-grounded answers

Local synthetic acceptance, 30 December 2026:
- Full PostgreSQL revision 0015 backend regression: 226 passed before the final local passage-window ranking refinement. No provider or real student data was used.
- Final targeted test run against the production-compatible revision 0014: 11 passed (`test_night_exam_flow.py`, `test_cram_priority.py`, `test_cram_answer.py`, and existing `test_cram.py`).
- Chromium production-built entry point: 2 passed (`exam-night-real.spec.ts` with two actual selectable-text PDF uploads and a reviewed notebook transcription; `night-exam.spec.ts` with mocked partial batch failure, faculty selection, print state, and dark-mode mobile checks).
- The real browser flow caught a retrieval quality edge case: an isolated example displaced its enclosing definition and method. The final ranker preserves the complete matching source window; the real browser test required the actual FIFO queue explanation and source citation.
- No real prediction accuracy or external model, model-weight fine-tuning, OCR or unseen numeric solution accuracy claimed.

## Multi-provider course-grounded tutoring (31 December 2026)

- Isolated PostgreSQL rev0015, seeded course catalog and 85 retrieval chunks:
  `pytest -q tests/test_chat.py tests/test_ensemble.py tests/test_live.py tests/test_vision.py`
  **20 passed**. Fixture calls exercise draft/review provider separation, disagreement
  fallback, unavailable first provider, advanced routing, no private notes in prompt,
  no provider calls when budget is exhausted, and existing single-provider regressions.
- Two HTTP mock-transport cases check Groq and DeepSeek request/response shape and
  token accounting. No real keys, student material or paid requests transmitted.
- `ruff check app`, `mypy --strict app`, web lint and production Next.js build
  passed. The dependency change promotes the already locked httpx version from
  dev to runtime; offline lock regeneration was unavailable without registry cache.
- Model agreement is not a factual guarantee; no live hallucination-rate or
  price/latency benchmark claimed. Enable only with approved credentials and
  budget; private uploaded documents remain local.

### Free DeepSeek routing

- Backend chat/provider/live/vision regression against isolated PostgreSQL
  revision 0015: 21 tests passed. OpenRouter transport fixture checks exact
  free model ID, zero-price and privacy preferences, quota failure, and
  denial of direct paid route when free routing selected.
- Ruff and strict mypy passed. No live OpenRouter API request was sent.

## Dedicated OCR and optional Eruku preview (31 December 2026)

- Real OCR.Space Engine 3 synthetic line via its official demo endpoint:
  exit code 1, exact expected transcription. Production uses a separately
  configured free key, never the demo credential. No private data was sent.
- Hosted Eruku Gradio 4.44.1 endpoint metadata confirmed; synthetic upload and
  queued request accepted but SSE returned an upstream error. No real generated
  image claimed; token-enabled trial remains a release gate.
- Dedicated OCR backend tests exercise isolated real PNG and scanned PDF
  rendering, mocked dual-provider calls, merged page representation, consent,
  size, authentication and quota. Eruku tests cover synthetic style request,
  fixed-host output validation, consent, limits and failure; upstream fixture
  image is not claimed as real generation.
- Both Chromium browser workflows (handwriting-tools and existing night-exam)
  passed against the frontend with mocked provider APIs, including review
  before save, PYQ attachment, quota handling, and printable selectable
  handwriting-style notes with self-hosted Caveat OFL fonts.
- Production web build, lint/typecheck, and full backend Ruff/strict mypy passed.
  No actual deployed student scans or provider spending claimed.

## Admin payment sandbox

- API: `pytest -q tests/test_payment_trial.py` exit 0 (7 passed), strictly simulated provider. Includes disabled flag/live ID, role and CSRF rejection, rejected caller-supplied amount, repeated checkout, proof of matching paid amount and provider response validation.
- `mypy --strict app/payment_trial.py tests/test_payment_trial.py` and Ruff on those files: exit 0.
- Local Chromium: `playwright test payment-trial.spec.ts` with a local-only executable/port configuration, exit 0 (1 passed). Exercised the real Settings UI with mocked HTTP responses for student/admin, disabled, ready, checkout link and independent status refresh.
- Frontend `npm run typecheck` and targeted ESLint: exit 0. No live keys, real payment, external test transaction, or production release used for these checks.
### Answer feedback slider

A compact adaptation of [ln-dev7's feedback slider](https://21st.dev/@ln-dev7/components/feedback-slider) is mounted on completed assistant answers. Left/right submit the existing negative/positive rating; the center clears it, rather than counting an uncast vote. History returns the persisted choice only on the answer. It does not train or change the model.

Local acceptance: `pytest -q tests/test_chat.py::test_stream` passed against seeded PostgreSQL, covering persistence, clear, invalid votes and cross-account denial. `playwright test feedback-slider.spec.ts` passed at 390px/dark and 1280px/light in Chromium against the real local API. It exercised keyboard selection, reload, offline-save rollback, retry and clear. TypeScript, frontend ESLint and Python Ruff passed. No migration, production change, external model call or paid service was required.

The follow-up visual revision restores the supplied reference's entire color-changing panel, animated eyes, rotating smile, large sliding verdict and draggable track. The landing-page preview uses the same component but never sends or stores a rating. The assistant's center stop explicitly clears ratings; accessible radio labels preserve keyboard navigation and stored state.
Revised panel checks: real PostgreSQL stream feedback test passed, signed-in Chromium at 390px/dark and 1280px/light both passed, and the public preview drag/click test passed with zero feedback writes. All three colored public preview states were captured and visually inspected. Frontend ESLint/typecheck passed before the final mobile font-size and test-selector refinements.

## Production regression hardening · 2 January 2027

Baseline production commit `f935a16c70cdd39de338583482e2770464f6eb71` was checked against synthetic test material: health/readiness, document upload and page extraction, general-AI readiness, OCR readiness, consent rejection, and actual one-page OCR succeeded. Two semantic checks failed on that baseline: a paraphrase of a variable edge-cost BFS question produced insufficient evidence, and general stack-versus-queue tutoring returned a validation fallback rather than the requested explanation. Disposable QA documents, subject and conversation were removed through their owner-scoped APIs; no private student data was used. Test account registration was synthetic; account deletion is not supported.

Candidate fixes:
- Raw selectable PDF page limits are enforced without silent truncation, and missing pages are reported distinctly. OCR output shortening is flagged for manual review.
- Faculty-marked questions remain useful for prioritization but cannot supply verified answer evidence. Edge/step cost and vary/differ paraphrases receive contextual normalization.
- General tutoring uses the requested locale and explicit empty-citations response contract. The exact provider rejection reason is not assumed.

Verification (isolated PostgreSQL and mocked AI providers, synthetic inputs):
- `ruff check app tests`: exit 0; `mypy --strict app tests`: exit 0, 94 source files.
- Migrated, seeded, and indexed 85 course chunks; `pytest -q`: 287 passed in 133.62 seconds, exit 0; verification module completed.
- `npm run lint`, `npm run typecheck`, `npm run build`: exit 0; production build generated 18 static pages.
- Production-built browser tests, using a local Chromium binary with isolated API/database: `playwright test exam-night-real.spec.ts night-exam.spec.ts general-assistant.spec.ts lowkey-handoff.spec.ts`: 8 passed in 44.4 seconds. Includes PDF/PYQ import, grounded answers and paraphrases, faculty priority, print/handwritten controls, generic consent and recovery, guest guide and embedded floating chat on mobile/desktop.
- PDF/OCR focused suites repeated (26/26 twice; final 27/27), general AI focused regression 19/19, exam targeted regression 18/18 and paraphrase test passed.

The full hosted Quality workflow and actual post-deployment provider smoke remain separate required checks; local results alone do not establish hosted success.
