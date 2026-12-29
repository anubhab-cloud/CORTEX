# Deployment runbook

No hosted deployment has been verified. Current commands target a separately approved, access-restricted staging environment first. A passing local build does not establish production readiness. Use the exact release commit, not a moving branch.

## Topology

For the protected, isolated Vercel Services staging alternative, see [Vercel Services staging](VERCEL_STAGING.md). It does not replace the persistent API host requirement for enabled background workers or qualify a public production release.

Deploy apps/web to a Vercel Next.js project with source files outside the root enabled for packages/contracts. Deploy the API and Caddy on an approved persistent Docker host. Use an external TLS PostgreSQL endpoint. The frontend and API should use HTTPS sibling domains under the same registrable domain. The API sets a host-only SameSite=Strict Secure cookie. Unrelated Vercel preview domains will not reliably retain a production session. Configure a same-site staging domain and a separate database. [Vercel monorepo configuration](https://vercel.com/docs/monorepos/monorepo-faq).

## Release gate before staging

- Require all independent **Quality** jobs (backend, web/browser, and containers) to pass on the candidate Git SHA. Dependency audit failures are release blockers even when functional tests pass.
- Use synthetic accounts and approved test materials only. Keep staging inaccessible to general public registration. Production still requires an account enrollment policy, durable backup/restore and retention controls, shared limits if scaling beyond one worker, and a review of real provider data handling.
- External Gemini generation, embeddings, microphone/vision and cross-network calls need their own acceptance checks with explicit credentials, consent and budget. The offline/test suite intentionally keeps providers disabled.

## Configure

- Set `NEXT_PUBLIC_API_BASE_URL` at build time to the public HTTPS API URL ending in `/api/v1` without a trailing slash. This variable is public, never include credentials. In Vercel ensure system environment variables are enabled; hosted preview and production builds reject missing or invalid API configuration instead of baking in a localhost fallback. This is a configuration check, not a proof that the external API is reachable. Local builds keep their loopback default. Use the `apps/web` Next.js root, enable source files outside the root, and set the environment separately for each approved deployment. See [Vercel environment variables](https://vercel.com/docs/environment-variables) and [Next.js build-time variables](https://nextjs.org/docs/app/guides/environment-variables).
- Store DATABASE_URL, exact CORS_ALLOWED_ORIGINS and any approved Gemini credentials in an ignored API environment file outside the deployment image. Use the full psycopg PostgreSQL DSN and verified database TLS settings. Select the correct pool endpoint and connection limit for the host.
- Set CORTEX_API_ENV to the private file's path and CORTEX_API_HOST to the real API hostname. Use the API host's DNS and permit ports 80 and 443 for Caddy. Keep the API port unpublished. If changing the private Docker subnet, change the trusted proxy IP in the API command accordingly. Production disables the interactive OpenAPI routes.
- Keep AI_ENABLED, AI_EMBEDDINGS, LIVE_ENABLED and VISION_ENABLED off until credentials, model access and spend have been verified. Keep production student data out of the synthetic seed and demo. Only the disposable staging database may use synthetic seed/index scripts.
- Keep chat webhooks disabled until the HTTPS receiver, secret, egress policy and lifecycle-event data disclosure have been approved. Migration 0014 is required before enabling; see [chat webhook setup](CHAT_WEBHOOKS.md).
- NEXT_PUBLIC_ICE_SERVERS is compiled into public JavaScript. Public STUN URLs may be configured there; never embed a long-lived TURN password, secret or signing key. Cross-network production audio requires a separately qualified relay and short-lived credentials, plus an actual device-to-device test. Until then, label direct audio as limited.

## Build, recover and verify

```sh
docker compose -f infra/compose.production.yaml config --quiet
docker compose -f infra/compose.production.yaml build api
docker compose -f infra/compose.production.yaml run --rm api /app/.venv/bin/alembic upgrade head
docker compose -f infra/compose.production.yaml up -d
```

Take a provider snapshot or encrypted backup before migrating. Restore it into a separate database and check restore integrity before applying an irreversible schema change. Record the deployed Git SHA and image digest. Roll back by redeploying the prior known-good image only when the resulting schema remains compatible. Otherwise restore the validated backup under a maintenance window. Do not run blind downgrade operations against live student records.

Check `/health` for process liveness and `/api/v1/ready` for database readiness. Then verify valid HTTPS on the actual sibling domains, allowed CORS preflight with credentials, disallowed-origin rejection, sign-in and cookie round trips, sign-out and recovery, room isolation and streamed terminal events through Caddy. Check that `/openapi.json` and `/docs` are closed in production. Never use real student records for smoke tests. API logs expose request IDs, route templates and statuses; keep conversations and credentials out of logs. Use an external alert for readiness failures and check proxy forwarding during staging.

Run `node scripts/measure-web.mjs` from the repository root against a locally started production Next build (or set `CORTEX_WEB_ORIGIN` to an approved staging origin). It reports five HTTP samples per public route, unique decoded script bytes, and a configurable `/workspace` regression budget. This is an unauthenticated shell measurement, not hydration, Web Vitals, or live provider latency. Record protected navigation and real provider performance separately.

Local validation built the Docker API image and exercised production mode against a disposable PostgreSQL container. To repeat from the root, build it with `docker build -t cortex-api:phase8-local apps/api` and run `pwsh -File scripts/smoke-containers.ps1`. Compose parsed and Caddy validated separately. Hosted TLS and the end-to-end proxy chain still need staging checks.

The quality workflow is verification-only; it does not publish images, provision hosting, or deploy. CI now verifies backend, web/browser integration, and a disposable production-mode container as independent gates. Hosted verification and rollout remain separate decisions. [Locked uv workflow](https://docs.astral.sh/uv/guides/integration/docker/).
