# CORTEX engineering validation and measured performance

**Evidence snapshot: 2 January 2027.** Results apply to the named revisions and test environments, not an ongoing SLA or proof that every input, device or provider is supported.

## Correctness and release evidence

| Revision / environment | Observed result |
|---|---|
| [1ecfeac](https://github.com/anubhab-cloud/CORTEX/commit/1ecfeacbc3213cec10467af5fca5280d6586cd09) — full CI baseline | 307 backend and 125 Chromium browser tests passed; all three Quality jobs (backend, web, containers) green ([run 53221815484](https://github.com/anubhab-cloud/CORTEX/actions/runs/53221815484)). |
| [4395f97](https://github.com/anubhab-cloud/CORTEX/commit/4395f9701c9a437a1c238bb15b23509854a777f4) — follow-up | 309/309 local backend tests passed (117.33 s); focused authenticated tests 10/10 (9.00 s); Ruff, strict mypy across 94 source files, isolated migrations/seed/index and verification passed. |
| 4395f97 — hosted and GitHub | Vercel deployed successfully; backend and containers green; web cancelled when superseded ([run 53223247242](https://github.com/anubhab-cloud/CORTEX/actions/runs/53223247242)). |
| [cb4fc63](https://github.com/anubhab-cloud/CORTEX/commit/cb4fc63543c6aad496c908099fd8dd22cc6460d0) — CSS-only follow-up | Vercel deployment succeeded, health HTTP 200 and four live responsive checks passed. Backend and container CI green; web pending at snapshot ([run 53223941964](https://github.com/anubhab-cloud/CORTEX/actions/runs/53223941964)). |
| Authorized academic-document test | 94 PDF pages imported, 5/5 tested grounded answers and all seven selected scanned pages produced OCR review drafts. |
| Handwritten notes | Actual Eruku preview of a short English line (max 80 characters); separate ten-page local font-rendered printable notes test. These are different features, not ten Eruku-generated pages. |
| Dependency check | Full npm install/audit reported two moderate advisories including development dependencies; `npm audit --omit=dev` reported zero. This is a point-in-time package check, not security certification. |

**Grounding correction:** a bullet-form or nested-number worksheet question could rank as factual evidence. The classifier now excludes question prompts without rewriting citations. The authenticated regression verifies insufficient evidence for prompt-only material, correct citations from genuine theory and denial to a different account.

The document and image-preview checks are finite workflow tests, not representative accuracy measurements. OCR drafts can be incomplete or uncertain. No raw study materials, source excerpts, account identifiers, credentials or private traces are reproduced here.

## Twelve-category engineering test matrix

| Category | Evidence and outcome |
|---|---|
| Functional | Pass within tested scope: PDF, OCR drafts, exam ranking and grounding, assistants and printable notes. |
| Unit | 309 backend tests in follow-up local suite. |
| Integration | PostgreSQL migrations/seed, authenticated API and account isolation; container gate passed. |
| End-to-end | 125 browser baseline CI tests; 14 targeted local scenarios and seven focused auth scenarios. |
| Regression | Worksheet classifier and deterministic two-line guest heading verified. |
| Compatibility | Chromium mobile and desktop sizes, A4 print; Firefox/Safari/physical devices not independently tested. |
| Accessibility | Five initial and seven follow-up local axe scans on scoped auth views; no reported violations, not full WCAG certification. |
| Security/privacy | Production dependencies and ownership paths checked; no comprehensive penetration test. |
| Resilience/recovery | Provider fallback, insufficient-evidence handling and local spike recovery demonstrated in tested workflows. |
| Smoke/deployment | Public route and health checks; Vercel success on `cb4fc63`. |
| Performance | Sequential public HTTP and browser measurements; external PageSpeed API 429, no score claimed. |
| Load/stress/capacity | Isolated bounded ramp, spike, recovery and 30-second mixed smoke; exact production maximum and long-duration soak not tested. |

## Public HTTP smoke — sequential live

Bounded unauthenticated GET requests to the deployed service measured end-to-end client HTTP latency, including network/hosting overhead. This does not measure authenticated retrieval, browser rendering, model completion or concurrent load.

| Endpoint | Success / attempts | P50 ms | P90 ms | P95 ms | P97 ms | P99 ms |
|---|---:|---:|---:|---:|---:|---:|
| `/api/v1/health` | 30/30 | 1,616.51 | 2,423.77 | 2,935.79 | 3,279.42 | 3,779.23 |
| `/` | 10/10 | 1,597.85 | 2,162.79 | 2,322.17 | 2,385.93 | 2,449.68 |
| `/demo` | 10/10 | 1,584.94 | 2,614.07 | 2,727.47 | 2,772.83 | 2,818.19 |
| **Total** | **50/50** | — | — | — | — | — |

Small samples, especially P99, indicate this measurement window only. No concurrent or sustained public-service stress was performed.

## Isolated synthetic capacity benchmark

### Methodology

- Backend source: `1ecfeac` plus the worksheet-classifier candidate patch subsequently included in 4395f97. Single Uvicorn worker, FastAPI, isolated PostgreSQL 19, loopback HTTP, external providers disabled.
- Client: Python 3.12.16, asyncio and httpx 0.29.0, connection reuse. Shared cloud host, nine available logical CPUs and about 9.7 GiB total RAM; available resources varied.
- Synthetic fixture: 24 disposable accounts, 94 pages (about 73,620 characters) per document, five grounded question/mode pairs involving BFS, UCS, A*, intelligent agents and backward chaining.
- Closed-loop stages use fixed client concurrency C, excluding warm-up. Caps: 650 health/120 exam requests or five/eight seconds of scheduling; in-flight requests may finish. C is client loops, not unique human users.
- Exploratory stops: >5% errors, P95 >2 seconds, or saturation from C8 (>20% throughput decrease and >50% P95 increase). These are investigation thresholds, not hard failures or a contractual latency target.
- Lightweight health requests do not represent CPU/database work of grounded answers. A load generator on a shared host is a potential measurement bottleneck.

### Health ramp

| C | HTTP success / attempts | Req/s | P50 ms | P90 ms | P95 ms | P97 ms | P99 ms |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 650/650 | 328.76 | 2.401 | 3.886 | 4.740 | 7.031 | 8.587 |
| 8 | 650/650 | 486.69 | 9.146 | 27.017 | 44.127 | 84.262 | 146.432 |
| 24 | 650/650 | 306.35 | 53.221 | 161.721 | 212.410 | 246.547 | 343.087 |

Throughput peaked at C8 in the tested stages and declined at C24 while tail latency increased. Saturation triggered a stop even though every HTTP response succeeded. This is not a production maximum-user estimate.

### Authenticated grounded-answer ramp

Requests exercised the private-subject exam-answer endpoint against a real local database with synthetic materials, verifying response shape, status and evidence. No external model, OCR or Eruku requests were used.

| C | HTTP success / attempts | Req/s | P50 ms | P90 ms | P95 ms | P97 ms | P99 ms |
|---:|---:|---:|---:|---:|---:|---:|---:|
| 1 | 120/120 | 15.57 | 57.627 | 71.770 | 87.958 | 117.695 | 244.439 |
| 4 | 120/120 | 15.68 | 241.280 | 322.323 | 352.668 | 370.019 | 395.995 |
| 8 | 120/120 | 15.28 | 493.403 | 655.002 | 726.645 | 735.942 | 755.031 |
| 16 | 120/120 | 13.62 | 1,114.595 | 1,392.460 | 1,535.338 | 1,555.712 | 1,613.475 |
| 24 | 120/120 | 13.91 | 1,610.641 | 1,979.071 | 2,119.543 | 2,250.635 | 2,277.491 |

The rate was roughly 14–16 requests/s (13.62–15.68). P95 crossed the exploratory two-second threshold at C24 despite zero HTTP failures. The heavier workload became slower with concurrency; this is neither a hard failure nor a production capacity measurement. A conservative planning target should be below observed degradation and verified on dedicated staging.

### Spike, recovery and short paced workload

| Measure | Observation |
|---|---|
| C1 baseline | 30/30 successful; P95 167.444 ms |
| C16 spike | 60/60 successful; P95 1,479.283 ms |
| C1 recovery | 30/30 successful; P95 151.591 ms |
| 30-second paced mixed smoke | 80% health / 20% exam; target 10 arrivals/s; concurrency cap 4; **296/296 attempted HTTP successful** among 300 scheduled arrivals |
| Dropped arrivals | Four client-side arrivals dropped before sending because concurrency cap reached (1.33% of scheduled arrivals); not server HTTP errors |
| Tail/readiness | Mixed attempted HTTP P95 290.318 ms; exam subset P95 482.6 ms; readiness HTTP 200 afterward |

Across local ramps, spike/recovery and paced workload, **2,966/2,966 attempted HTTP requests succeeded**. Four further arrivals were never sent, not counted as successful requests. This short recovery and 30-second smoke do not establish a long-running soak, disaster recovery or round-the-clock availability.

## UI and browser evidence

The local 390px guest-auth layout initially showed CLS about 0.185. Candidate 4395f97 reduced local 390px CLS to about 0.002, with seven focused auth tests passing. However, repeated live CLS samples differed (approximately 0.00013 and 0.17097).

A subsequent geometry-preserving CSS retry [cb4fc63](https://github.com/anubhab-cloud/CORTEX/commit/cb4fc63543c6aad496c908099fd8dd22cc6460d0) passed seven additional local verification runs under font-delay/no-local-font conditions: 390px CLS 0.000859–0.002379, 320px 0.043116, desktop 0.000406, axe findings zero in the tested views. After cb4fc63 deployed, four live responsive checks passed: 390px cold CLS 0.001002 and repeat 0.000868; 320px 0.043529; 1440px 0.000414. All returned HTTP 200 with expected viewport widths. These lab and finite live readings are not field Core Web Vitals, proof of every device/network, or exhaustive accessibility coverage.

The public PageSpeed Insights API returned HTTP 429 (quota). No independently measured PageSpeed score is claimed. Browser integration checks cannot establish production uptime, all-device performance or external provider latency. Keep measuring authenticated hydration, interaction latency, layout stability and print output separately.

## Data and safety boundaries

- Local CI and capacity measurements use synthetic accounts and an isolated database. No public load, real student materials, paid resources or live provider quotas are included in capacity results.
- The authorized finite production document check used selected academic PDFs; only explicitly consented scan pages were sent to configured OCR providers. OCR outputs are drafts, not automatically saved or guaranteed exact transcriptions. General AI is separately labelled and private-source answers use local retrieval.
- Credentials, database connection strings, private source excerpts and account information stay out of public evidence. Keep secrets on the backend, never seed production with synthetic accounts, and do not enable a paid fallback without approval.
- A dependency check covers known advisories for a particular lockfile/time, not every configuration, bundled native library, or future risk. Continued security review and monitoring are necessary.

## Reproduce the safe local gates

Follow the [README local setup](../README.md#run-locally) using dedicated synthetic PostgreSQL credentials and disabled optional providers (AI/embeddings, live voice, vision, preview and OCR). Never run the seed or load generator against production.

```sh
uv sync --directory apps/api --locked
npm ci
uv run --directory apps/api --locked alembic upgrade head
uv run --directory apps/api --locked python -m app.seed
uv run --directory apps/api --locked python -m app.ai.retrieval
uv run --directory apps/api --locked ruff check app tests
uv run --directory apps/api --locked mypy --strict app tests
uv run --directory apps/api --locked pytest -q
uv run --directory apps/api --locked python -m app.verification
npm run lint
npm run typecheck
npm run build
```

Start the local API and production web build using the README commands; then run Chromium integration and the public-shell measurement against loopback:

```sh
npx playwright install chromium --only-shell
npm test
node scripts/measure-web.mjs
npm audit --omit=dev
```

The [Quality workflow](../.github/workflows/quality.yml) performs backend, web and container verification; it does not deploy. The [historical performance report](PERFORMANCE_REPORT.md) explains the separate JavaScript-size guard. Capacity methodology above is intentionally not a command to stress the live site. Future load testing requires authorized staging, synthetic data and conservative stopping criteria.

## Remaining work

1. Repeat capacity and longer soak on dedicated staging with a separately located load generator, realistic traffic mix, representative DB sizes, CPU/memory and database-pool telemetry. Do not extrapolate health RPS to generated answers.
2. Verify mobile layout stability in repeated live runs and representative physical devices/networks; obtain real Web Vitals and an authorized PageSpeed quota if available.
3. Track external AI/OCR/Eruku availability and queues independently; keep visible insufficient-evidence, uncertainty and rate-limit responses. No unlimited provider access is promised.
4. Qualify actual cross-network audio, account recovery and security before broad production guarantees.

This evidence supports the current student demonstration under the tested conditions. It does not establish bug-free operation, universal answer correctness, constant provider availability or an exhaustive security audit.
