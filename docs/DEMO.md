# Faculty demonstration plan (proposed)
Use a synthetic course, clearly labeled. No official policy or real student record. Prepare local text fallback in case provider/network fails; distinguish live from fixture mode.

1. Problem (30s): fragmented resources and language barriers; show student dashboard.
2. Tutor (60s): ask a course question in Hinglish, switch to English; show actual citation page and trace.
3. Lab (90s): execute BFS and A* on same graph, step through frontier and path; explain assumptions. Infer prerequisite using explicit rule and proof, then show unknown case.
4. Planner (60s): 3 days × 4 hours, generate feasible preview; show constraints and confirm; then demonstrate impossible budget.
5. Live (60s): consented voice conversation and language switch, interrupt/stop if implemented. Use text fallback if unavailable, not fake recording.
6. Assessment (45s): take short quiz, inspect feedback and progress.
7. Evaluation (45s): show actual test results, accuracy denominators, latency, limitations and privacy controls.

Viva talking points: provider handles language; deterministic engines handle actual graph search, inference and state planning. Trace is tool execution, not hidden model reasoning. Horn subset is not full FOL. RAG can still be wrong; source quality matters. Group rooms are optional, not promised if untested.

## Phase 5 and 6 faculty demo

1. Start the local services and apply migration 0008. Sign in with a synthetic student.
2. Open /exam, choose BFS, set a date next week and preview with zero minutes. Increase the time, preview the resulting prerequisite schedule and confirm. Change the duration and confirm a revised schedule.
3. Start a quiz, submit an answer, and inspect the explanation, recent score and topic evidence. Start a text viva and provide a brief answer to see the course reference and follow-up.
4. Open /live. With Gemini disabled, confirm that the text assistant is available. Upload a synthetic text PDF, search for a phrase and open the linked page. Delete it and check that it is gone.
5. Demonstrate actual voice only with an approved working Gemini Live project. Follow the [provider checklist](LIVE_DOCUMENTS.md) and record the observed languages, transcript behavior and latency.

## Phase 7 local faculty demo

1. Sign in with synthetic accounts in two browser profiles, open /rooms and create a lesson room. Copy the host's one-time invitation and redeem it as the second student.
2. Post a note and a small graph. In the other profile, run BFS and confirm that the board stays shared when reopening the room. Send a discussion message, review the recap and confirm it on the board. Share a practice question as host and verify that the second student receives private feedback.
3. Open /live. Try the camera or screen picker, select one frame, and stop capture. With no configured vision provider, upload a synthetic image to inspect the fallback and paste a graph for a deterministic run.
4. Use the host account to remove the second student. Verify that the second profile loses access. The local transcript and room board have separate lifetimes.

Before removing the student, start room audio and accept from the other profile. Confirm both capture indicators, mute one microphone, then end the call. Different devices require a secure origin and a direct network path.

This demo covers local collaboration, direct audio, individual grading of shared practice and visual capture. Translated captions, live graph extraction and synchronized assessment remain open. [Phase 7 guide](PHASE7.md).
