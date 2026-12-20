# CORTEX AI project report

## Abstract and problem

CORTEX is an academic workspace for engineering students who need to connect course resources, traceable algorithm demonstrations, study schedules and practice feedback. The synthetic course supports reproducible demonstrations without collecting institutional records.

## Objectives and implementation

The target learner can navigate prerequisites, study approved passages, run deterministic search and inference, plan within a time budget and practice course concepts. Next.js renders the workspace and rooms. FastAPI validates requests and dispatches bounded tools. PostgreSQL records accounts, course progress, run traces, private assessment data and room state. Gemini is an optional text, vision and voice integration. The application can run independent academic tools without provider credentials.

```mermaid
flowchart LR
 Student --> Web[Next.js workspace]
 Web --> API[FastAPI and owner checks]
 API --> DB[(PostgreSQL)]
 API --> Engine[Search, logic and planning]
 API --> Evidence[Authorized retrieval]
 Evidence --> Provider[Optional Gemini]
 Engine --> Replay[Typed trace and replay]
 Web --> Peer[Consented room WebRTC]
```

The assistant routes an authenticated question to a read operation, retrieval, or a deterministic tool. It renders versioned cards and records source identifiers. Write actions use explicit confirmation. The lab records frontier state and result cost. The Horn engine uses finite rules. The planner searches eligible actions under capacity constraints. An infeasible budget and an exhausted search produce distinct outcomes.

## Academic demonstration

The synthetic graph allows A* to produce a route costing four. The first-order example derives a conclusion from a two-rule chain. A three-day plan can include prerequisite actions, and an English viva response yields a course cue and reference. [Course outcomes and implementation paths](COURSE_OUTCOME_MAPPING.md) · [Phase 5 planning and viva](EXAMS.md) · [Algorithm screenshots](screens/stage4).

## Evaluation and limitations

Tests combine pure algorithms, scoped DB integration, synthetic browser accounts and controlled provider fixtures. The local cross-stage register executed 32 passing deterministic cases. Earlier routing measured 60 cases and cited excerpts matched stored passages. No live tutor answer-correctness or spoken-language claim is made. [Results](AI_EVALUATION_REPORT.md) · [Executed commands and screenshots](EVIDENCE.md).

Room audio was exercised on one machine, with explicit consent and synthetic tracks. Live translation, device testing and provider configuration are pending. Room records, visual input and generated responses have separate consent and storage boundaries. The application excludes unverified institutional claims and marks synthetic material. The project is ready for a local demonstration of its verified subset. Public release requires hosted integration and security signoff. [Privacy audit](SECURITY_AUDIT.md) · [Provider and deployment references](DEPLOYMENT.md).
