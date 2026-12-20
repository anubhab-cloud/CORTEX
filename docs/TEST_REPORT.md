# Phase 8 test report

The baseline at cfbf985 passed 146 backend cases. The final local suite passed 149 backend cases in 58.52 seconds and 32 Chromium cases in 3.2 minutes. Ruff, mypy, ESLint, TypeScript and the production Next.js build passed. Migration 0010 is applied locally. The tests use synthetic accounts and a local PostgreSQL instance.

Coverage includes sign-in and recovery, onboarding, lessons and progress, assistant streaming and source references, graph and inference replay, planning confirmation, quiz and formative viva, private PDFs, provider-off fallback, room invitations and revocation, board editing and synthetic WebRTC audio. Phase 8 adds readiness and startup validation, the 90-entry result contract and a browser path from the faculty page through A*, planning, viva and the evaluation screen. Faculty layout tests passed at 360, 768 and 1440 pixels.

```sh
uv run --directory apps/api --locked ruff check app tests
uv run --directory apps/api --locked mypy --strict app tests
uv run --directory apps/api --locked pytest -q --tb=short
uv run --directory apps/api --locked python -m app.verification
npm run lint
npm run typecheck
npm run build
npm test
```

Run Ruff and mypy from apps/api with paths app tests if using the project virtual environment directly. Run Chromium with local API and production web servers available.

The API image built locally. A disposable PostgreSQL Docker smoke test applied migrations and verified an unprivileged production process, DB readiness and allowed-origin CORS. Caddy validated the proxy configuration in an isolated container. GitHub Actions execution, hosted TLS, cross-network media and provider-backed answer and voice evaluation were not executed. [Evidence](EVIDENCE.md#phase-8).
