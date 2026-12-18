# First-order inference

[Horn engine](../apps/api/app/engines/horn.py) works with finite function-free facts and range-restricted rules. Use uppercase constants, lowercase variables, and predicates with one to six arguments. Prefix a predicate with ! for explicit negation. Add one fact or rule per line. Use & between premises and → before the conclusion.

Completed(Anu,BFS) and Completed(x,BFS) → KnowsFundamentals(x) prove KnowsFundamentals(Anu). Anu is fictional. Rules apply universally over the finite constants. Variable queries enumerate matching witnesses. The engine does not implement unrestricted first-order theorem proving.

Unification resolves terms left to right and propagates each binding. Likes(x,x) conflicts with Likes(AI,Math). Forward chaining repeats applicable ground rules to a fixed point. Backward chaining grounds bounded rule instances, visits only those matching a goal, detects cycles in the current path and retains successful derivations. Each successful derivation preserves a rule ID, premises and substitution. Failure to prove returns unknown unless explicit contrary evidence exists. Exhaustion yields an incomplete result. The renderer shows one supporting derivation with bounded expansion and an execution log.
