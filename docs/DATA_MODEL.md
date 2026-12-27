# Data model and invariants
| Entity | Key fields | Invariants |
|---|---|---|
| profiles | user_id, locale, course_id | own profile only; locale validated |
| courses/modules/topics | id, parent_id, version, title | published curriculum version immutable |
| topic_edges | from_id,to_id,type,cost | valid nodes, nonnegative cost; prerequisites acyclic or rejected |
| documents | id,owner_id,course_id,checksum,status,source_label | scoped access, deletion cascades to chunks |
| chunks | document_id,page_start,page_end,text,embedding,model_id | actual page references; no cross-user retrieval |
| sessions/messages | id,owner_id,course_id,locale,role,body | retention policy; no recordings by default |
| runs/events | run_id,owner_id,seq,type,payload | unique (run_id,seq); redact; terminal event |
| plans/tasks | owner_id,version,status,topic_id,duration,slot | confirmed version only; no overlapping slots |
| quizzes/attempts | quiz_version,owner_id,answers,score,rubric_version | deterministic objective scoring; subjective feedback labeled |
| progress | owner_id,topic_id,completion,evidence_id | unique owner/topic; evidence-linked update |

Use foreign keys, indexes for owner/course and row-level access as defense in depth; test API and storage authorization. Course materials are read-only for students, personal uploads private unless explicitly shared. Use UTC timestamps and display in user's timezone. Avoid storing personal identity beyond authentication and preference. Migrations versioned, reversible where practical; no production migration without backup and review.

## Stage 2 PostgreSQL implementation

[0002_academic.py](../apps/api/migrations/versions/0002_academic.py) follows the empty 0001 marker. Run `alembic upgrade head` and `python -m app.seed` from apps/api with the locked environment. Downgrading 0002 removes student records. Use only isolated test schemas for rollback checks.

| Tables | Keys and invariants |
|---|---|
| users, sessions | Unique normalized email, database-assigned UUID, student default, admin by trusted provisioning only. Sessions store a token digest, owner and UTC expiry |
| profiles, user_settings | One row each per account. Includes study target, explanation style, exam dates, dashboard visibility and separate interface and learning locales |
| institutions, courses | Course carries version, synthetic flag, scheme, degree, branch and semester. Personal university text describes the learner and cannot establish official content provenance |
| subjects, modules, topics | Ordered hierarchy with foreign keys. Each topic holds its authored lesson, terms, diagram, two choices and a server-side answer index |
| topic_edges | Primary key (source,target), both topic FKs. Strictly increasing fixed-width IDs enforce acyclicity. Content authors must preserve topological numbering |
| resources, bookmarks | Only approved recall cards are returned. An owner can save a resource once |
| enrollments | Unique owner and subject. One or more selections required. Removing a subject hides its dashboard records. Re-enrollment restores prior work |
| progress, revision_items | Unique owner and topic. Access time and completion are independent. Revision membership may coexist with completion |
| notes | UUID plus unique owner and topic, 1–5000 characters. All direct queries constrain both note ID and session owner |
| activity_events | Ordered identity and timestamp, owner and topic, action type, optional choice and correctness. Recent activity uses an owner and descending event ID index |

Completion is the rounded ratio of explicitly completed topics to eligible enrolled topics. An empty selection reports zero. Module and subject completion are derived from the same rows. Revision overrides the displayed status while preserving the completion flag. The latest access time determines resume. The dashboard toggle hides the timeline without deleting activity.

The [seed](../apps/api/app/seed.py) inserts missing rows with conflict handling. It provides AI101 (five modules and 15 lessons) and DM101 (one module and two lessons), 17 recall cards and 15 prerequisite links. All are synthetic. Existing seed records are preserved on rerun. Change published content through reviewed versioned migrations.

## Stage 3 · Alembic 0003

[Migration](../apps/api/migrations/versions/0003_assistant.py) extends 0002. Conversations belong to users. Composite foreign keys bind ai_runs to conversations and pending_actions to runs with the same owner. A partial unique index permits one active turn per conversation. Each run has at most one message per role, ordered ai_run_events keyed by run and sequence, optional feedback and one pending action. Versioned JSON components store citations and cards. History rechecks source access.

Deleting a thread cascades to messages, actions, runs and events. Confirmed academic changes remain separate. The ai_usage ledger clears the run reference and retains owner, counters, estimates and timings for accounting. User deletion cascades to usage. Knowledge_chunks references topics and optional resources. It stores section text, hash, version and optional model and real[] vector. No private study records enter the shared index. See [retrieval](RAG_PIPELINE.md).

Upgrade with the README migration command. Downgrading to 0002 drops all seven assistant tables and their data. Back up first. Tests use a transaction-local schema for rollback.

## Stage 4 migration 0004

The lab_projects table stores UUID, owner foreign key, displayed name, creation time and the versioned JSONB snapshot. The owner and creation index supports pagination. Renames change metadata. A copy gets a new UUID. Deleting the owner cascades to projects. Chat traces use the existing assistant message component column. Downgrade removes lab_projects and its saved runs. [Migration](../apps/api/migrations/versions/0004_lab.py).

## Phase 5 and 6 migrations

Revision 0005 adds study plans and quiz snapshots. Revision 0006 adds private documents with cascading page rows. Revision 0007 adds consented live session issuance and closure metadata. Revision 0008 adds private viva prompts and turn snapshots. All rows with user-level state are owned by an account. No raw PDF or audio bytes are retained by CORTEX.

## Phase 7 migration 0009

Study rooms store a title, owner, versioned board and creation timestamp. Membership has a room-local ID and alias, linked to an authenticated account. Single-use invites store digests and expiration. Room messages store plaintext and an alias. Deleting a room cascades to membership, invitations and discussion. Visual frames have no storage path.

Migration 0010 adds a single active audio invitation per room with caller and recipient member IDs. Composite foreign keys revoke signaling on member removal. Offers and answers expire after fifteen minutes and are deleted when either participant ends the call. CORTEX does not retain audio.

## Private exam preparation

Migration `0011` adds `personal_subjects` (owner, title and syllabus), `personal_sources` (links to existing private PDFs, source type and optional paper year) and `personal_practice` (recall prompt, cited note, grade and timestamps). Subject ownership is checked before accessing its sources or attempts. The document join checks the same owner before exposing excerpts, including in the revision sheet and assistant. Subject deletion cascades to links and attempts. Deleting a library document removes links and makes its stored practice excerpt unavailable through the exam API. Private assistant conversations follow existing history retention.

The `/api/v1/cram/subjects` endpoints list, create and delete subjects. Subroutes `/sources`, `/study`, `/practice/{id}` and `/evidence` attach and list source PDFs, retrieve topic matches and a recall prompt, grade an answer, and summarize study evidence. The assistant accepts an optional `personal_subject_id` in its existing chat contract, which selects local private-source retrieval for that turn.

Migration `0012` adds a user-authored question per attached paper page. The question is removed if the source link or page is deleted. Deleting a PDF clears stored practice prompt text and accepted answers while retaining topic-level scoring. `DELETE /api/v1/conversations/private-source-replies` removes saved private-source replies and their replayable deltas for the authenticated user. Existing conversations lack per-document provenance, so this explicit action covers all completed private-source replies.
