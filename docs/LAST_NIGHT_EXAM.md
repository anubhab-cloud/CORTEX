# Last-night exam preparation

The last-day workspace is built for students who have limited time before an exam. Open `/exam#last-day`, create a private subject, and add its syllabus if you know it.

1. Upload selectable-text PDF notes and previous-year papers. Assign paper years when known, and tag a question manually if the paper's numbering is irregular. You can also store reviewed plain text, such as a transcription from handwritten notes. The application does **not** automatically recognize handwritten scans; review/transcribe them before importing.
2. Select the uploaded documents containing faculty-important questions, or paste the faculty's list into the priority planner. These are explicit student-selected signals; they are not an official faculty or syllabus integration.
3. Enter available minutes and rank likely questions. The planner orders evidence using recurrence across distinct papers, faculty emphasis, recency, marks where supplied, and matching notes/syllabus. It groups substantially repeated question tasks and avoids double-counting duplicate papers. The resulting time budget is a suggestion, not a probability of the next exam. An exam can include anything in the syllabus.
4. Select a ranked question or enter your own topic. Choose Quick answer, 5 marks, 10 marks or Revision notes. The answer uses matching **private source text**, identifies the available supporting passages and shows the filename and page.
5. Use the revision-note format as a compact last-minute study sheet, print/save it, and continue solving or practising questions in the existing workspace.

## Architecture and honest limits

- POST `/api/v1/documents/text` stores owner-reviewed text in the existing private document library (up to existing document/page limits; form-feed page separators supported).
- POST `/api/v1/cram/subjects/{sid}/priorities` is a read-only, owner-scoped calculation. Selected faculty sources and pasted faculty questions are separate evidence from repeat-paper counts. Each item has its original question/topic, priority, minutes, reasons and verified private source references. No real exam prediction accuracy has been measured.
- POST `/api/v1/cram/subjects/{sid}/answer` returns a structured, source-grounded answer with explicit insufficient-evidence handling. Questions alone do not establish factual answers. It does not invent a solution for an unseen numerical problem or imply that a 5/10-mark answer guarantees marks.
- The hosted implementation uses local extractive retrieval and ranking, **not Gemini model-weight fine-tuning** and not a live generated LLM answer. Private notes are not sent to an external model. Real OCR and optional generative tutor modes require separate configured providers, consent, budget and verification.
- No database migration is required for these functions. The existing 0014-compatible hosted preview can continue to work with external auth disabled.
