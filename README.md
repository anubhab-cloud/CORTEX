# CORTEX AI
**Beyond Conversation. Beyond Language.**

An AI-powered academic learning and communication workspace for engineering students. CORTEX connects syllabus-grounded tutoring, live multilingual communication, executable AI demonstrations, study planning and formative assessment. The website is useful without its assistant; the assistant connects its workflows through typed tools.

## Status
Planning only. No working application, deployed service, model integration or measured accuracy is claimed. See [build status](BUILD_STATUS.md).

## Start here
- [Product requirements](PRD.md) — audience, problem, scope, acceptance criteria.
- [Technical requirements](TRD.md) and [architecture](docs/ARCHITECTURE.md) — system and contracts.
- [Design system](DESIGN.md) and [conversation flows](docs/CONVERSATION_FLOW.md).
- [Agent instructions](AGENTS.md), [agent roles](AGENT.md), [skills](SKILL.md).
- [Roadmap](ROADMAP.md), [testing](docs/EVALUATION.md), [privacy](docs/SECURITY.md), [assignment mapping](docs/ASSIGNMENT.md), [demo](docs/DEMO.md), [report outline](docs/REPORT_OUTLINE.md).

## Initial scope
Student academic information and assistance, with an initial synthetic AI course and optional user-provided materials. No official college integration, attendance management or real student records. Faculty approval for expanded scope is pending.

Proposed stack: Next.js/TypeScript, FastAPI/Python, PostgreSQL with pgvector, Gemini through a provider adapter, SSE, and a verified live voice integration. Group rooms and video are staged extensions. Exact model IDs, prices and quotas are not assumed.
