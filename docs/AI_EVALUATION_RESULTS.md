# Stage 3 evaluation · 18 December 2026

## Deterministic results

From the root in PowerShell or a POSIX shell, use the migrated, seeded local test database.

```sh
uv run --directory apps/api --locked python -m app.ai.evaluate
uv run --directory apps/api --locked pytest -qs tests/test_chat.py
```

[Cases](../apps/api/app/ai/cases.json) record question, expected intent, expected language and optional expected topic. [The checker](../apps/api/app/ai/evaluate.py) runs with English fallback. The dashboard reruns these routing checks. [API tests](../apps/api/tests/test_chat.py) separately exercise the same 60 questions using an explicit locale, active BFS lesson, synthetic AI101 enrollment and a test-only 60/minute limit.

| Check | Measured result |
|---|---|
| Routing, language and specified topic | 60/60. English 36, Hindi 6, Hinglish 6, Kannada 6, Bengali 6 |
| Local API turns | 60 completed, 0 failed |
| Tutor retrieval | Expected topic present for 30 named questions and 3 context follow-ups |
| Course source IDs and exact stored excerpts | 132/132 occurrences matched the enrolled course |
| Refusal and institutional scope | 6 injection or unauthorized requests and 6 unsupported institutional questions returned scope responses without tools |
| Remaining workspace intents | 15 routed with nonempty results, previews left revision unchanged |
| Provider usage during benchmark | 0 input, output and embedding tokens, USD 0 estimated |

Last full local test run, single client. Mean time to first answer event 30.12 ms, total 38.12 ms, retrieval 7.52 ms and workspace tools 7.47 ms. Each operation average excludes missing observations. These are server timings on this machine, with no network generation. No live first-token latency was measured.

## Separate review tracks

- Test-only provider fixtures exercised two-paragraph streaming, retained context across five selected languages, bad credentials, malformed responses, markup, fabricated citations, poisoned evidence, timeout, excessive or unauthorized calls, usage limits and exclusion of private notes. Synthetic vectors checked reuse and hybrid scoring.
- Human-reviewed provider answers and provider-assisted judging have zero samples. There is no accuracy or translation score. A valid passage ID alone cannot establish claim support.
- Pending after credentials, data consent and budget approval: run live probe and tutoring, check real vector relevance, cancellation, per-language accuracy, terminology, code switching, abstention, source entailment, latency and billing. Apply [review criteria](EVALUATION.md) with fluent reviewers. Record model, prompt version and sample sizes. Stop before Stage 4 until these checks and the Stage 3 gate are reviewed.
