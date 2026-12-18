# Assistant tools

All requests use the strict Ask model in app/ai/contracts.py. It accepts a conversation UUID, a 1–2,000 character question, a page enum, optional subject and topic, language and opt-in flags. The server injects Account, run UUID and a database connection. The model can select only the Read names below with zero arguments. No model-controlled identifiers, URLs or arbitrary queries. The dispatcher rejects duplicates, unknown names and batches above AI_MAX_TOOL_CALLS. PostgreSQL statements time out after two seconds. Provider selection has its own configured timeout.

| Route | Authorized input and result | Effect |
|---|---|---|
| profile, subjects | Own preferences or enrollment → text or subject cards | Read |
| current_topic, topic_details | Enrolled topic → link or definition | Read |
| progress, incomplete, activity | Own progress and timeline → summary and topic links | Read |
| revision, bookmarks, exams | Own pending work, approved cards or user-entered dates → text and links | Read |
| prerequisites, graph | Active topic and graph → connected topic links | Read |
| resume, next_topic | Last access or first incomplete topic with prerequisites met → lesson link | Read |
| navigate | Local intent and page enum or authorized topic → internal link | User clicks to navigate |
| search, tutor | Authorized question and optional filters → Source list, comparison or validated paragraphs | Read, optional provider only for tutor |
| bookmark_action, revision_action, note_action | Local intent and Proposal with topic, optional approved resource or validated note → confirmation card | Creates pending proposal only |

The workspace Result has body and validated Component list. Events report tool.started and tool.completed or retrieval.started and retrieval.completed, with a terminal failure on invalid output. No academic write follows failed validation. The model has no direct access to the last three rows.

Examples include “Show my progress”, “Open A*”, “Bookmark this”, “Add BFS to revision” and “Save note: FIFO uses queue order”. Existing items are left intact. A confirmation UUID identifies the exact stored arguments. Only the owner can decide, once, within ten minutes after preview, with a completed source run. The handler locks the proposal, rechecks enrollment and current state, then uses the Stage 2 operation in the same transaction. Cancellation changes only proposal status. Chat never sets completion.
