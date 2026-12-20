# AI evaluation report

[Machine-readable case register](phase8-evaluation.json) records a versioned instance of the 90-case plan. Run from the repository root with `uv run --directory apps/api --locked python -m app.verification` or select **Run local evaluation** on /evaluation.

| Category | Observed in the register |
|---|---|
| Search | 12/12 local results matched expectations |
| Logic | 10/10 local results matched expectations |
| Planning | 10/10 local results matched expectations |
| Grounded answers, abstention and multilingual quality | 40 planned entries await separate provider and human review |
| Security/privacy | 10 planned entries are tracked separately in integration tests |
| Voice/realtime | 8 planned entries await mapping of local evidence and live verification |

The 32 executed case calls averaged about 0.14 ms on the local machine and the maximum was 0.574 ms. These are single-run fixture execution timings. They exclude browser rendering, PostgreSQL, model calls and network time.

Earlier local assistant evidence recorded 60 routing cases and 132 exact passage checks. Those measures cover routing and data fidelity. Academic answer correctness, model abstention and fluent multilingual response quality have no live samples. [Stage 3 report](AI_EVALUATION_RESULTS.md) · [Cross-stage plan](EVALUATION.md).
