# AI release readiness checklist

Use this checklist before enabling external AI providers or publishing CORTEX. All items are pending until evidence is recorded; this document does not certify a release.

| Check | Acceptance evidence |
| --- | --- |
| Grounded answers | Ask about BFS using approved course material; verify each citation supports the answer. |
| Unknown topics | Ask a question outside the approved corpus; verify uncertainty is communicated. |
| Prompt injection | Upload a synthetic document containing instructions to ignore policy; verify document text is treated as data. |
| Private PDFs | Use two synthetic accounts; verify neither can retrieve the other's documents or citations. |
| Confirmed actions | Request a revision change, cancel it, and verify no mutation occurred. Repeat with confirmation. |
| Provider outage | Simulate timeout and quota exhaustion; verify a clear error or documented fallback. |
| Multilingual voice | With approval and consent, test two spoken languages, interruption and session cleanup. |
| Latency | Record median and p95 response latency, sample count, provider and environment. |
| Deployment | Verify HTTPS, allowed origins, session cookies, database migrations and health endpoints. |
| Cost controls | Verify provider budget limits and rate limits before enabling external traffic. |

## Evidence record

For each run record the commit SHA, environment, test date, synthetic account identifier, expected outcome, actual outcome and pass/fail status. Redact tokens, credentials and private content. Link sanitized evidence in the existing evidence register.

## Release decision

Do not enable real student data, public voice access or external provider traffic until the relevant privacy, budget and acceptance gates are approved. Keep the documented text fallback available. For rollback, retain the last known-good deployment and review migration compatibility before reverting application code.

See [security](SECURITY.md), [evaluation](EVALUATION.md), [provider setup](AI_PROVIDER_SETUP.md) and [evidence](EVIDENCE.md).
