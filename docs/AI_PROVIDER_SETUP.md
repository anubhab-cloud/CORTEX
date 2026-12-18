# Stage 3 provider setup

Start with [local setup](../README.md#run-locally). Local course search, inspection, notes, revision, bookmarks and progress need no Google account. The index comes from the seed and the retrieval command. The local status on 18 December 2026 was **unconfigured**. The model IDs below were checked against Google documentation. Access from this project is untested.

## Enable only with an approved budget

1. Keep the existing DATABASE_URL in ignored `apps/api/.env`. Copy only the backend AI settings from [.env.example](../.env.example). Keep AI_ENABLED=false and AI_DAILY_COST_LIMIT=0 until spending and data handling are approved. Never paste the key into chat, a browser variable, a command line or a screenshot.
2. Check [Google's terms](https://ai.google.dev/gemini-api/terms) and project [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits). Unpaid services may use submitted material to improve products. Use only synthetic questions and permitted material. Confirm provider-side billing controls and access separately. The local estimate cannot enforce a project-wide cap.
3. In that private file set GEMINI_API_KEY, AI_PROVIDER=gemini, AI_ENABLED=true, AI_DAILY_COST_LIMIT to a positive approved per-student USD amount, and AI_DAILY_TOKEN_LIMIT to an approved positive integer. Keep AI_EMBEDDINGS=false for initial lexical grounding. Restart the API. Configuration requires sufficient headroom for a whole request. A tiny budget may reject every turn.
4. Sign in with a synthetic account. GET `/api/v1/ai/status` checks configuration and enrollment. An authenticated GET with `?probe=true` performs a network model lookup when enabled. Only a successful generation verifies tutoring. In Assistant → Privacy & provider opt into Gemini, ask “Explain BFS”, check the source, follow up in Hindi, Hinglish, Kannada and Bengali, then return to English. Verify cancellation, costs and event order. Advanced mode selects the separately configured model. Reopening the assistant defaults to local.
5. Optional embedding ingestion sends approved text to Google and can incur separate costs outside per-student usage. Get indexing approval first. Set AI_EMBEDDINGS=true and run the second command below instead of the first. Restart and confirm hybrid mode in a Gemini retrieval event. Disable AI_ENABLED and restart to return to local-only use.

From the root in PowerShell or POSIX shells, use one command as appropriate.

```sh
uv run --directory apps/api --locked python -m app.ai.retrieval
# Only with separate permission to embed
uv run --directory apps/api --locked python -m app.ai.retrieval --embed
```

## Provider reference and estimates

The [Google Gen AI SDK](https://ai.google.dev/gemini-api/docs/libraries) is locked to google-genai 3.11.1. The adapter uses [streaming](https://ai.google.dev/gemini-api/docs/generate-content/text-generation), [structured output](https://ai.google.dev/gemini-api/docs/generate-content/structured-output) and a separate [function selection](https://ai.google.dev/gemini-api/docs/function-calling) request with automatic execution disabled.

| Setting | Documented model | Standard text USD per million tokens, input / output |
|---|---|---|
| GEMINI_TEXT_MODEL | [gemini-3.5-flash-lite](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite), stable multilingual default, 1,048,576 input and 65,536 output limit | 0.30 / 2.50 |
| GEMINI_ADVANCED_MODEL | [gemini-3.6-flash](https://ai.google.dev/gemini-api/docs/models/gemini-3.6-flash) | 0.75 / 3.75 through December 2026, then 1.50 / 7.50 |
| GEMINI_EMBEDDING_MODEL | [gemini-embedding-2](https://ai.google.dev/gemini-api/docs/models/gemini-embedding-2), 8,192 input, 128–3,072 dimensions, EMBEDDING_DIMENSION defaults to 768 | 0.20 text input |

[Google pricing](https://ai.google.dev/gemini-api/docs/pricing) checked for this implementation. Recheck before enabling. Estimates use reported prompt tokens and remaining total tokens including reasoning, plus embedding tokens when available. Failed or uncertain calls can keep their reservation for the UTC day. Provider retries, missing usage, price updates, tier and indexing can cause differences. No account-specific quotas have been verified.

Defaults restrict each student to 12 accepted turns per minute and 100,000 tokens daily. AI_REQUEST_TIMEOUT defaults to 25 seconds per request, two attempts on selected transient statuses. AI_MAX_TOOL_CALLS caps one batch at four. AI_MAX_OUTPUT_TOKENS defaults to 1,600. Reserve 32,000 input, 512 selection, requested output and optionally 8,000 embedding tokens. Limits are conservative estimates. The local usage screen counts local turns too.
