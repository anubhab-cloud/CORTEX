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
