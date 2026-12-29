# Course retrieval

The CLI in `apps/api/app/ai/retrieval.py` processes the whole approved synthetic catalog. Run after seed, edits or version changes. No uploads or private notebook indexing.

1. Join course, subject, module and topic. Make definition, example, terminology, subject description and approved resource sections. Preserve a readable hierarchy in each excerpt. Split long sections at CHUNK_SIZE characters (700) with CHUNK_OVERLAP (60).
2. Hash the body with SHA-256. Derive a citation key from topic, resource, course version and digest. Remove stale versions before upserting, then prune missing sections in the transaction. Reuse vectors for identical sections with matching model and dimension. A changed source must be reindexed.
3. At query time join current course version, enrollment and approved resource before ranking. Apply optional topic and subject filters. Reread authorization on source lookup and history citation display. No shared cache of personal answers.
4. Local mode scores normalized terminology with inverse topic-frequency weighting, title/body relevance and bounded section bonuses. Explicit topic scope gives a minimum relevance score. Hybrid requires an enabled provider and matching vectors for all scoped candidates. PostgreSQL here lacks pgvector, so the adapter stores real arrays and computes exact cosine in Python. Hybrid takes the larger lexical or scaled similarity score, then adds title/body, section and similarity bonuses. Keep up to AI_TOP_K (4) distinct passages at AI_THRESHOLD (0.14) or higher. Inspect retrieval.completed for actual mode.
5. The tutor receives only the selected evidence and limited context. Validate returned IDs against that request. Empty evidence or no supported citation gives an abstention. Each source card contains a real passage, title, section, version, subject and lesson link. Resource and page fields are nullable. No page numbers are inferred.

This is a small-catalog implementation with a 2,000-candidate limit. The index contained 85 sections for 17 topics. Test vectors exercise the hybrid path only. Live embedding relevance, cross-language recall and answer entailment remain unmeasured. Use a vector index and evaluate recall before scaling.

## Retrieval calibration (29 December 2026)

The course ranker now normalizes common abbreviations (BFS/DFS/UCS/A-star) and
technical forms such as quantification, preserves Indic combining marks, and
weights query terms by inverse topic frequency. Title/body relevance is
ranked separately; a requested example or definition receives a bounded
section bonus. Repeated subject metadata is down-ranked. For comparisons of
explicitly recognized topics, the ranker reserves one eligible passage per
topic (preferably its definition, within the configured top-k). The database
authorization and citation validation are unchanged; the ranker cannot
create a passage for a topic excluded by enrollment.

`AI_RANK_TITLE_WEIGHT=0.65` and `AI_RANK_SECTION_WEIGHT=0.35` are server-side
ranking parameters. They are calibrated on the development split, not
learned Gemini weights. The provider prompt was refined for requested
examples, comparisons, evidence gaps and exam-ready answers.

Reproduce using only synthetic repository content, no database or provider:

```sh
uv run --directory apps/api --locked python -m app.ai.retrieval_evaluate --tune
```

See [retrieval evaluation](RAG_TUNING_REPORT.md). Private PDF search is a
separate path and was not changed. Live embedding quality and LLM answer
entailment still require provider access and approved data/budget.

## Supervised local section model

A dependency-free, supervised five-label query-intent model now supplements
explicit section rules. It learns smoothed log-frequency weights from 65
authored templates, not from private chats or user records. It selects
Definition, Example, Terminology, Recall, or Neutral. Inference applies a
section preference only above a fixed 0.65 normalized score; this score is
not a calibrated probability. A missing or invalid model falls back to the
previous ranking, and `AI_LEARNED_SECTION=false` disables it. The model cannot
bypass relevance thresholds, enrollment filters or citation authorization.
No external AI calls or GPU are needed.

Train and evaluate reproducibly from the repository root:
```sh
uv run --directory apps/api --locked python -m app.ai.train_sections --write
uv run --directory apps/api --locked python -m pytest tests/test_section_model.py
```

The training artifact contains a schema version, dataset fingerprint and
trained weights; regression tests verify exact reproduction. The 14 held-out
queries are excluded from training. On the small authored benchmark, section
classification was 13/14, and the desired first section improved from 2/10
to 9/10; the original retrieval benchmark retained all 13/13 answerable
topics, 4/4 requested sections and 2/2 abstentions. The new sample includes
an existing lexical false positive for "Where is Paris?" and a missed Hindi
paraphrase; the model is not an answer-quality or general OOD guarantee.
Gemini foundation-model weights, live response quality and external embedding
models were not fine-tuned. A larger independent multilingual corpus and a
supported model with explicit compute/data authorization are required before
claiming LLM fine-tuning.

A companion offline dataset exporter builds 52 training and 16 validation
examples with grounded structured answers, keeping entire topics separate
between splits. It hashes the generated JSONL files in a manifest.
```sh
uv run --directory apps/api --locked python -m app.ai.tuning_dataset --out ./tuning-export
```
This is a provider-neutral data preparation stage, not a completed Gemini
training job. Review the records and convert them for the chosen supported
tuning API or local base model before running a real language-model job.
