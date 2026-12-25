# Stage-based development roadmap
Stages 1–8 have local implementations; complete external provider, container and release gates sequentially and keep P2 behind explicit approval.

| Stage | Scope | Exit gate |
|---|---|---|
| 0 | Product/technical/design docs | owner review; scope, provider and budget decisions logged |
| 1 | Monorepo, web shell, API, dev DB | lint/typecheck, health, responsive navigation, local startup |
| 2 | Course workspace and persistence | synthetic course, progress, auth isolation and API tests |
| 3 | Grounded multilingual text assistant | retrieval citations, typed components, fallback and prompt injection tests |
| 4 | AI lab | real BFS/DFS/A*, Horn inference, proof and event playback |
| 5 | Classical planning and exams | constraints, preview/confirm, quiz rubric and progress |
| 6 | Live voice and documents | verified provider, consent, bilingual demo, fallback, page citations |
| 7 | Optional advanced communication | camera/whiteboard and invite-only translated rooms if approved |
| 8 | Quality, deployment and report | benchmark results, security gates, reproducible demo and deployment evidence |

## Proposed layout
```
apps/web/               # Next.js, routes and typed UI components
apps/api/app/           # FastAPI, routes, auth, services, providers
apps/api/app/engines/   # search, inference, classical planning
apps/api/tests/         # deterministic, integration, provider stubs
packages/contracts/     # versioned API/event/component schemas
infra/                  # local compose, deployment configuration
fixtures/               # synthetic course and graph cases
scripts/                # developer scripts
.agents/skills/         # repository-local agent playbooks
docs/                   # architecture, evaluation, report and evidence
```
Create directories when implementation starts; do not add meaningless placeholders. Use a local development environment first. Pin dependencies after compatibility checks. Cost ceilings and hosting selected with owner; cloud deployment is not a prerequisite for local grading demo.

## Stage instructions
See docs/STAGE_PROMPTS.md. After each stage, update BUILD_STATUS.md and docs/EVIDENCE.md, run tests and commit coherent work. No activity-only commits.

## Stage 4 checkpoint

Local laboratory engines, UI and authenticated replay are implemented. Live provider explanations remain pending. Review the [course outcomes](docs/COURSE_OUTCOME_MAPPING.md) and [evidence](docs/EVIDENCE.md#stage-4) before authorizing Stage 5.
