# Release readiness checklist

Use this checklist before deploying CORTEX.

- [ ] Verify authentication and authorization for protected endpoints.
- [ ] Keep API keys server-side and out of version control.
- [ ] Validate chat inputs and enforce request size limits.
- [ ] Test streaming responses, disconnects, and retry behavior.
- [ ] Verify multilingual input and output rendering.
- [ ] Configure rate limits and provider timeouts.
- [ ] Check mobile accessibility and keyboard navigation.
- [ ] Verify production environment variables and health checks.
- [ ] Review logs for accidental exposure of conversation data.
- [ ] Document rollback steps and run a post-deployment smoke test.

These are verification tasks, not claims of completed implementation.

## Candidate release gates (verification required)

- [ ] Exact candidate SHA passes independent backend, web/browser and hardened container jobs; dependency scans have no unresolved release-blocking findings.
- [ ] Same-site staging HTTPS, strict secure cookie, accurate CORS allowlist, invalid-origin and cross-account isolation verified end to end.
- [ ] Actual enrollment policy, account recovery and retention controls accepted before public records are created.
- [ ] Staging snapshot restored successfully; record migration revision, rollback image and backup verification. Set alerts for readiness and proxy errors.
- [ ] Approved external provider credentials, model access, quotas, content retention and consent exercised; use disabled-provider fallback otherwise.
- [ ] Cross-network audio verified with time-limited relay credentials; no permanent TURN credentials or provider keys embedded in frontend JavaScript.
- [ ] Production shell measurement, mobile/keyboard/accessibility and protected-route timings recorded, with known limits and no fabricated latency claims.

- [ ] Define and verify document erasure across derived practice snapshots and separately retained conversation history; the current document deletion must not be represented as complete erasure.
- [ ] Verify shared quotas/rate limits and bounded PDF parsing under representative concurrent load before operating multiple replicas.
