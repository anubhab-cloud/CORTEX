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
