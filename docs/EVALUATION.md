# Evaluation plan
[Stage 3 measured results and replay commands](AI_EVALUATION_RESULTS.md) cover 60 local assistant cases. The 90-case cross-stage plan below remains a set of targets.

## Benchmark methodology
Use fixed versioned synthetic sources and fixtures; record expected output before executing. Report numerator/denominator, language, model ID, dataset version, latency percentile and failures. Separate deterministic checks from human-rated generation. For language review, recruit consenting fluent reviewers; use correctness, clarity, terminology and meaning preservation rubric (0–2 each). Do not treat model self-rating as ground truth.

| Category | Planned count | Target |
|---|---:|---|
| Grounded academic answers | 20 | ≥90% factually correct and evidence supported |
| Unanswerable / hallucination | 10 | ≥90% appropriate abstention |
| Search | 12 | 100% deterministic fixtures |
| Logic | 10 | 100% deterministic fixtures |
| Planning | 10 | 100% hard constraints on feasible results |
| Multilingual | 10 | report per locale and reviewer rubric |
| Security/privacy | 10 | 100% critical cases pass |
| Voice/realtime | 8 | report latency, interruption, reconnect, fallback |
| **Total** | **90** | no aggregate claim without reporting category weights |

## Named cases
S01 BFS A→D on fixture returns two edges; S02 DFS visits reachable nodes once; S03 A* with h=0 matches Dijkstra cost; S04 cycles terminate; S05 unreachable; S06 invalid weight rejected. L01 prerequisite implication; L02 multi-hop unification; L03 unrelated predicate unknown; L04 explicit negative; L05 cyclic rule reaches fixed point. P01 feasible 12-hour plan; P02 overbooked budget; P03 prerequisite ordering; P04 repeated confirmation idempotent; P05 search cap not mislabeled impossible. R01 correct source page; R02 no evidence; R03 conflicting versions; R04 injected source text; R05 unauthorized document. V01 mic denied; V02 stop capture; V03 locale switch; V04 reconnect; V05 text fallback. U01 mobile navigation; U02 keyboard; U03 reduced motion; U04 error recovery.

## Performance and reporting
Record time to first token and total response over at least 30 representative requests when quota permits; P95 target ≤3s first token. Deterministic small-graph target ≤200ms; voice turn target ≤2.5s under described network. These are project targets, not external SLA. Report cold/warm runs separately. Track citation precision (supported citations / total), answer correctness (correct / eligible), abstention (correct abstentions / unanswerable), planner feasibility and task completion. If sample too small, state it.

Test layers: pytest pure functions; API integration against isolated test DB and provider stub; live provider smoke marked optional with budget; frontend unit and Playwright flows. Five-user usability target is proposed, no participant recruited. Keep evidence with date, commit, command, expected/actual, status, limitations. Use docs/EVIDENCE.md.

## Stage 4 deterministic evaluation

The evaluation screen executes a nine-check version 1 fixture and reports results and measured duration. Export preserves the fixture version. See [benchmarks](ALGORITHM_BENCHMARKS.md) for the observed scope and [evidence](EVIDENCE.md#stage-4) for test commands.

## Phase 5 and 6 evaluation

Verify feasible and exhausted plans independently, stale confirmations, reuse of quiz results, viva follow-up and PDF isolation. Live session fixture tests cover consent, model scope, per-student quota and closure. Browser tests cover microphone denial before minting. Real voice latency and recognition quality require project access and must be evaluated separately. See the [evidence](EVIDENCE.md#phases-5-and-6).

## Phase 7 deterministic and browser checks

Use two independent synthetic accounts. Test invitation expiry and single use, board revision conflict, shared board updates, deterministic graph replay and membership removal. Use a synthetic capture track for browser permission and cleanup tests. Measure provider, camera hardware and multi-device media behavior only through separately approved live checks.
