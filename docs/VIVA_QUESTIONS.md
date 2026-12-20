# CORTEX viva practice

1. **How does the assistant differ from a basic chatbot?** It routes scoped requests to retrieval, validated read tools or deterministic engines.
2. **What are the PEAS elements?** Performance is correct supported outcomes and safe actions. Environment is the authorized workspace. Actuators are answers, cards and confirmed changes. Sensors are user input and retrieved state.
3. **How does BFS choose a node?** It uses a FIFO frontier and minimizes edge count when moves have equal cost.
4. **What does DFS optimize?** It follows the first unvisited branch and backtracks. Its first goal path has no optimality guarantee.
5. **When is UCS optimal?** With nonnegative edge costs, test the goal when it is removed at minimum accumulated cost.
6. **How does A* prioritize a node?** It orders by g plus h. An admissible heuristic and correct reopening protect optimality.
7. **How is heuristic consistency checked?** For each directed edge compare h(u) with the edge weight plus h(v).
8. **Why can an inconsistent heuristic reopen a node?** A later path can improve its accumulated cost despite the node having already been expanded.
9. **Where do playback events come from?** The Python engine records its actual frontier, parents, costs and expanded nodes.
10. **What is grounded retrieval here?** Versioned academic chunks are scoped to enrollment, ranked and sent as a limited evidence set.
11. **Why is SIMD vector search not essential for this demo?** The small corpus supports lexical lookup and optional exact cosine scoring over PostgreSQL arrays.
12. **How are source claims linked?** The server checks the model-supplied citation IDs against the set of authorized retrieved passages.
13. **How does private PDF search differ?** An upload worker extracts page text, lexical search returns real page excerpts and all reads require ownership.
14. **How is a citation page determined?** It is the page index recorded during extraction, with one-based numbering in the UI.
15. **What happens if a PDF contains commands?** Page content remains untrusted data and has no tool authority.
16. **What logic subset is implemented?** Bounded propositional evaluation and finite function-free Horn rules.
17. **What is unification?** Find a consistent substitution for matching predicate terms.
18. **What does a failed Horn query mean?** Without explicit contrary evidence it remains unknown. A search cap is reported separately.
19. **Where do proof nodes come from?** The inference engine preserves the rule, conclusion, premises and bindings.
20. **What is a planner state?** Reviewed topics, current daily slot and remaining time.
21. **What are study action preconditions?** Required topics must be satisfied and the whole review block must fit the remaining time.
22. **How does the planner avoid silently overwriting a saved version?** It validates freshness and the original plan basis before confirmation.
23. **How are quiz answers scored?** An owner-scoped, immutable question snapshot holds the rubric and the API scores submitted choices.
24. **What does text viva grade?** It checks course cues and offers a reference and follow-up. It awards no language or mastery grade.
25. **When does a WebRTC call start?** Both students explicitly approve microphone access and exchange offers and answers through authorized signaling.
26. **Does CORTEX keep room audio?** The browser peers transfer audio directly. The API stores expiring signaling metadata.
27. **How is WebSocket different here?** The optional Gemini Live adapter uses a WebSocket to the provider. Room audio uses peer media and HTTP signaling.
28. **What multilingual evidence is available?** Local intent and language routing cases have observed results. Spoken quality needs provider and reviewer checks.
29. **How is concurrent board editing protected?** The server locks the room row and requires the client's current revision before applying a typed command.
30. **How are sessions protected?** Opaque tokens are hashed in storage, expire and are delivered through an HttpOnly cookie.
31. **How are user and room permissions different?** Personal records are scoped by account. Shared reads and writes also require active membership.
32. **How are deployment failures distinguished?** Liveness checks the process and readiness checks its database dependency. Production uses explicit HTTPS browser origins.
33. **What does the 90-case report establish?** It inventories the full target and records actual data for the 32 local deterministic cases. It exposes pending provider review explicitly.
