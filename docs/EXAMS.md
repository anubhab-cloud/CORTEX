# Phase 5 exam preparation

Open /exam in the authenticated workspace. Select enrolled topics, enter an exam deadline within 60 days, and enter separate weekday and weekend study budgets. Preview before selecting **Confirm and save**. Recent saved plans are listed below the form. Planning and practice run locally without an external provider.

## Classical planning

Each action reviews a topic for 25 minutes. Preconditions are the curriculum's prerequisite edges, and the effect is that subsequent actions can treat that prerequisite as reviewed. Confirmed curriculum completion satisfies prerequisites unless the completed topic is an explicit review goal. Goal actions and all unmet prerequisites must fit in today's or a later day's availability before the exam date. State comprises reviewed topics, current day and minutes remaining. The search tries eligible actions in stable duration and topic order, then considers moving to the next day. Failed states are memoized. The engine reports infeasible when it exhausts the possible schedules and returns a separate limit status when its budget expires.

A feasible preview expires after 30 minutes. Confirmation checks the owner, current date, enrolled membership, prerequisite edges and completion state. Identical retries return the original saved result. Competing confirmation keys fail. Saving a plan records intended study sessions and leaves completion flags unchanged.

## Quiz rubric

Questions and distractors come from the synthetic curriculum. The server snapshots the answer key and topic explanation when starting a quiz and gives the browser only the question and choices. One accepted submission records practice results, queues missed topics as difficult, and returns the score and course explanation. An identical retry retrieves the first result. A changed submission requires a new quiz. Correct answers count as practice evidence while academic completion remains explicit. These fixtures are for formative study.

## API

Under /api/v1, all routes require a signed-in user.

| Route | Contract |
|---|---|
| POST /plans/preview | Enrolled topic IDs, deadline and weekday/weekend availability → schedule status and feasible proposal ID |
| POST /plans/{id}/confirm | Confirmation UUID key → saved snapshot |
| GET /plans | Ten most recently saved plans |
| POST /quizzes | Enrolled topic IDs → quiz ID and questions |
| POST /quizzes/{id}/attempts | Ordered choice indices → score and rubric feedback |
| GET /quizzes/attempts | Ten most recent submitted quiz results |

Migration 0005 creates owner-scoped study_plans and exam_quizzes, with indexes for recent history. The rollback drops both tables. Dates follow the server's civil day. Availability is expressed as two recurring daily budgets. Fixed review blocks, the local synthetic bank and synchronous search bound the scope. Timed exams, generated questions and viva are outside this workflow.

## Rescheduling and assessment evidence

Reserve minutes per day and override individual selected-topic durations before previewing. Edits produce a fresh preview. Once a plan exists, the exam center posts to /plans/{id}/recalculate with the current constraints and shows the count of newly added or moved blocks. A revision can only replace the latest saved version. If another proposal is confirmed first, stale revisions are rejected. Saved snapshots remain in history.

GET /analytics/learning counts up to five recent scored submissions per enrolled topic and gives a deterministic recommendation. Below half correct recommends foundational review. At least three consecutive correct attempts recommends an application example. Other evidence recommends continued concept practice.

POST /viva/sessions opens a locally curated text viva for up to three topics, prioritizing topics with weaker recorded performance. POST /viva/{id}/answer records an ordered response and returns a course reference and cue feedback. A missing reference cue can trigger a concrete-example follow-up once per topic. The cue check does not grade paraphrases and cannot establish conceptual correctness. Viva answers remain private.
