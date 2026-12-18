# Stage 4 course outcomes

| Outcome | Experiment and expected result | Engine and evidence | Scope |
|---|---|---|---|
| CO1 | Compare both cleaning agents. The goal policy cleans the default grid. | [Agent engine](../apps/api/app/engines/robot.py), [screenshot](screens/stage4/agents-1440.png) | Bounded grid and two policies |
| CO2 | BFS reaches F via C. UCS and A* cost 4 on the weighted example. | [Search engine](../apps/api/app/engines/search.py), [comparison](screens/stage4/compare-1440.png) | Small graphs with nonnegative weights |
| CO3 | Compare P → Q and ¬P ∨ Q. All four rows match. | [Logic engine](../apps/api/app/engines/logic.py), [truth table](screens/stage4/logic-1440.png) | Eight propositional variables |
| CO4 | Derive EligibleForAdvancedSearch(Anu) using two rules. Unify Knows(x,AI) with Knows(Anu,AI). | [Horn engine](../apps/api/app/engines/horn.py), [proof](screens/stage4/forward-1440.png) | Finite domain and one displayed proof |
| CO5 | Classical planning | Pending Stage 5 | State, action, precondition and effect contracts still needed |

The observed results and test commands are linked from the [evidence register](EVIDENCE.md#stage-4).
