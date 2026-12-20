# Deployment runbook

No hosted deployment has been provisioned. Current commands target a separately approved staging environment first.

## Topology

Deploy apps/web to a Vercel Next.js project with source files outside the root enabled for packages/contracts. Deploy the API and Caddy on an approved persistent Docker host. Use an external TLS PostgreSQL endpoint. The frontend and API should use HTTPS sibling domains under the same registrable domain. The API sets a host-only SameSite=Strict Secure cookie. Unrelated Vercel preview domains will not reliably retain a production session. Configure a same-site staging domain and a separate database. [Vercel monorepo configuration](https://vercel.com/docs/monorepos/monorepo-faq).

## Configure

- Set NEXT_PUBLIC_API_BASE_URL at build time to the HTTPS API URL ending in /api/v1. This variable is public.
- Store DATABASE_URL, exact CORS_ALLOWED_ORIGINS and any approved Gemini credentials in an ignored API environment file outside the deployment image. Use the full psycopg PostgreSQL DSN and verified database TLS settings. Select the correct pool endpoint and connection limit for the host.
- Set CORTEX_API_ENV to the private file's path and CORTEX_API_HOST to the real API hostname. Use the API host's DNS and permit ports 80 and 443 for Caddy. Keep the API port unpublished. If changing the private Docker subnet, change the trusted proxy IP in the API command accordingly. Production disables the interactive OpenAPI routes.
- Keep AI_ENABLED, LIVE_ENABLED and VISION_ENABLED off until credentials, model access and spend have been verified. Keep production student data out of the synthetic seed and demo.

## Build, recover and verify

```sh
docker compose -f infra/compose.production.yaml config --quiet
docker compose -f infra/compose.production.yaml build api
docker compose -f infra/compose.production.yaml run --rm api /app/.venv/bin/alembic upgrade head
docker compose -f infra/compose.production.yaml up -d
```

Take a provider snapshot or encrypted backup before migrating. Restore it into a separate database and check restore integrity before applying an irreversible schema change. Record the deployed Git SHA and image digest. Roll back by redeploying the prior known-good image only when the resulting schema remains compatible. Otherwise restore the validated backup under a maintenance window. Do not run blind downgrade operations against live student records.

Check /health for process liveness and /api/v1/ready for database readiness. Then verify HTTPS, allowed CORS preflight with credentials, login and cookie round trips, room isolation and streaming through Caddy. API logs expose request IDs, route templates and statuses. Use an external alert for readiness failures and check proxy forwarding during staging.

Local validation built the Docker API image and exercised production mode against a disposable PostgreSQL container. To repeat from the root, build it with `docker build -t cortex-api:phase8-local apps/api` and run `pwsh -File scripts/smoke-containers.ps1`. Compose parsed and Caddy validated separately. Hosted TLS and the end-to-end proxy chain still need staging checks.

The quality workflow is verification-only. Hosted Actions and managed rollout are pending authorization. [Locked uv workflow](https://docs.astral.sh/uv/guides/integration/docker/).
