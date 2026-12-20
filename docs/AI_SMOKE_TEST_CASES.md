# AI assistant smoke tests

Run against a local seeded environment with synthetic accounts. These are proposed manual checks, not recorded passing results.

| Scenario | Input or action | Expected behavior |
| --- | --- | --- |
| Course explanation | Explain BFS | Answer uses approved course material and relevant citations. |
| Follow-up | Compare it with DFS | Conversation context is retained. |
| Revision request | Add BFS to revision | A confirmation is required before changing study state. |
| Cancel action | Cancel the proposed revision | Study state remains unchanged. |
| Unsupported question | Ask about an unavailable course topic | Assistant communicates limitations rather than inventing evidence. |
| Session isolation | Open a second synthetic account | Private conversation and document data are not exposed. |
| Provider failure | Simulate an unavailable external provider | A documented fallback or clear error is displayed. |

Record the commit, environment, actual result and any failure details for each case. Do not include credentials or private student data in evidence.

See [release checklist](AI_RELEASE_CHECKLIST.md) for broader acceptance gates.
