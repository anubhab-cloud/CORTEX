# Protected CORTEX staging on Vercel Services

The root `vercel.json` uses Vercel Services (beta; Hobby-compatible): Next.js
under `apps/web`, and FastAPI under `apps/api`. The ordered rewrites preserve
`/api/...` and `/health` for the real FastAPI service. The frontend uses the same
origin and the existing authenticated, HTTPS-only session cookies. Do not
select a standalone Next.js Root Directory for this layout.

This is a **restricted synthetic staging candidate**, not an authorization
to open registration to the public. Before deploying, configure Vercel
Authentication → **All Deployments** so visitors without project access
cannot reach either service. Standard Protection alone leaves production
domains public. Verify the unauthenticated restriction using a separate
browser session. Never disable it merely to make a demo URL public.

## Isolated PostgreSQL initialization, one time

Provision a new free-tier CORTEX-only Neon/PostgreSQL database (e.g. the
`cortex-staging-postgres` resource); do not use another project's database.
The SQL Editor can initialize it without handling any connection string:

1. Confirm the Neon project/resource identity, selected branch, and exact
   current database name using `SELECT current_database();`. Check no
   non-system tables exist.
2. Open [VERCEL_STAGING_BOOTSTRAP.sql](VERCEL_STAGING_BOOTSTRAP.sql). Replace
   the literal placeholder `__EXPECTED_DATABASE__` with the exact verified
   database name (for simple identifier names only; do not interpolate
   arbitrary or quoted strings). Execute the **entire SQL file as one batch**
   against only that isolated blank database. Do not split its transaction.
   It refuses the wrong name or any existing non-system tables, locks
   concurrent initializers, migrates revisions 0001–0014, inserts only the
   application's authored synthetic 17 topics/85 evidence chunks, and
   asserts there are zero accounts before commit. No credentials, personal
   data, or generated model outputs are present.
3. Verify the result with:

```sql
SELECT version_num FROM alembic_version;
SELECT count(*) FROM topics;
SELECT count(*) FROM knowledge_chunks;
SELECT count(*) FROM users;
```

Expected: `0014`, `17`, `85`, `0`. Do not rerun the bootstrap; it refuses a
non-empty DB. If a query editor cannot execute the full transaction as a
single batch, use the secure direct-connection alternative below.

Alternative for a separately named **cortex_staging** (or
`cortex_staging_...`) database, from a trusted terminal only:

```sh
uv sync --directory apps/api --locked
APP_ENV=production CORS_ALLOWED_ORIGINS=https://your-project.vercel.app DB_CONNECT_TIMEOUT=10 \
  uv run --directory apps/api --locked python -m app.initialize_staging \
  --host YOUR_DIRECT_DB_HOST --database cortex_staging --initialize-empty
```

The command prompts for the direct (non-pooled) DSN without echoing it when
DATABASE_URL is absent, and uses one transaction. No migration credentials
belong in source control, browser code, or a public request. It is not a
build hook or web route and refuses non-empty databases. Subsequent
schema upgrades use approved migration/backups, never this initial bootstrap.

## Vercel project environment

Select the full repository as Root Directory and enable System Environment
Variables. Scope staging to the protected project/environment only; never
reuse its database as a public release database. Create separate isolated
Preview/Development resources before allowing those deployments to use data.

| Variable | Value |
|---|---|
| APP_ENV | production |
| CORTEX_VERCEL_SERVICES | 1 |
| NEXT_PUBLIC_API_BASE_URL | /api/v1 |
| CORS_ALLOWED_ORIGINS | Exact stable HTTPS project domain, no trailing slash |
| DATABASE_URL | Secret pooled Neon integration DSN, with sslmode=require (or stricter) |
| DB_CONNECT_TIMEOUT | 10 |
| DB_POOL_SIZE | 2 |
| DB_MAX_OVERFLOW | 0 |
| DB_POOL_TIMEOUT | 10 |
| AI_ENABLED | false |
| AI_EMBEDDINGS | false |
| LIVE_ENABLED | false |
| VISION_ENABLED | false |
| CHAT_WEBHOOK_ENABLED | false |

The integration's ordinary `postgresql://` URI is normalized to psycopg only
on hosted Vercel; TLS remains mandatory. A direct URL is solely for secured
operator migrations, never a browser or public env var. Use the appropriate
DNS region near the database (iad1 for the Washington, DC resource).
The runtime connection uses a transaction-scoped two-second statement
timeout and a bounded connection pool. Keep the exact browser origin
allowlist; generated preview aliases require their own explicit staging
configuration. Production startup rejects unsafe settings or unverified
providers/workers on Vercel.

## Hosted smoke tests

Verify the exact quality-green SHA and protected deployment URL. Use a
synthetic account only. Check HTTPS, `/health`, `/api/v1/ready`, and
`/api/v1/system/status`. Register a synthetic account, sign in, verify the
same-origin cookie, run a local course chat request through the real
streaming endpoint, reload and inspect the saved turn. Test authorized
room polling/invitation and a small synthetic PDF. Test an unauthorized
origin and another account. Verify `/docs` and `/openapi.json` are not exposed.
Report failures; do not claim production readiness.

Hobby Functions are request-driven and have a 300-second duration limit.
FastAPI SSE can stream within that bound; sudden termination can prevent
cleanup, so the existing client reconciliation, DB run state and stale-run
cleanup remain relevant. Function body cap is 4.5 MB; CORTEX caps PDFs at
2 MB. Cross-network WebRTC needs qualified TURN, and the current local demo
does not qualify that. Gemini text, live voice, and vision require separate
approved tests and budgets. The current transactional webhook outbox needs
a qualified durable worker; Vercel Functions are **not** a guaranteed
continuous worker, so enabling it is rejected here. Vercel Daemons or
queues could implement that separately but are not provisioned or enabled.

References: [Vercel Services routing](https://vercel.com/docs/services/routing),
[FastAPI](https://vercel.com/docs/frameworks/backend/fastapi),
[Function limits](https://vercel.com/docs/functions/limitations),
[Deployment Protection](https://vercel.com/docs/deployment-protection),
[Neon connection pooling](https://neon.com/docs/connect/connection-pooling).

### Hosted initialization result · 29 December 2026

The isolated Neon resource was verified empty (`neondb`, zero public tables).
Its Vercel SQL editor rejected a multi-command prepared statement. The exact
bootstrap was therefore tested on isolated PostgreSQL 16.16 as a single
atomic anonymous block: strip only the outer `BEGIN;` and `COMMIT;`, surround
the whole guarded body with `DO $cortex_bootstrap$ BEGIN EXECUTE $cortex_sql$`
and `$cortex_sql$; END $cortex_bootstrap$;`, using delimiters confirmed absent
from the original body. This keeps initialization atomic and retains the
database-name, empty-database and final-count guards. The original and
transformed content were verified before execution. The repeated local
initialization correctly refused a nonempty database.

The hosted query returned **0014 / 17 topics / 85 chunks / zero users**.
Read-only mode was restored. Do not run initialization again. The
Vercel project deployment and runtime remain unverified; no AWS resources
or paid services were provisioned.
