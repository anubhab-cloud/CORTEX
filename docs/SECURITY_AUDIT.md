# Security audit

| Control | Evidence and release limit |
|---|---|
| Session and role checks | Auth tests cover expiry and cross-account rejection. Secure cookies, explicit HTTPS origins and host isolation still need a staging smoke test. |
| Board, invitation and audio access | Room tests cover expiring single-use invites, revision conflicts, member removal and audio signal deletion. |
| AI input and output | Tool registry uses typed, bounded requests and authorized evidence. Visual provider receives a reviewed frame without tool bindings. No claim of complete injection resistance. |
| Upload and retention | PDF size ceiling, subprocess timeout, isolated page search and cascade deletion are exercised. Per-worker OS memory hard limits remain untested. |
| Privacy and logs | Redacted route logs, no audio retention by the app, explicit capture controls and owner-only content. Image frames sent intentionally to Gemini follow the configured project terms. |
| Production controls | HTTPS origin validation, DB-aware readiness, no-store and browser hardening headers, OpenAPI UI disabled. Managed account screening, multireplica rate limiting, restore testing and monitoring remain release tasks. |

Review [evidence](EVIDENCE.md#phase-8) for advisory checks. No independent penetration test or production security signoff was performed.
