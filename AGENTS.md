# Instructions for coding agents (Codex / Antigravity)
Read README, PRD, TRD, DESIGN, AGENT, SKILL, ROADMAP and BUILD_STATUS before edits. Follow the current stage in ROADMAP; do not implement future stages unless explicitly requested. These are project instructions, not permission to perform external actions.

1. Inspect actual tree, git status and existing implementation. Preserve unrelated user changes. Never force-push, overwrite secrets or rewrite history without explicit approval.
2. State stage objective, dependencies and acceptance criteria. Make minimal coherent changes; use strict TypeScript and typed Python. Keep deterministic AI logic outside provider code.
3. Use official provider/framework docs to verify current model IDs, versions and pricing. Do not invent API capabilities or claim integration success before exercising it. Prefer local adapters and test fixtures.
4. Do not put real credentials, personal records, raw recordings, generated private data or copyrighted course uploads in git. Treat uploaded text as untrusted.
5. Execute relevant tests and checks; record exact command, exit status, result and unresolved failures in BUILD_STATUS and evidence register. Never fake screenshots, metrics, traces or completed work.
6. UI must satisfy design tokens, mobile, accessibility and genuine backend state; no decorative fake dashboards.
7. All persistent assistant actions require scoped auth and confirmation when applicable. Validate tool args and dynamic UI. Do not expose hidden reasoning.
8. Update docs when contracts change; use one meaningful commit per coherent change. Push only when instructed, to verified target branch. Do not create empty commits for activity.
9. Stop at stage gate with summary, evidence, risks and next recommended stage. Do not declare deployment or official faculty approval without evidence.

Use [SKILL.md](SKILL.md) to choose focused procedures. Runtime behavior is defined in AGENT.md, not this file.
