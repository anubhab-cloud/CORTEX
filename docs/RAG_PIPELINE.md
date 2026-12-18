# Course retrieval

The CLI in `apps/api/app/ai/retrieval.py` processes the whole approved synthetic catalog. Run after seed, edits or version changes. No uploads or private notebook indexing.

1. Join course, subject, module and topic. Make definition, example, terminology, subject description and approved resource sections. Preserve a readable hierarchy in each excerpt. Split long sections at CHUNK_SIZE characters (700) with CHUNK_OVERLAP (60).
2. Hash the body with SHA-256. Derive a citation key from topic, resource, course version and digest. Remove stale versions before upserting, then prune missing sections in the transaction. Reuse vectors for identical sections with matching model and dimension. A changed source must be reindexed.
3. At query time join current course version, enrollment and approved resource before ranking. Apply optional topic and subject filters. Reread authorization on source lookup and history citation display. No shared cache of personal answers.
4. Local mode scores overlapping normalized terms with title and section boosts. Explicit topic scope gives a minimum relevance score. Hybrid requires an enabled provider and matching vectors for all scoped candidates. PostgreSQL here lacks pgvector, so the adapter stores real arrays and computes exact cosine in Python. Hybrid takes the larger lexical or scaled similarity score, then adds section and similarity bonuses. Keep up to AI_TOP_K (4) distinct passages at AI_THRESHOLD (0.14) or higher. Inspect retrieval.completed for actual mode.
5. The tutor receives only the selected evidence and limited context. Validate returned IDs against that request. Empty evidence or no supported citation gives an abstention. Each source card contains a real passage, title, section, version, subject and lesson link. Resource and page fields are nullable. No page numbers are inferred.

This is a small-catalog implementation with a 2,000-candidate limit. The index contained 85 sections for 17 topics. Test vectors exercise the hybrid path only. Live embedding relevance, cross-language recall and answer entailment remain unmeasured. Use a vector index and evaluate recall before scaling.
