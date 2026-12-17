# Build status
Stage 1 passed the local acceptance checks on Windows on 18 December 2026. The implementation is local only. [Evidence, commands, failures and versions](docs/EVIDENCE.md) and [setup](README.md) are available.

| Stage | Status | Evidence |
|---|---|---|
| 0 | Drafted | PRD/TRD/design/agent/skills/roadmap |
| 1 | Local foundation verified | 5 pytest cases and 8 browser cases passed, production build, lint, type checks and PostgreSQL verified |
| 2–8 | Not started | none |

Open decisions include faculty approval, initial course and material permissions, model availability, language review, budget, hosting, authentication provider, repository visibility and final design. No cloud resources were provisioned. No provider calls or accuracy measurements were made.

Docker Desktop was offline. Compose configuration validated and standalone PostgreSQL 19 handled migrations and real API checks. Container startup remains unverified. Keep all data synthetic. Stage 2 needs explicit go-ahead, a synthetic course outline, a decision on identity and ownership, and rules for recording completion. Cross-user isolation must be tested before personal data is introduced.
