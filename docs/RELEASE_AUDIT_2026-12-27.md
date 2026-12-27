# CORTEX redesign and production-readiness audit — 27 December 2026

**Decision:** suitable for a controlled staging rehearsal; not certified for unrestricted public production. No production deployment or external AI spend was authorized or performed.

## What changed

| Area | Finding and repair |
|---|---|
| Interface | Replaced the flat palette with a midnight-indigo landing page, responsive orbital illustration, consistent light workspace, dark navigation, live progress cards, keyboard-accessible search, and reduced-motion support. Existing routes and interactions remain. |
| Runtime | Replaced the synchronous canvas illustration with lightweight SVG; batched chat trace updates, eliminated overlapping/stale polling, reduced room polling when hidden, paused background system-status polling, and hardened streamed-event framing/termination. |
| Backend | Avoided transferring unused embedding vectors on lexical retrieval. Operational database/pool failures now return a sanitized retryable 503 rather than a generic 500. |
| PDF security | Upgraded pypdf from 6.21.4 to 7.4.2, bounded Linux child memory/CPU/wall time and concurrency, and validated parser output. The parser permits two concurrent workers per process; multi-replica quotas still need a coordinated design. |
| Resilience | A local faculty-demo browser test timed out waiting for unrelated assistant statistics. Local deterministic evaluation now remains usable independently, with optional statistics retry and a regression that simulates the failure. |
| Lab controls | A local 1440px browser run showed the sticky noninteractive status strip intercepting replay clicks. The strip no longer captures pointers and the viewport reserves scroll clearance; the actual desktop Lab flow passed on rerun. |
| Quality gates | Separated backend, web/browser and hardened-container checks so one early failure does not conceal all other feature results. Added a reproducible public-shell measurement and corrected CO5 documentation. |

## Observed verification

- Clean lockfile installs; migration and course seeding against isolated PostgreSQL 19; 85 indexed course chunks.
- Backend: **161/161 pytest tests** passed in 85.03 seconds; Ruff and strict mypy passed; 32 deterministic evaluation cases passed. The evaluation register separately records 40 provider-review cases, 10 security cases covered by integration tests, and eight cases with mixed local/live evidence.
- Frontend: ESLint, TypeScript and production Next build passed; 15 static pages generated. Actual browser screenshots at desktop and phone widths were checked; the authenticated workspace used only synthetic test data.
- Dependency scans: npm audit --omit=dev --audit-level=high and uv audit --locked returned no known findings at the time of this audit.
- GitHub Quality run [52054679574](https://github.com/anubhab-cloud/CORTEX/actions/runs/52054679574) passed **backend, web/browser and hardened-container** jobs at da81e764, including the Docker non-root/read-only smoke test and proxy validation.
- A subsequent local faculty/evaluation repair at 12f2326a passed its production build and both targeted browser tests (including the simulated optional-statistics failure), 2/2 in 28.3 seconds. The subsequent sticky-status repair at 4871db1d passed its production build and the complete 1440px Lab browser flow in 42.8 seconds. The independent local 36-case Chromium run on the pre-correction candidate passed 33, with three failures: the evaluation wait and Lab overlay (both reproduced and corrected in the focused reruns above), and a 1440px room-audio connection timeout in the restricted local browser/network. The call offer and answer reached the API successfully; a connected audio track was not established in that run. GitHub CI had already passed the full browser job, including its configured local audio fixture. Separate real-device/network/TURN verification remains open. The new exact-SHA CI run is required before release.

### Performance evidence and limits

On the local production server, five unauthenticated loopback samples per route:

| Route | Unique referenced decoded JS | Median HTTP body time |
|---|---:|---:|
| / | 740,990 bytes | 25.79 ms |
| /workspace | 749,742 bytes | 15.43 ms |
| /assistant | 729,434 bytes | 14.38 ms |
| /demo | 729,434 bytes | 11.45 ms |

Workspace remains below the 1.25 MB decoded-script guard. These are public-shell HTTP measurements, not authenticated hydration time, mobile FPS, internet latency, Web Vitals, or Gemini response performance. Do not claim a percentage speedup from incomparable environments.

## Before a public release

1. Confirm an actual HTTPS same-site staging origin, secure cookies/CORS, monitoring, backup/restore and rollback.
2. Enforce account enrollment/recovery and shared quotas/rate limits for multiple replicas.
3. Exercise consented Gemini text, semantic retrieval, multimodal and live voice with an approved budget. Validate languages, citation quality and time-to-first response; keep provider-disabled fallback available.
4. Test cross-network WebRTC with expiring TURN credentials, real microphones/cameras and devices. Room translated captions/video are not implemented.
5. Define and test complete document erasure across derived personal practice snapshots and separate conversation retention.
6. Require the latest exact-SHA CI and staging smoke evidence. See [release checklist](release-readiness-checklist.md), [feature audit](FEATURE_AUDIT.md), and [performance report](PERFORMANCE_REPORT.md).

Commits: 3657731 (PDF security), 71de1ff (retrieval), 3f5bf4f (database resilience), fc249ff (UI), 9fc4c55 (streaming/polling), da81e76 (quality gates), 12f2326 (evaluation fallback), 4871db1 (Lab replay controls).
