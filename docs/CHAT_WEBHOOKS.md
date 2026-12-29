# Chat lifecycle webhooks and interrupted streams

CORTEX continues to use its owner-scoped SSE stream for chat text and public execution
events. The client attaches a random request UUID to the POST; it is also the run
ID. On a partial/lost response the client reconciles that exact run through
the authenticated event history, never silently posts the question again.
An actual cancellation remains a cancellation, not a manufactured answer.
The API rejects a duplicate request ID and another account cannot read its events.

## Optional outbound lifecycle integration

Migration 0014 creates the transactional queue. No webhook is enabled by default.
To activate on a persistent API host, configure an operator-approved endpoint and
a dedicated random secret of at least 32 bytes in the backend secret store:

```dotenv
CHAT_WEBHOOK_ENABLED=true
CHAT_WEBHOOK_URL=https://approved-receiver.example/cortex
CHAT_WEBHOOK_SECRET=<dedicated-secret>
```

HTTPS is required; URL credentials, query parameters and fragments are rejected.
The destination comes only from server configuration, not chat messages or a
browser form. Keep the endpoint approved and use egress controls appropriate for
the host. HTTP redirects are not followed. There is no inbound callback or
automatic external workflow invocation.

The API asynchronously POSTs a minimal JSON envelope after the chat transaction
commits. It does not send messages, answers, citations, run/conversation/user
IDs, email, profile information, or provider credentials. The event timing and
outcome still disclose service usage, so enable only after operator review.

Example payload (synthetic):

```json
{"version":1,"id":"12345678-1234-4321-8765-123456789abc","event":"run.completed","occurred_at":"2026-12-29T00:00:00+00:00"}
```

Possible events: `run.completed`, `run.failed`, `run.cancelled`.
Headers:
- `X-Cortex-Delivery`: stable UUID, identical across retries.
- `X-Cortex-Timestamp`: UTC Unix seconds, refreshed on each attempt.
- `X-Cortex-Signature`: `v1=<hex HMAC-SHA256>` of the timestamp's UTF-8 bytes,
  a literal period, and the original raw JSON bytes.

Receiver requirements: enforce a limited timestamp skew (for example 300 seconds),
verify the signature against the original body using constant-time comparison
before parsing, verify the delivery ID matches the JSON ID, and atomically
deduplicate by that ID before applying any effects. Return 2xx for an accepted or
already-processed event. Return 408/429/5xx for transient failures. Other non-2xx
responses are permanent delivery failures.

The worker sends only after the original DB transaction closes. Queue claims
use PostgreSQL row locks and a two-minute lease; delivery retries use exponential
backoff and stop after five attempts. A crash after network delivery but before
the acknowledgment can cause redelivery, so receivers must tolerate at-least-once delivery attempts, not
exactly-once delivery. Delivery is not guaranteed after retry exhaustion. An individual failure does not delay a chat response. The worker
deletes queue entries older than seven days while enabled; removing a
conversation also cascades deletion of its queued entries. When disabled, no
new entries are inserted or sent; old entries may remain until the worker runs
again or the owning conversation is removed. Before changing the destination,
review and clear old queued events under the host's data-retention policy.
No callback destination or actual delivery has been verified externally.
