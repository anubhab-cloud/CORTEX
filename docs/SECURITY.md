# Security, privacy and responsible AI
Threat model: leaked API keys, cross-user data access, injected source instructions, malicious uploads, unauthorized tool writes, abusive group rooms, unwanted recording, misleading output and excessive provider costs.

Controls:
- Auth on every personal endpoint; owner/course scope derived server-side, never trust model or browser ids. Test user A cannot read/write user B data. Server-side secrets; .env excluded; rotate exposed keys. Least privilege, HTTPS and explicit CORS allowlist.
- Validate MIME and PDF signature, size/page caps (initial 10MB/100 pages), safe parsing timeouts, sanitized filenames and isolated storage. Reject executable payloads. Treat retrieved text as untrusted; tool registry allowlist and typed validation.
- Preview and bind confirmation to authenticated actor, action and version; idempotency keys prevent duplicate saves. Rate limits, quotas, capped context, cancellation and timeouts.
- Explicit microphone/camera/screen and room consent; visible capture state, immediate stop; no raw media retention by default. Captions are machine generated and may be wrong. User-controlled transcript save and deletion. No real student records for demo. No upload of private or copyrighted notes without permission.
- Minimize personal data. Proposed retention: sessions 30 days unless user deletes earlier; diagnostic redacted events 7 days; course progress until user deletes. Confirm provider retention and deletion constraints before public use; disclose those limitations. No analytics identifiers beyond necessary metrics.
- Mark formative assessments as practice, not official grades. Cite source and uncertainty; no guarantee of correctness or fairness across languages. Offer correction/report workflow and manual review. Do not invent academic policy or official exam dates.
- Private repository recommended initially; review license and permission before public release.

Release checks: secret scan, dependency review, cross-tenant tests, injection tests, file rejection, mic stop, delete flow, provider policy review, rate limit, error redaction and backup/rollback. Report exceptions explicitly. This is a proposed control plan, not a completed security audit or legal compliance claim.

## Local Stage 2 controls and limits

No Supabase project or SMTP configuration was present. This local implementation stores a per-password random salt and scrypt digest (N=131072, r=8, p=1), opaque 256-bit session tokens as SHA-256 digests and a hashed 192-bit saved recovery code. Reference guidance includes [OWASP password storage](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html), [session management](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) and [NIST saved recovery codes](https://pages.nist.gov/800-63-4/sp800-63b.html). No compliance certification is claimed.

Seven-day HttpOnly, SameSite=Strict cookies are scoped to /api/v1. Secure is enabled in production mode. Use loopback for development. Browser writes require an explicit header and allowed origin. Login, registration and recovery share an in-memory limit of 30 attempts per minute per client address. Recovery rotates the code and revokes existing sessions. The API looks up role and expiration in PostgreSQL on each protected request. The UI verifies on initial load, focus and a 30-second timer. Generated static pages contain no personal data. Log only request ID, method, route template and status using the documented no-access-log command.

Use synthetic accounts only. Email ownership is unverified. No OAuth, email delivery, admin provisioning UI, shared rate limiter, database row-level security, automated retention cleanup or public TLS setup has been verified. Isolation uses scoped application queries. Local administrators with direct database access remain trusted. Before public use, review identity provider, password policy, transport, database privileges, session lifecycle, audit policy, backups and account deletion.

## Stage 3 boundaries

Provider access defaults off. [Setup and data handling](AI_PROVIDER_SETUP.md) covers consent and limits. Never log questions, SDK errors, tokens, source bodies or personal records. Text sent as part of a question may itself contain private data. Saved notes are excluded from prompts. The database stores messages, answer events and proposal contents in readable form. Inactive conversations are pruned on a subsequent accepted chat after AI_RETENTION_DAYS (default 30). There is no background erasure job. Student deletion of a thread leaves the metering ledger and separately confirmed academic changes.

Treat all content as untrusted. Intent filters and evidence screening are partial defenses. The provider has no direct write path. The server checks ownership, active sessions and enrollment, restricts tool names and arguments, limits calls and validates citations. Markdown excludes raw HTML, external links and images. Math rendering disables trust. The display accepts only internal navigation targets. Confirmation rechecks stored arguments, expiry and current status under lock. See [test evidence](AI_EVALUATION_RESULTS.md). No claim of complete injection resistance or factual verification.

## Phase 5 and 6 privacy

Study proposals expire after 30 minutes. Assessment snapshots constrain grading to the issued questions and signed-in user. PDF parsing runs with a reduced environment and a subprocess timeout. Page search and deletion enforce ownership and raw PDF bytes are discarded after extraction. Avoid uploading sensitive records to the local demo. Live issuance requires explicit opt-in and a scoped ephemeral token. Audio goes directly to Gemini. A microphone indicator only appears when capture is active. Browser transcripts can be cleared, and text submitted through the assistant then follows the existing conversation retention policy. [Provider and parser details](LIVE_DOCUMENTS.md).

## Phase 7 privacy

Room creation and every read or write require authenticated membership or a valid invitation as appropriate. Only the host revokes participants or closes a room. Capture requires a browser gesture and permission. Stopping or unmounting stops the video tracks. Only approved one-shot visual requests can transmit a frame. Provider mode is disabled by default. [Limits and remaining gates](PHASE7.md).

## Optional external identity (revision 0015)

Google OIDC and email ownership verification use the same opaque CORTEX sessions. See [activation, security boundaries and rollback](EXTERNAL_AUTH_SETUP.md). Existing accounts are not implicitly linked or marked verified. The provider-disabled preview preserves earlier behavior, while an enabled verification policy blocks unverified accounts from personal endpoints. Provider-mocked tests do not establish production credential or mail delivery readiness.
