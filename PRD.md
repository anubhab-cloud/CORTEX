# Product requirements — CORTEX
Status: proposed baseline, not implemented. Audience: project owner, faculty reviewer and development agents.

## Problem and value proposition
Engineering students have fragmented notes, course-specific doubts, exams, group communication and weak-topic tracking across different tools. General chatbots can answer questions but do not automatically maintain this application's syllabus, topic completion, planned sessions and assessment records. CORTEX makes the learning loop continuous: learn → practice → assess → revise. These are hypotheses to validate, not claims of proven effectiveness.

## Users and jobs
- Student: quickly find an answer grounded in their own course; understand in a familiar language; prepare efficiently; resume progress.
- Peer group: study together and overcome language differences through captions with consent (extension).
- Faculty reviewer: inspect source evidence, algorithm traces, rules and evaluation; no access to private student chats by default.

## Product boundaries
Domain: student academic information and assistance. Begin with one AI course and a curated synthetic syllabus; expand only with reviewed material. Exclude college ERP, attendance exceptions, admissions, placement, payments, medical services and official grading. The AI viva is formative and not an official mark.

## Core workflows
1. Choose course and language, inspect module progress and next action on dashboard.
2. Ask in text or live voice. Tutor retrieves course evidence, chooses a tool if needed, answers with citations, and renders a relevant component.
3. Select a topic, open a graph, run BFS/DFS/A* on a defined graph; observe frontier, visits and result.
4. Set exam deadline, available hours and prerequisites; generate and preview a feasible study plan; approve to save it.
5. Practice a quiz or viva, review feedback and revise weak topics. Progress updates only from explicit completion or recorded assessment.

## Functional requirements
| ID | Priority | Requirement | Acceptance |
|---|---|---|---|
| P01 | P0 | Course workspace | Select course, persist progress, show next incomplete topic; explicit demo data label |
| P02 | P0 | Grounded assistant | Source title/page for supported course claims; abstain when evidence insufficient |
| P03 | P0 | Multilingual text | English, Hindi, Hinglish, Kannada and Bengali selectable; switch without losing context |
| P04 | P0 | Algorithm laboratory | Real BFS/DFS/A* outputs and replayable backend events on valid input; handle unreachable goal |
| P05 | P0 | Logic laboratory | Facts, predicates and forward inference show supporting rule IDs; distinguish unknown from false |
| P06 | P0 | Planner | Explicit goals/actions/preconditions/effects and daily time limits; no silent overbooking |
| P07 | P0 | Exam practice | Quiz, answer feedback and weak-topic updates; score against a reviewed rubric |
| P08 | P0 | Global agent | Typed tools navigate and render; confirmation before persistent writes |
| P09 | P0 | Live trace | Actual execution events, source IDs and duration; no hidden model reasoning |
| P10 | P1 | Live multilingual voice | Mic consent, turn-taking/interruption where supported, transcripts and text fallback |
| P11 | P1 | Document studio | PDF upload, source pages, index status, scoped retrieval, deletion |
| P12 | P1 | AI voice viva | User-approved transcript, question sequence, rubric-based feedback and review |
| P13 | P2 | Camera/whiteboard | User-selected image frames; validated diagrams; permission denial fallback |
| P14 | P2 | Study rooms | Invite-only rooms, live captions per language, consent and moderation |
| P15 | P2 | Screen sharing | Explicit session-only sharing; user stop control |

P0 is the grading-safe core; P1 is the flagship demonstration expansion. P2 follows only if P0/P1 are tested. A useful text workflow must survive provider or mic failure.

## Success criteria (targets, not measurements)
- All five course outcomes trace to a reproducible demo and test evidence.
- 100% pass for critical deterministic search, inference, planning and permission fixtures.
- At least 90% correct supported answers and 90% abstention on unanswerable benchmark items (report denominators and limitations).
- Five consenting representative users complete at least four of five main tasks without assistance; document actual results rather than assuming success.
- Measure first-token latency, total latency, voice turn latency and language quality; thresholds are in evaluation plan.

## Release gates
No fabricated results, misleading live traces or unreviewed official data. All P0 acceptance criteria must pass; any missing P1/P2 features clearly labeled. Faculty scope approval, model availability, budget and data permissions remain open.

## Phase 7 local checkpoint

Two signed-in students can study in a shared room, exchange text and run deterministic graphs. Selected camera and screen frames require a separate analysis action. The complete multilingual media demonstration remains an acceptance goal.
