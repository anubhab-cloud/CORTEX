# Stage 4 course outcomes

| Outcome | Experiment and expected result | Engine and evidence | Scope |
|---|---|---|---|
| CO1 | Compare both cleaning agents. The goal policy cleans the default grid. | [Agent engine](../apps/api/app/engines/robot.py), [screenshot](screens/stage4/agents-1440.png) | Bounded grid and two policies |
| CO2 | BFS reaches F via C. UCS and A* cost 4 on the weighted example. | [Search engine](../apps/api/app/engines/search.py), [comparison](screens/stage4/compare-1440.png) | Small graphs with nonnegative weights |
| CO3 | Compare P → Q and ¬P ∨ Q. All four rows match. | [Logic engine](../apps/api/app/engines/logic.py), [truth table](screens/stage4/logic-1440.png) | Eight propositional variables |
| CO4 | Derive EligibleForAdvancedSearch(Anu) using two rules. Unify Knows(x,AI) with Knows(Anu,AI). | [Horn engine](../apps/api/app/engines/horn.py), [proof](screens/stage4/forward-1440.png) | Finite domain and one displayed proof |
| CO5 | Preview an infeasible zero-minute plan; increase budget and inspect prerequisite-first order, then explicitly confirm the feasible plan. | [Planning engine](../apps/api/app/engines/planning.py), [Exam confirmation](../apps/api/app/exams.py), [Faculty walkthrough](DEMO_SCRIPT.md) | Bounded classical state-space planning, prerequisite and daily-time constraints; local demonstration, not arbitrary real-world scheduling |

The observed results and test commands are linked from the [evidence register](EVIDENCE.md#stage-4).

## Phase 8 CO5 demonstration

At /exam, choose BFS and set a three-day deadline with zero minutes per day. The planner returns infeasible. Increase available time and preview again. The returned schedule orders unmet prerequisites before the requested topic. Explicit confirmation stores the exact schedule. [Planner implementation](../apps/api/app/engines/planning.py) · [Confirmation handler](../apps/api/app/exams.py) · [Faculty walkthrough](DEMO_SCRIPT.md).
