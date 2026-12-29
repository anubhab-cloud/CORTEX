# CORTEX retrieval calibration

**29 December 2026** — offline retrieval tuning, not foundation-model fine-tuning.

## Method

The benchmark builds the same 85 synthetic course passages as the default
seed (17 topics, five passages per topic) with no private document access.
A fixed set of 28 manually authored queries includes English, Hinglish,
Hindi, Bengali and Kannada text, comparisons, requested evidence sections
and unrelated requests. Both scorers use the same explicit-topic routing
and top-k=4 so the comparison isolates passage ranking. Twelve combinations
of title and answer-section weights were assessed against the development
split; holdout queries were excluded from grid selection. The selected weights
were 0.65 and 0.35. This small fixture is not an independent external benchmark.

| Metric | Dev old | Dev new | Holdout old | Holdout new |
|---|---:|---:|---:|---:|
| First passage is from a relevant topic | 9/10 | 10/10 | 13/13 | 13/13 |
| All expected topics in top four | 8/10 | 10/10 | 13/13 | 13/13 |
| Requested section on first passage | 1/3 | 3/3 | 1/4 | 4/4 |
| No passages for unrelated query | 3/3 | 3/3 | 2/2 | 2/2 |

The above measures retrieval only; it does not measure generated-answer
quality, hallucination rate, live multilingual fluency, embedding recall or
production latency. The complete generation path remains disabled until
approved provider configuration and live evaluation are available.

## Reproduce

```sh
uv run --directory apps/api --locked python -m app.ai.retrieval_evaluate --tune
uv run --directory apps/api --locked pytest -q tests/test_retrieval.py tests/test_retrieval_quality.py tests/test_chat.py
```

The second command needs the usual migrated synthetic PostgreSQL database
to exercise database authorization and assistant integration.

## What model tuning means here

The implemented optimization concerns retrieval parameter calibration and
evidence-based prompt behavior. Gemini's pretrained weights are unchanged.
Real supervised LLM fine-tuning would be a distinct experiment: choose a
supported open-weight or hosted tuning model, collect permission-cleared
high-quality question/evidence/answer pairs, split by source to avoid
leakage, establish a frozen baseline, train an adapter with a bounded budget,
evaluate held-out grounding and abstention, and only deploy after comparison.
Private PDFs and chat histories are not automatically used as training data.
