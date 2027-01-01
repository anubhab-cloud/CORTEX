# Opt-in general academic tutoring

The existing approved-course search and private-exam/PYQ workflows continue to work
without a model. When an authenticated user separately opts into general AI in Study
Assistant, course retrieval and existing local tools still take precedence. If no
relevant approved course passage exists, the API may request a general academic
explanation from Groq-hosted GPT-OSS 20B. The response and saved history are labelled
**General AI — not course verified**. A model cannot add citations or pretend to have
seen a course passage. It cannot use workspace tools or write records in this mode.

## Deployment

1. Apply additive revision 0016 to the dedicated CORTEX PostgreSQL database using a
   reviewed migration path. If the database is still on 0014, revision 0015 adds the
   existing independently gated identity schema first. Do not reseed existing users.
2. Verify the Groq organization owning the API key remains on its free account plan.
   Groq does not enforce customer-plan selection via a per-request option; this
   deployment must not be enabled with a paid key. The operator must disable the
   route before upgrading the provider account. Do not assume that a model's free
   availability itself proves a particular API key belongs to the free tier.
3. Set backend-only `GROQ_API_KEY`, `GROQ_FREE_TUTOR_ENABLED=true` and
   `GROQ_FREE_TUTOR_FREE_PLAN_CONFIRMED=true`. Both flags default off; leave
   `AI_ENABLED=false`, the other paid-capable model features disabled and
   `AI_DAILY_COST_LIMIT=0`. `GET /api/v1/ai/status` reports general_ai_ready
   only when these settings and the ledger table exist.
4. Verify one synthetic academic question without approved course evidence, one
   approved-course question and one private-workspace refusal; inspect real usage
   in the provider dashboard. Never enable a paid fallback.

Request caps use a durable independent PostgreSQL table with global transaction
serialization, not per-process memory. They cannot be bypassed by deleting chat
history or account records. Defaults and hard maximums are 60 attempts per rolling
24h and 8 attempts/minute globally, 12/24h and 3/minute per account; operators may
lower them via GROQ_FREE_TUTOR_GLOBAL_DAILY, GROQ_FREE_TUTOR_GLOBAL_MINUTE,
GROQ_FREE_TUTOR_ACCOUNT_DAILY and GROQ_FREE_TUTOR_ACCOUNT_MINUTE. Every reserved
attempt counts, even on timeout, malformed model output or cancellation. No retry,
other model, paid fallback, streaming provider output or third-party tools. Requests
are capped at 1200 completion tokens and twelve seconds per provider request. The
ledger stores only request UUID, account UUID and timestamp; rows older than 48h are
removed on subsequent attempts. Do not down-migrate this quota ledger while the
feature is enabled.

The explicit Ask.general_ai flag works only on the assistant page and cannot be
combined with use_ai, advanced, private subject, pinned topic/subject or lab
context. Only the typed current question plus a fixed tutor system instruction
are sent to Groq. No CORTEX records, prior messages, uploads, evidence excerpts,
account identifiers or profile fields are sent. Users must not paste confidential
information into this opted-in general mode. The API also blocks requests to access
private content and credentials. General answers are educational suggestions, not
the authoritative course or an exam-answer guarantee.

Official documentation: [Groq rate limits](https://console.groq.com/docs/rate-limits)
and [GPT-OSS 20B](https://console.groq.com/docs/model/openai/gpt-oss-20b).
