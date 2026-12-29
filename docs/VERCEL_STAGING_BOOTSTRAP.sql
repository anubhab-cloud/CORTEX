BEGIN;

-- Replace __EXPECTED_DATABASE__ with the precise name from SELECT current_database()
-- in the newly created CORTEX-only database. Do NOT run against another project.
-- Execute this entire file together, not selected individual statements.
SELECT pg_advisory_xact_lock(923156768);
DO $guard$
BEGIN
  IF current_database() <> '__EXPECTED_DATABASE__' THEN
    RAISE EXCEPTION 'Wrong database; initialization refused';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_tables
      WHERE schemaname NOT LIKE 'pg_%' AND schemaname <> 'information_schema') THEN
    RAISE EXCEPTION 'Database is not empty; initialization refused';
  END IF;
END
$guard$;


CREATE TABLE alembic_version (
    version_num VARCHAR(32) NOT NULL,
    CONSTRAINT alembic_version_pkc PRIMARY KEY (version_num)
);

-- Running upgrade  -> 0001

INSERT INTO alembic_version (version_num) VALUES ('0001') RETURNING alembic_version.version_num;

-- Running upgrade 0001 -> 0002

CREATE TABLE users (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE NOT NULL,
 password_hash text NOT NULL, recovery_hash text NOT NULL,
 role text NOT NULL DEFAULT 'student' CHECK(role IN ('student','admin')),
 created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE sessions (
 digest text PRIMARY KEY, owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL);
CREATE INDEX sessions_owner ON sessions(owner_id);
CREATE INDEX sessions_expiry ON sessions(expires_at);
CREATE TABLE profiles (
 owner_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
 name text NOT NULL, university text NOT NULL, degree text NOT NULL, branch text NOT NULL,
 semester int NOT NULL CHECK(semester BETWEEN 1 AND 12), minutes int NOT NULL CHECK(minutes BETWEEN 5 AND 1440),
 style text NOT NULL, goal text NOT NULL, exams date[] NOT NULL,
 updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE user_settings (
 owner_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
 locale text NOT NULL, language text NOT NULL, show_activity boolean NOT NULL DEFAULT true,
 updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE institutions (id text PRIMARY KEY, name text UNIQUE NOT NULL, created_at timestamptz DEFAULT now());
CREATE TABLE courses (id text PRIMARY KEY, institution_id text NOT NULL REFERENCES institutions,
 scheme text NOT NULL, degree text NOT NULL, branch text NOT NULL, semester int NOT NULL,
 title text NOT NULL, version int NOT NULL, synthetic boolean NOT NULL, created_at timestamptz DEFAULT now());
CREATE TABLE subjects (id text PRIMARY KEY, course_id text NOT NULL REFERENCES courses,
 title text NOT NULL, description text NOT NULL, created_at timestamptz DEFAULT now(), UNIQUE(course_id,title));
CREATE TABLE modules (id text PRIMARY KEY, subject_id text NOT NULL REFERENCES subjects,
 title text NOT NULL, position int NOT NULL, created_at timestamptz DEFAULT now(), UNIQUE(subject_id,position));
CREATE TABLE topics (id text PRIMARY KEY, module_id text NOT NULL REFERENCES modules,
 title text NOT NULL, position int NOT NULL, definition text NOT NULL, example text NOT NULL,
 term text NOT NULL, diagram text[] NOT NULL, question text NOT NULL, choices text[] NOT NULL,
 answer int NOT NULL CHECK(answer>=0 AND answer<cardinality(choices)),
 created_at timestamptz DEFAULT now(), UNIQUE(module_id,position));
CREATE TABLE topic_edges (source text REFERENCES topics, target text REFERENCES topics,
 created_at timestamptz DEFAULT now(), PRIMARY KEY(source,target), CHECK(source<target));
CREATE INDEX edges_target ON topic_edges(target);
CREATE TABLE resources (id text PRIMARY KEY, topic_id text NOT NULL REFERENCES topics,
 title text NOT NULL, body text NOT NULL, approved boolean NOT NULL DEFAULT false,
 created_at timestamptz DEFAULT now(), UNIQUE(topic_id,title));
CREATE TABLE enrollments (owner_id uuid REFERENCES users ON DELETE CASCADE, subject_id text REFERENCES subjects,
 created_at timestamptz DEFAULT now(), PRIMARY KEY(owner_id,subject_id));
CREATE TABLE activity_events (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, topic_id text NOT NULL REFERENCES topics,
 kind text NOT NULL, choice int, correct boolean, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX recent_events ON activity_events(owner_id,id DESC);
CREATE TABLE progress (owner_id uuid REFERENCES users ON DELETE CASCADE, topic_id text REFERENCES topics,
 completed boolean NOT NULL DEFAULT false, accessed_at timestamptz, updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(owner_id,topic_id));
CREATE TABLE bookmarks (owner_id uuid REFERENCES users ON DELETE CASCADE, resource_id text REFERENCES resources,
 created_at timestamptz DEFAULT now(), PRIMARY KEY(owner_id,resource_id));
CREATE TABLE revision_items (owner_id uuid REFERENCES users ON DELETE CASCADE, topic_id text REFERENCES topics,
 difficult boolean NOT NULL, created_at timestamptz DEFAULT now(), PRIMARY KEY(owner_id,topic_id));
CREATE TABLE notes (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 topic_id text NOT NULL REFERENCES topics, body text NOT NULL CHECK(length(body) BETWEEN 1 AND 5000),
 created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(), UNIQUE(owner_id,topic_id));;

UPDATE alembic_version SET version_num='0002' WHERE alembic_version.version_num = '0001';

-- Running upgrade 0002 -> 0003

CREATE TABLE conversations(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 120),
 updated_at timestamptz NOT NULL DEFAULT now(), UNIQUE(id,owner_id));
CREATE INDEX conversation_history ON conversations(owner_id,updated_at DESC);
CREATE TABLE ai_runs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), conversation_id uuid NOT NULL, owner_id uuid NOT NULL,
 FOREIGN KEY(conversation_id,owner_id) REFERENCES conversations(id,owner_id) ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now(), status text NOT NULL DEFAULT 'running'
 CHECK(status IN ('running','completed','failed','cancelled')),
 mode text NOT NULL DEFAULT 'workspace', language text NOT NULL,topic_id text REFERENCES topics,
 feedback smallint CHECK(feedback IN (-1,1)), UNIQUE(id,owner_id));
CREATE UNIQUE INDEX single_active_turn ON ai_runs(conversation_id) WHERE status='running';
CREATE INDEX conversation_runs ON ai_runs(conversation_id, created_at);
CREATE TABLE messages(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,run_id uuid NOT NULL REFERENCES ai_runs ON DELETE CASCADE,
 role text NOT NULL CHECK(role IN ('user','assistant')), body text NOT NULL, components jsonb NOT NULL DEFAULT '[]',
 created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(run_id,role));
CREATE TABLE ai_run_events(
 run_id uuid REFERENCES ai_runs ON DELETE CASCADE, seq int CHECK(seq>0), kind text NOT NULL, summary text NOT NULL,
 payload jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(run_id,seq));
CREATE TABLE pending_actions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),owner_id uuid NOT NULL,run_id uuid UNIQUE NOT NULL,
 FOREIGN KEY(run_id,owner_id) REFERENCES ai_runs(id,owner_id) ON DELETE CASCADE,
 args jsonb NOT NULL,expires_at timestamptz NOT NULL DEFAULT now()+interval '10 minutes',
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','cancelled')));
CREATE TABLE knowledge_chunks(
 id text PRIMARY KEY,topic_id text NOT NULL REFERENCES topics ON DELETE CASCADE,
 resource_id text REFERENCES resources ON DELETE CASCADE,section text NOT NULL,
 version int NOT NULL, body text NOT NULL, content_hash text NOT NULL, embedding real[], model text,
 UNIQUE(topic_id,section,content_hash));
CREATE INDEX chunk_topic ON knowledge_chunks(topic_id);
CREATE TABLE ai_usage(
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 run_id uuid UNIQUE REFERENCES ai_runs ON DELETE SET NULL,created_at timestamptz NOT NULL DEFAULT now(),
 input_tokens int NOT NULL DEFAULT 0,output_tokens int NOT NULL DEFAULT 0,embedding_tokens int NOT NULL DEFAULT 0,
 reserved int NOT NULL DEFAULT 0,estimate numeric NOT NULL DEFAULT 0,
 first_ms int,total_ms int,retrieval_ms int,tool_ms int,failed boolean NOT NULL DEFAULT false);
CREATE INDEX usage_day ON ai_usage(owner_id,created_at);;

UPDATE alembic_version SET version_num='0003' WHERE alembic_version.version_num = '0002';

-- Running upgrade 0003 -> 0004

CREATE TABLE lab_projects(id uuid PRIMARY KEY,owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 name text NOT NULL, snapshot jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
 CREATE INDEX lab_owner ON lab_projects(owner_id,created_at DESC);

UPDATE alembic_version SET version_num='0004' WHERE alembic_version.version_num = '0003';

-- Running upgrade 0004 -> 0005

CREATE TABLE study_plans(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
      snapshot jsonb NOT NULL, basis jsonb NOT NULL,
      deadline date NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
      saved_at timestamptz, confirm_key uuid);
    CREATE INDEX plans_owner ON study_plans(owner_id,saved_at DESC);
    CREATE TABLE exam_quizzes(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
      rubric jsonb NOT NULL, responses jsonb, result jsonb,
      created_at timestamptz NOT NULL DEFAULT now(), submitted_at timestamptz);
    CREATE INDEX quizzes_owner ON exam_quizzes(owner_id,submitted_at DESC);;

UPDATE alembic_version SET version_num='0005' WHERE alembic_version.version_num = '0004';

-- Running upgrade 0005 -> 0006

CREATE TABLE study_documents(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
      name text NOT NULL, pages integer NOT NULL, duration_ms integer NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now());
    CREATE INDEX documents_owner ON study_documents(owner_id, created_at DESC);
    CREATE TABLE study_document_pages(
      document_id uuid NOT NULL REFERENCES study_documents ON DELETE CASCADE,
      page integer NOT NULL, body text NOT NULL, PRIMARY KEY(document_id,page));;

UPDATE alembic_version SET version_num='0006' WHERE alembic_version.version_num = '0005';

-- Running upgrade 0006 -> 0007

CREATE TABLE live_sessions(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
      issued_at timestamptz NOT NULL DEFAULT now(), ended_at timestamptz);
      CREATE INDEX live_owner_time ON live_sessions(owner_id,issued_at DESC);;

UPDATE alembic_version SET version_num='0007' WHERE alembic_version.version_num = '0006';

-- Running upgrade 0007 -> 0008

CREATE TABLE viva_sessions(
       id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
       owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
       prompts jsonb NOT NULL, turns jsonb NOT NULL DEFAULT '[]',
       created_at timestamptz NOT NULL DEFAULT now());;

UPDATE alembic_version SET version_num='0008' WHERE alembic_version.version_num = '0007';

-- Running upgrade 0008 -> 0009

CREATE TABLE study_rooms(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
      title text NOT NULL, revision integer NOT NULL DEFAULT 0, board jsonb NOT NULL DEFAULT '[]',
      created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE study_room_members(
      room_id uuid NOT NULL REFERENCES study_rooms ON DELETE CASCADE,
      user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
      id uuid NOT NULL DEFAULT gen_random_uuid(), alias text NOT NULL, joined_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY(room_id,user_id), UNIQUE(room_id,id));
    CREATE INDEX room_member_user ON study_room_members(user_id);
    CREATE TABLE study_room_invites(
      digest text PRIMARY KEY, room_id uuid NOT NULL REFERENCES study_rooms ON DELETE CASCADE,
      expires_at timestamptz NOT NULL DEFAULT now()+interval '15 minutes');
    CREATE TABLE study_room_messages(
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, room_id uuid NOT NULL REFERENCES study_rooms ON DELETE CASCADE,
      alias text NOT NULL, body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
    CREATE INDEX room_messages_order ON study_room_messages(room_id,id DESC);;

UPDATE alembic_version SET version_num='0009' WHERE alembic_version.version_num = '0008';

-- Running upgrade 0009 -> 0010

CREATE TABLE study_room_calls(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        room_id uuid NOT NULL UNIQUE REFERENCES study_rooms ON DELETE CASCADE,
        caller uuid NOT NULL, recipient uuid NOT NULL,
        offer text NOT NULL, answer text,
        expires_at timestamptz NOT NULL DEFAULT now()+interval '15 minutes',
        FOREIGN KEY(room_id,caller) REFERENCES study_room_members(room_id,id) ON DELETE CASCADE,
        FOREIGN KEY(room_id,recipient) REFERENCES study_room_members(room_id,id) ON DELETE CASCADE,
        CHECK (caller <> recipient));;

UPDATE alembic_version SET version_num='0010' WHERE alembic_version.version_num = '0009';

-- Running upgrade 0010 -> 0011

CREATE TABLE personal_subjects(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
      title text NOT NULL, syllabus text NOT NULL, UNIQUE(owner_id,title));
    CREATE TABLE personal_sources(
      subject_id uuid REFERENCES personal_subjects ON DELETE CASCADE,
      document_id uuid REFERENCES study_documents ON DELETE CASCADE,
      kind text NOT NULL CHECK(kind IN ('theory','pyq')), paper_year int,
      PRIMARY KEY(subject_id,document_id));
    CREATE TABLE personal_practice(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), subject_id uuid NOT NULL REFERENCES personal_subjects ON DELETE CASCADE,
      topic text NOT NULL, prompt jsonb NOT NULL, answer text NOT NULL, correct bool,
      created_at timestamptz NOT NULL DEFAULT now(), answered_at timestamptz);
    CREATE INDEX personal_practice_subject ON personal_practice(subject_id,answered_at DESC);;

UPDATE alembic_version SET version_num='0011' WHERE alembic_version.version_num = '0010';

-- Running upgrade 0011 -> 0012

CREATE TABLE personal_paper_questions (
      subject_id uuid, document_id uuid, page integer,
      question text, marks integer CHECK (marks BETWEEN 1 AND 100),
      PRIMARY KEY(subject_id,document_id,page),
      FOREIGN KEY(subject_id,document_id) REFERENCES personal_sources ON DELETE CASCADE,
      FOREIGN KEY(document_id,page) REFERENCES study_document_pages ON DELETE CASCADE
    );

UPDATE personal_practice p SET prompt='{}', answer=''
      WHERE p.prompt ? 'source' AND NOT EXISTS (
        SELECT 1 FROM study_documents d
        WHERE d.id=(p.prompt->'source'->>'document_id')::uuid
      );

UPDATE alembic_version SET version_num='0012' WHERE alembic_version.version_num = '0011';

-- Running upgrade 0012 -> 0013

ALTER TABLE exam_quizzes
      ADD COLUMN expires_at timestamptz,
      ADD COLUMN draft_choices jsonb;
      CREATE UNIQUE INDEX one_active_timed_quiz_per_owner
      ON exam_quizzes(owner_id) WHERE expires_at IS NOT NULL AND result IS NULL;;

UPDATE alembic_version SET version_num='0013' WHERE alembic_version.version_num = '0012';

-- Running upgrade 0013 -> 0014

CREATE TABLE chat_webhooks(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 run_id uuid NOT NULL UNIQUE REFERENCES ai_runs ON DELETE CASCADE,
 event text NOT NULL CHECK(event IN ('run.completed','run.failed','run.cancelled')),
 created_at timestamptz NOT NULL DEFAULT now(),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','delivered','failed')),
 attempts smallint NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 next_attempt timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX due_chat_webhooks ON chat_webhooks(next_attempt) WHERE state='pending';;

UPDATE alembic_version SET version_num='0014' WHERE alembic_version.version_num = '0013';


-- Authored synthetic course data only.
INSERT INTO "institutions" ("id", "name") VALUES
('demo', 'Synthetic Institute');

INSERT INTO "courses" ("id", "institution_id", "scheme", "degree", "branch", "semester", "title", "version", "synthetic") VALUES
('eng', 'demo', 'Demo 1', 'BEng', 'Computing', 5, 'Engineering foundations', 1, true);

INSERT INTO "subjects" ("id", "course_id", "title", "description") VALUES
('AI101', 'eng', 'Artificial Intelligence', 'From intelligent agents to planning in a constrained world.'),
('DM101', 'eng', 'Discrete Mathematics', 'A short companion subject on sets and graphs.');

INSERT INTO "modules" ("id", "subject_id", "title", "position") VALUES
('01', 'AI101', 'Intelligent Agents', 1),
('02', 'AI101', 'Problem Solving', 2),
('03', 'AI101', 'Knowledge Representation', 3),
('04', 'AI101', 'First-Order Logic', 4),
('05', 'AI101', 'Classical Planning', 5),
('06', 'DM101', 'Sets and graphs', 6);

INSERT INTO "topics" ("id", "module_id", "title", "position", "definition", "example", "term", "diagram", "question", "choices", "answer") VALUES
('0101', '01', 'Agent architecture', 101, 'An agent observes its environment through sensors and acts through actuators. A policy maps observations to actions.', 'A robot reads a wall sensor, checks its policy and turns left.', 'Policy', '{Sensor,Policy,Actuator}', 'Which component changes the world?', '{Sensor,Actuator}', 1),
('0102', '01', 'PEAS', 102, 'Describe a task with a performance measure, environment, actuators and sensors.', 'For a taxi, safety measures performance. Roads form the environment, steering acts and cameras sense.', 'Performance measure', '{Road,Camera,Steering}', 'Where does a camera belong?', '{Sensors,Performance}', 0),
('0103', '01', 'Environment types', 103, 'An environment is partially observable when a percept omits information relevant to action.', 'A driver cannot see traffic behind a blind corner, even with perfect eyesight.', 'Observability', '{World,"Partial view",Decision}', 'Which hides relevant state?', '{"Open chessboard","Foggy road"}', 1),
('0201', '02', 'Breadth-first search (BFS)', 201, 'Breadth-first search explores by increasing depth. With equal edge costs the first shallowest goal has minimum cost.', 'From S, discover A and B. Visit both before visiting a child of A.', 'FIFO queue', '{S,"A, B","C, D"}', 'What leaves a FIFO queue first?', '{"Newest entry","Oldest entry"}', 1),
('0202', '02', 'Depth-first search (DFS)', 202, 'Depth-first search follows a branch before backtracking. The first solution need not be the shortest.', 'Explore S, A and its child C before returning to try B.', 'Stack', '{S,A,C}', 'What happens at a dead end?', '{Backtrack,"Always restart"}', 0),
('0203', '02', 'Uniform Cost Search', 203, 'Uniform cost search expands the lowest cumulative cost first. With positive step costs, test the goal when it leaves the priority queue.', 'A direct trip costs 8. Two legs costing 2 and 3 together cost 5, so the detour wins.', 'Path cost g', '{Start,"2 + 3",5}', 'Which path is expanded first?', '{"Cost 6","Cost 4"}', 1),
('0204', '02', 'A* search', 204, 'A* ranks candidates by f = g + h. The estimate h is admissible when it never exceeds the true remaining cost.', 'A path costs 4 so far and its estimate is 3. Its priority score is 7.', 'Heuristic', '{"g = 4","h = 3","f = 7"}', 'Which estimate never overstates a remaining cost of 5?', '{4,6}', 0),
('0301', '03', 'Propositional logic', 301, 'A proposition has a truth value. A conjunction is true only when both operands are true.', 'If P means sunny and Q means warm, a cold sunny day makes P AND Q false.', 'Conjunction', '{True,"AND False",False}', 'What is true AND true?', '{False,True}', 1),
('0302', '03', 'Knowledge bases', 302, 'A knowledge base stores assertions and rules. A consequence follows when the premises and rule justify it.', 'Given Rain and Rain implies Wet, infer Wet. Wet alone does not imply Rain.', 'Entailment', '{Rain,"Rain implies Wet",Wet}', 'Does Wet alone prove Rain here?', '{No,Yes}', 0),
('0401', '04', 'Predicates', 401, 'A predicate describes a property or relation whose arguments can be objects or variables.', 'Enrolled(Ari, AI) relates a student to a subject.', 'Arity', '{Ari,Enrolled,AI}', 'How many arguments does Enrolled take here?', '{One,Two}', 1),
('0402', '04', 'Quantifiers', 402, 'Universal quantification covers every object in a domain. Existential quantification requires a witness.', 'One red apple establishes that some apple is red. It cannot establish that all are red.', 'Witness', '{"One apple",Red,"Some red"}', 'Which needs only one witness?', '{Existential,Universal}', 0),
('0403', '04', 'Unification and inference', 403, 'Unification finds substitutions making expressions identical. A matching fact can then support a rule application.', 'Match Reads(x) with Reads(Ari). With Reads(x) implies Learns(x), conclude Learns(Ari).', 'Substitution', '{Reads(x),"x = Ari",Reads(Ari)}', 'Which value binds x?', '{Reads,Ari}', 1),
('0501', '05', 'States and goals', 501, 'A state describes the current world. A goal specifies conditions a successful final state must meet.', 'A parcel starts at the depot. Its goal is to be at the library.', 'Goal condition', '{Depot,Move,Library}', 'Which describes the goal?', '{"At depot","At library"}', 1),
('0502', '05', 'Actions and constraints', 502, 'An action requires preconditions and changes state through effects. Constraints restrict feasible actions.', 'Borrowing a book requires a valid card and makes the book checked out.', 'Precondition', '{"Valid card",Borrow,"Checked out"}', 'Which must hold before borrowing?', '{"Valid card","Checked out"}', 0),
('0503', '05', 'Classical planning', 503, 'A classical plan orders actions so that each is applicable and the final state satisfies the goal.', 'To read a library book at home, obtain a card, borrow the book and take it home.', 'Feasibility', '{"Get card",Borrow,"Take home"}', 'Which sequence respects the card requirement?', '{"Loan then card","Card then loan"}', 1),
('0601', '06', 'Sets and membership', 601, 'A set collects distinct elements. Repeating an element does not change its size.', 'The set containing 2, 2 and 3 has only two distinct members.', 'Cardinality', '{"2, 2, 3",Distinct,"2, 3"}', 'How many members are in {1,1}?', '{Two,One}', 1),
('0602', '06', 'Graph paths', 602, 'A graph has a set of vertices and a set of edges. A path links adjacent vertices.', 'With edges AB and BC, A to B to C uses two edges.', 'Vertex', '{A,B,C}', 'What is the length in edges?', '{Two,Three}', 0);

INSERT INTO "resources" ("id", "topic_id", "title", "body", "approved") VALUES
('r0101', '0101', 'Policy · recall card', 'Sketch the input and output of a thermostat.', true),
('r0102', '0102', 'Performance measure · recall card', 'Write a PEAS description for a vacuum cleaner.', true),
('r0103', '0103', 'Observability · recall card', 'Explain why observability differs from randomness.', true),
('r0201', '0201', 'FIFO queue · recall card', 'Draw two levels and label the frontier.', true),
('r0202', '0202', 'Stack · recall card', 'Draw a case where a deep path costs more.', true),
('r0203', '0203', 'Path cost g · recall card', 'Contrast number of edges with total cost.', true),
('r0204', '0204', 'Heuristic · recall card', 'Compare A* with uniform cost search when h is zero.', true),
('r0301', '0301', 'Conjunction · recall card', 'Make a four-row truth table for conjunction.', true),
('r0302', '0302', 'Entailment · recall card', 'Write a different rule that could also explain Wet.', true),
('r0401', '0401', 'Arity · recall card', 'Write a predicate for a prerequisite.', true),
('r0402', '0402', 'Witness · recall card', 'Negate the claim that every apple is red.', true),
('r0403', '0403', 'Substitution · recall card', 'Explain why Reads(Ari) cannot match Runs(x).', true),
('r0501', '0501', 'Goal condition · recall card', 'Name a state feature irrelevant to the parcel goal.', true),
('r0502', '0502', 'Precondition · recall card', 'Add a closing-time constraint.', true),
('r0503', '0503', 'Feasibility · recall card', 'Give a reason a feasible plan might still be costly.', true),
('r0601', '0601', 'Cardinality · recall card', 'List the union of {1,2} and {2,3}.', true),
('r0602', '0602', 'Vertex · recall card', 'Draw another path with three edges.', true);

INSERT INTO "topic_edges" ("source", "target") VALUES
('0101', '0102'),
('0101', '0201'),
('0101', '0301'),
('0102', '0103'),
('0201', '0202'),
('0201', '0203'),
('0203', '0204'),
('0301', '0302'),
('0302', '0401'),
('0401', '0402'),
('0401', '0501'),
('0402', '0403'),
('0501', '0502'),
('0502', '0503'),
('0601', '0602');

INSERT INTO "knowledge_chunks" ("id", "topic_id", "resource_id", "section", "version", "body", "content_hash") VALUES
('0037226508280cd0d9e1fc185e2747f772ddf46030409705eb3c3f1060238e2b', '0503', NULL, 'Terminology', 1, 'Artificial Intelligence / Classical Planning / Classical planning • Terminology
Feasibility', 'fcc8f961fd7f5ed662ec92aeea31ce647dcb72d510128663f0cf7576373c2394'),
('021483d1b6e1c7b33cbaffaf791b6d8c7cc98c5ce120a29e50c937fa58c007ed', '0602', NULL, 'Terminology', 1, 'Discrete Mathematics / Sets and graphs / Graph paths • Terminology
Vertex', 'd844636b17962e60f41e42c1a35252b6d663bcf735784ca506ff0c90f91bb8fa'),
('0627559daeb51bcc0f9b6cee6a3be2018dc1d8b8f1921ac636b81dc8ab4cde7f', '0203', NULL, 'Subject', 1, 'Artificial Intelligence / Problem Solving / Uniform Cost Search • Subject
From intelligent agents to planning in a constrained world.', 'd4834c0ae4eaac231cc1b0d7725011794fc1e762c9206fe2ab819fde7bb62a66'),
('0f07685c53a3fe991fac7f1b81b71ae66e05c9654d8427e2125c49df889d12bf', '0501', NULL, 'Definition', 1, 'Artificial Intelligence / Classical Planning / States and goals • Definition
A state describes the current world. A goal specifies conditions a successful final state must meet.', '63b894f8a5b819e739f74e14849e750ddd4dc08afd46d9c5b209fa3b2bdf57af'),
('0f82a97eeb92461df35e467085399fcf18ab458c5e77f7a3ae0a7e5c1f0417c1', '0102', NULL, 'Subject', 1, 'Artificial Intelligence / Intelligent Agents / PEAS • Subject
From intelligent agents to planning in a constrained world.', 'dc77c826fd492560f70fbe7ce96b8885b0690bcbd73703b78f5afc0b1a72d2ea'),
('1998ed5ab4846a8823bfb0350bde934b437ff342c9afb0f22635889496cdd09d', '0201', NULL, 'Subject', 1, 'Artificial Intelligence / Problem Solving / Breadth-first search (BFS) • Subject
From intelligent agents to planning in a constrained world.', 'ac35d87b7ebbbd2c2789d8af27a6b0518478bce2ed65d8ea0d4e900233bc0532'),
('1a027133e59f074b63602b09d4edfc73dd89ea3aba8ea30b0a9a763ca099501c', '0602', 'r0602', 'Vertex · recall card', 1, 'Discrete Mathematics / Sets and graphs / Graph paths • Vertex · recall card
Draw another path with three edges.', '77dfbe5d9530b02fb9e49a7e24e765931c0f2db01504fcc5dd871e8d212fc097'),
('1acb05acf12a45addc21ac4d86af743ffdce05f0dc2b2bc0afeb60e679f14caf', '0201', NULL, 'Definition', 1, 'Artificial Intelligence / Problem Solving / Breadth-first search (BFS) • Definition
Breadth-first search explores by increasing depth. With equal edge costs the first shallowest goal has minimum cost.', '2c2ff5ff36c12cd29bb3fba01f8ae66ac7bcb03c8b994ca8a10c14f3f137c9d1'),
('1b881e45269af2dca45de046586334049cda263ff54b0fbe24a116e57b7b34e1', '0503', 'r0503', 'Feasibility · recall card', 1, 'Artificial Intelligence / Classical Planning / Classical planning • Feasibility · recall card
Give a reason a feasible plan might still be costly.', 'ff8881933ed30c3c2abee364278b8cd25a5eb8e5a58d320084b400166f83819a'),
('1bc8f1e913c7672497f2b994dd25a820bccd3d542418d928d4b97ce025a78f9d', '0302', 'r0302', 'Entailment · recall card', 1, 'Artificial Intelligence / Knowledge Representation / Knowledge bases • Entailment · recall card
Write a different rule that could also explain Wet.', '48198359e35377dd2b52df3f189e0a059b7bb2e0a64c6e44000c76467c90ba42'),
('1cf4701caac08e4f2a5b90410eee1a9a04cb7bc0c3b8bad1562366a201a74e36', '0601', NULL, 'Definition', 1, 'Discrete Mathematics / Sets and graphs / Sets and membership • Definition
A set collects distinct elements. Repeating an element does not change its size.', 'b812a5b80fd5c93e4b71505e45e1414b7fb411d615e2c0afbf2e6bc24ad2ecad'),
('1fabb987936c73334385d55b88866315cece29e90ad3fe23162b8312f142404d', '0201', 'r0201', 'FIFO queue · recall card', 1, 'Artificial Intelligence / Problem Solving / Breadth-first search (BFS) • FIFO queue · recall card
Draw two levels and label the frontier.', '3d96022dddbd265c8a00ac2f23b33e3f9472c0cd76c961a93ce4b5162f3322f8'),
('2bc6ebb35ae884c311794e6bdbb7b708d98f78bbc6f4747403cf8fd69f292f19', '0602', NULL, 'Definition', 1, 'Discrete Mathematics / Sets and graphs / Graph paths • Definition
A graph has a set of vertices and a set of edges. A path links adjacent vertices.', 'fd1dabfb305052b40a5d86480ec240511788b799d962b3dc3cc3f9e6b072e8ce'),
('30a75b024d15af79d02443e9f35a73f26109bc29a2dd79a5953ecd259b1b0b93', '0203', NULL, 'Definition', 1, 'Artificial Intelligence / Problem Solving / Uniform Cost Search • Definition
Uniform cost search expands the lowest cumulative cost first. With positive step costs, test the goal when it leaves the priority queue.', 'c669939a62e34a4fdf6d3b43bb5c87dadd0ba2a246c4cdda9d9cd926d5ceee6e'),
('30c01db5aadea3e67059112961fd2ba849d6bc5940fe59e05d72811314a35520', '0102', NULL, 'Example', 1, 'Artificial Intelligence / Intelligent Agents / PEAS • Example
For a taxi, safety measures performance. Roads form the environment, steering acts and cameras sense.', 'b7e4f781fb8541b1337a75b3bf6c457281a4f0b899cb990eee27b2f9463ac298'),
('3211a4c8fb40a02c6e06b986760e0328b35832c5f1b63ac98b99365366e42008', '0402', NULL, 'Definition', 1, 'Artificial Intelligence / First-Order Logic / Quantifiers • Definition
Universal quantification covers every object in a domain. Existential quantification requires a witness.', 'c7d03467bb161fb6c938be861aa2641acfe51f7fcb53a5293803f6148785e6c1'),
('34893050d0b284f73245b579da4bf7b1a3340ca990ad486a3985b8e9bc59d739', '0401', NULL, 'Terminology', 1, 'Artificial Intelligence / First-Order Logic / Predicates • Terminology
Arity', 'fc8e610f0eb8a800b7fe088ce5dfe97edb14d606438f1eaa4f3716f3902098d8'),
('35434c4f00bb5dc5210fb92f87781eb1383a273f3a93ebbe15f78346cd00f8e9', '0204', 'r0204', 'Heuristic · recall card', 1, 'Artificial Intelligence / Problem Solving / A* search • Heuristic · recall card
Compare A* with uniform cost search when h is zero.', '51811be4be12391ba379606a0ed35ec57ee3887ce5cb5fdca228154c0047d945'),
('3af7dc1278a225e7c6f9f9630ff41d72e1c473e2173ba2866f31661b56c422f8', '0103', NULL, 'Definition', 1, 'Artificial Intelligence / Intelligent Agents / Environment types • Definition
An environment is partially observable when a percept omits information relevant to action.', '8e9693c6061fe6681f5a8ecbe68ab0e91cec2868d8cf16e9db8a852e1ad2a4fa'),
('3cd072b08d44161ea47bb1bcb03ea6c5baed22646134f5879b842cc1f133c200', '0403', NULL, 'Example', 1, 'Artificial Intelligence / First-Order Logic / Unification and inference • Example
Match Reads(x) with Reads(Ari). With Reads(x) implies Learns(x), conclude Learns(Ari).', 'dff675f35a2c35a728e2a749ac909d079cc82efd63b7f03c07a9e9e88754254d'),
('3d5892ecbcc0af76e442e14459ac2860da2dad17a5a4410b942b945b4774664f', '0102', NULL, 'Definition', 1, 'Artificial Intelligence / Intelligent Agents / PEAS • Definition
Describe a task with a performance measure, environment, actuators and sensors.', '93b63b843e540ca5e730ca8ee453dce70736511e33db1e4d4924af3b0c2e8c50'),
('40cea3f0cd6312bd0b94d313b071179b38aa267a357b878b791bd0260607c728', '0502', NULL, 'Terminology', 1, 'Artificial Intelligence / Classical Planning / Actions and constraints • Terminology
Precondition', 'ebc3afac4f38284957e780dfa5fa6d3a7d8cde6600d2c9535e74983625d27c5d'),
('41272c8d6fe2c399180270a1c4f2677eda8c24a810f46fd5031ffb84eff56d09', '0201', NULL, 'Terminology', 1, 'Artificial Intelligence / Problem Solving / Breadth-first search (BFS) • Terminology
FIFO queue', 'f0374b8531b223375bf8895131951257b874d5a2d29edd78addb1ea959240a95'),
('41c73b24b73c0845c7103a67826f9dc0bc2a4936a8ee36b16f069d62442f2dc9', '0403', NULL, 'Definition', 1, 'Artificial Intelligence / First-Order Logic / Unification and inference • Definition
Unification finds substitutions making expressions identical. A matching fact can then support a rule application.', '1b36573fb04fbac95bc65d26fe5c2a766559a9173c1467e1e289a3de6fbd46bd'),
('44ae48defe44c1ecf55383dd1f23438d53b7597cad76eea6c753d9eab60f3e36', '0302', NULL, 'Example', 1, 'Artificial Intelligence / Knowledge Representation / Knowledge bases • Example
Given Rain and Rain implies Wet, infer Wet. Wet alone does not imply Rain.', 'b78bc3e4e58e85e671412ead90d5da5b81b4cda56f51f58bfbf69d2342ce4ba2'),
('50f2949e1636aed6464e6c028776127d127647c2ec57869a7f0a93c332ecd237', '0401', NULL, 'Subject', 1, 'Artificial Intelligence / First-Order Logic / Predicates • Subject
From intelligent agents to planning in a constrained world.', '7ba84dfc16be36e5a0c3072e4961be3f23a00674da6205cd81a3662da3746a7a'),
('5470b8eb8ee4a2ad77ddad76fed3688ee40487ddca5fe86dc8ca68dd365c2490', '0301', NULL, 'Terminology', 1, 'Artificial Intelligence / Knowledge Representation / Propositional logic • Terminology
Conjunction', '47730900c8332bbe34ce189b71bd06d87362af29cc3e57e0ef1e5ce1c261d008'),
('572412f2fe597b5961670b3ed137ec377b5792b1a3c02f7156e2f38d2e463889', '0102', 'r0102', 'Performance measure · recall card', 1, 'Artificial Intelligence / Intelligent Agents / PEAS • Performance measure · recall card
Write a PEAS description for a vacuum cleaner.', '2dcd92dc0a662d9e569e089a7cb69aabfaf61759387dad7a7ccd364ebdb6fb20'),
('577aa700cd337d0d2a54ce9bea4f45f11c327ba228b513443bf05949461fbb99', '0202', NULL, 'Definition', 1, 'Artificial Intelligence / Problem Solving / Depth-first search (DFS) • Definition
Depth-first search follows a branch before backtracking. The first solution need not be the shortest.', '91290a0f9587543e2bd209e77cce888a5cd6650d824c07ccd8a1b04494495ac7'),
('598ba7ec2067d1ead0efbc9ee52a7090cff4f4fdd37d496c25878ca957f8bfd9', '0302', NULL, 'Terminology', 1, 'Artificial Intelligence / Knowledge Representation / Knowledge bases • Terminology
Entailment', '6026cba2075643281038d57921a54ade116a3a4a1ad7c9b3482632c1a463213d'),
('59f55de4bdded1d6b24bdaf602d6109258c885457650b068ec09ae12f4b7ef1d', '0501', 'r0501', 'Goal condition · recall card', 1, 'Artificial Intelligence / Classical Planning / States and goals • Goal condition · recall card
Name a state feature irrelevant to the parcel goal.', 'e09c0bd84e2f1d0e157fae25ba29c0b56cd904b392bc10c7c87a5ece8fcd7900'),
('5c552aa1ddc2b1588ceb15286cc70a2ea4efa41cfd1c513d816eef59ee05d341', '0401', NULL, 'Definition', 1, 'Artificial Intelligence / First-Order Logic / Predicates • Definition
A predicate describes a property or relation whose arguments can be objects or variables.', 'bdc0bc0ab560746d014269704fbb3754f0b757bdcda16a820c46556b19f7482b'),
('62c5e1c1bc73722fdf9f3192984198001aba8df5a908c1447650dd37b74135ff', '0203', 'r0203', 'Path cost g · recall card', 1, 'Artificial Intelligence / Problem Solving / Uniform Cost Search • Path cost g · recall card
Contrast number of edges with total cost.', '0728261b1a0bdd755518723db2120f5b40ac9d0e47f9448ad23bcdf6087cacd5'),
('639e902adf5425bd27b619d66475a0c05c4ac9457b7ec40f9263c43efa2916ae', '0101', 'r0101', 'Policy · recall card', 1, 'Artificial Intelligence / Intelligent Agents / Agent architecture • Policy · recall card
Sketch the input and output of a thermostat.', '54feb57aeecff599e6b3725aa3ce62f3e4245ba68f519ac98ed65b224550aa89'),
('6d964fd7f2b51d234069aebadff8150d3bcc68bf289df8ffbf91614e2f8b9caf', '0501', NULL, 'Example', 1, 'Artificial Intelligence / Classical Planning / States and goals • Example
A parcel starts at the depot. Its goal is to be at the library.', '03e8049d0143eb8d4d7367e9eb9b01b53c0185d11397fa3d5177e267a3b2d6d3'),
('6e58fdb070977f52e23608c826853b825d012d22d4a93365f591c48d840eeabd', '0502', NULL, 'Subject', 1, 'Artificial Intelligence / Classical Planning / Actions and constraints • Subject
From intelligent agents to planning in a constrained world.', '79e0901fb279b8814b0f27cbbe21ce8eef9a29c0d9a0e19ade3d87c7ae88017e'),
('70f14573fc6bd0d83c37f44dad5887aecbaa12bdce54f0352452b00d58c2e74a', '0101', NULL, 'Definition', 1, 'Artificial Intelligence / Intelligent Agents / Agent architecture • Definition
An agent observes its environment through sensors and acts through actuators. A policy maps observations to actions.', 'fed71a2ed4593a36d26f328810cd7a0e92adfaad0685d440e0f84629cf4b716d'),
('72f8169b8be8c2e07e5232bf84303b20d38422c3a5c67da63ffa4554c4b5dfd1', '0202', NULL, 'Terminology', 1, 'Artificial Intelligence / Problem Solving / Depth-first search (DFS) • Terminology
Stack', 'cadf18848704f99ad79925fdec46e3116604f52816a0e52b35a7d0efd81f8688'),
('75c310d5f65bba5547d4cc26596d42282ce84a230ebfc012d79b5df3aaf11415', '0102', NULL, 'Terminology', 1, 'Artificial Intelligence / Intelligent Agents / PEAS • Terminology
Performance measure', '7355331ea00c7a0ad65988dc5a870abdd921e3f42586f350672080e9e0730575'),
('7b8d98a5cea6fd8514caba04dfe3107c0ac2f826127ffd17dc334baf9e1a5aa0', '0203', NULL, 'Example', 1, 'Artificial Intelligence / Problem Solving / Uniform Cost Search • Example
A direct trip costs 8. Two legs costing 2 and 3 together cost 5, so the detour wins.', '20b4ae60bdf62bffc81eb945970d9bd46afe930424c137db8d12219a7e450c6b'),
('7bb02c26298d810cdaad9c281b74224d59250630812aaa969a38d9c0f76244cf', '0402', 'r0402', 'Witness · recall card', 1, 'Artificial Intelligence / First-Order Logic / Quantifiers • Witness · recall card
Negate the claim that every apple is red.', '4429950287db431ffaa758df46fc78b154701052caafed25a8f86c5fafa751f9'),
('7c106601db041585fff19f5e0ed7230eb62708c45354cb91e2906e0d08d12779', '0501', NULL, 'Terminology', 1, 'Artificial Intelligence / Classical Planning / States and goals • Terminology
Goal condition', 'ad906f87d94d0634976cfadc55f351dd79ebc5272f055737968b225925da99df'),
('7d1618f061cebd4fd3ca3313e23bb928c4e5240e6ba933e1c37aaea63aa2b683', '0301', 'r0301', 'Conjunction · recall card', 1, 'Artificial Intelligence / Knowledge Representation / Propositional logic • Conjunction · recall card
Make a four-row truth table for conjunction.', 'acae9ac3c54f92e9129f33a562675b05c69805e41171b533d528b02d72bfc47f'),
('7ff5e2bffe200a117486461a94577e31242a14d3bad0ba9b614f30f7929442f6', '0202', 'r0202', 'Stack · recall card', 1, 'Artificial Intelligence / Problem Solving / Depth-first search (DFS) • Stack · recall card
Draw a case where a deep path costs more.', '9829a285bff520ddd81c67e0e71b24a87863d4b2b78e6842d4df290f5e0853a3'),
('8312420ec65ba6cb8ba374fc7fafb259fe52ccf586be5b7535dca0d53d7bdd7c', '0402', NULL, 'Subject', 1, 'Artificial Intelligence / First-Order Logic / Quantifiers • Subject
From intelligent agents to planning in a constrained world.', '332c93f7649f00ebe651d6520f097f7b96e72b8723b58b9c7aafd2284fa84af5'),
('840de106ffafbd4f36eb7ee250eb4f9b4fa023ed94f3ad5c65a06826728d0186', '0403', NULL, 'Subject', 1, 'Artificial Intelligence / First-Order Logic / Unification and inference • Subject
From intelligent agents to planning in a constrained world.', '517dd10ca7c5a4f5452fe6a3932ee40fde6046fd50fe6de20a98fa13faf03123'),
('9232030ee7832594463c88001d89c5942d505f115a0f0627c36fc8c71b894009', '0301', NULL, 'Subject', 1, 'Artificial Intelligence / Knowledge Representation / Propositional logic • Subject
From intelligent agents to planning in a constrained world.', '820328630f6d4def351193c8d03ddd2e821d4ecc1df78c49eb1b5b6c98b5cd10'),
('9466cd7378cdd51ffd1e67133c62f746066b980445a1b9cf40f577db7bd1047f', '0101', NULL, 'Terminology', 1, 'Artificial Intelligence / Intelligent Agents / Agent architecture • Terminology
Policy', '1936bd25896d67419973e8ab3d9274bbcafc02d1915b4962052b9d975aa784fc'),
('957244b2e7bc38458cb97070ff58f28e0fd43efa43cb7212a06a85c814a2392d', '0502', NULL, 'Example', 1, 'Artificial Intelligence / Classical Planning / Actions and constraints • Example
Borrowing a book requires a valid card and makes the book checked out.', '2d8d5b09084db2361c93cbc00f36d238e9ae6f64f3df73b4bfc9e41aaea2b1bc'),
('982c0095779a34ee65c9e2a7e1d26bd8070b33a07ef3f6e7d112679f89ca3456', '0202', NULL, 'Subject', 1, 'Artificial Intelligence / Problem Solving / Depth-first search (DFS) • Subject
From intelligent agents to planning in a constrained world.', '1067188f4b523792129ccb63573a86d68ceb89fdaedf3a3c0db8f0cf8f4557f9'),
('9858734cbefed36ab8472a43ecdada7b2df5636d6fb64a8b8b0973d1b7cbe876', '0101', NULL, 'Example', 1, 'Artificial Intelligence / Intelligent Agents / Agent architecture • Example
A robot reads a wall sensor, checks its policy and turns left.', '5323a437bdb10b184f2e7929e03ed7f4c6acd7ab1f5a05e0ddec17695ed9e063'),
('9d218224296daa21477888a2341445d8ee7dcd4dd18fd8d2aa77c2fdce17939d', '0202', NULL, 'Example', 1, 'Artificial Intelligence / Problem Solving / Depth-first search (DFS) • Example
Explore S, A and its child C before returning to try B.', '9873ae44bf21ab5873dcf580363d8b42ee66965e059b92828f9a5385d70af2ce'),
('9ef051cb8ba57d0308b94877fbac98a1084c653e001b0674f2d77369fd7f8a4d', '0403', NULL, 'Terminology', 1, 'Artificial Intelligence / First-Order Logic / Unification and inference • Terminology
Substitution', '188adc59b9b17d20d102d01b90125865065fb65d2d42715c588778ec871a91e5'),
('a0be15f80fe824d70d4a2e38c61af05ab52f9246db0f6735d04b36cbc67e0b14', '0204', NULL, 'Definition', 1, 'Artificial Intelligence / Problem Solving / A* search • Definition
A* ranks candidates by f = g + h. The estimate h is admissible when it never exceeds the true remaining cost.', 'cbedb7cd828bade1891d4bd77ce43f983445a552eedd527210840ad80aa87e64'),
('a2d9a1faa74a855d8381bfc27b0a0c12cb0c648619ac6c104c43ec5cb01b0932', '0503', NULL, 'Example', 1, 'Artificial Intelligence / Classical Planning / Classical planning • Example
To read a library book at home, obtain a card, borrow the book and take it home.', 'c00fd08d9be492a4e6cc26fc1dd99df4f5d824c7d617f1f6d9e62cc906640884'),
('a4856ffe579a0d3578027e23d97d317fb20d0b76987d905ccd3789e50d291ec8', '0401', 'r0401', 'Arity · recall card', 1, 'Artificial Intelligence / First-Order Logic / Predicates • Arity · recall card
Write a predicate for a prerequisite.', '23d75b31a7bc549788d0fbacedb7522bfe8e77fd4be9fd9e8529afbedbb9aef2'),
('a5807d88131794cc6e0435258ae4cfcb5da40fc0b96acaa026ab9428cdaea6f3', '0402', NULL, 'Example', 1, 'Artificial Intelligence / First-Order Logic / Quantifiers • Example
One red apple establishes that some apple is red. It cannot establish that all are red.', 'fdd5181c15d2608f624032e0daaf665e69917c14bc961bb3b88dc9d81ba0ba2f'),
('a5a8b798ad48c39e8ce561c90f07eddc2651e64261b989643c59ea32aed672cf', '0204', NULL, 'Example', 1, 'Artificial Intelligence / Problem Solving / A* search • Example
A path costs 4 so far and its estimate is 3. Its priority score is 7.', 'a9e91845e723ab7a4b749e10c59559e701833e5ba8d30ddd886b327126c252a5'),
('a700183f2cb97cdc14baa9206e331a11798dc6d5764d112e11beb22e25a2cd5e', '0502', NULL, 'Definition', 1, 'Artificial Intelligence / Classical Planning / Actions and constraints • Definition
An action requires preconditions and changes state through effects. Constraints restrict feasible actions.', 'dce957133adddef8a5370982a517dbe1e19e61d050e2161cdccd927fadb922ef'),
('a7d41bf4d73e0570053ae0c1b6619d6e66178273571cd2919ea40ba2ce4c6b53', '0501', NULL, 'Subject', 1, 'Artificial Intelligence / Classical Planning / States and goals • Subject
From intelligent agents to planning in a constrained world.', '8799f5a6fc9d823394f52c46e54d0a860f481e6e04de5c553a98bd3e23e52761'),
('ab568a7468db0c8d8fb07dfdd2bd2ebc6f4562f7e86f31235a2d698d4628ae83', '0204', NULL, 'Subject', 1, 'Artificial Intelligence / Problem Solving / A* search • Subject
From intelligent agents to planning in a constrained world.', '6e691ee23ce1c8c6b878839477fbbc5a8f5bfafd8fede9d2749644e48f1c24eb'),
('aeb00cf5f3cbac5b40d49dce4aa482013093cbbbd6a3c747d323f3d23e84d8a9', '0602', NULL, 'Example', 1, 'Discrete Mathematics / Sets and graphs / Graph paths • Example
With edges AB and BC, A to B to C uses two edges.', '3df2775cafc7e6ba962c71bdd9f7d263cb6721602a4b57cb700d466528bec603'),
('affc2a365c41895abae6726c9f407c91f9d2d7c5626af33027d85f77eeff67be', '0301', NULL, 'Example', 1, 'Artificial Intelligence / Knowledge Representation / Propositional logic • Example
If P means sunny and Q means warm, a cold sunny day makes P AND Q false.', '6fc43c7d51adcb0f94a0b6efb97aa45edfcfcd3ffc50764fac07842ff535e8bb'),
('b76a5295a0779ba0db18bf7e328095977dd8ad41c32b56d56df63d84b901c24c', '0204', NULL, 'Terminology', 1, 'Artificial Intelligence / Problem Solving / A* search • Terminology
Heuristic', 'ef59be56b5f075bb069733ab8dc413779d6dac578b00579eeda7dae9b0df7791'),
('bb2c1cbd648c9ca13e1d55fd73b01facb7562b4668e0f217721187169f16fac1', '0403', 'r0403', 'Substitution · recall card', 1, 'Artificial Intelligence / First-Order Logic / Unification and inference • Substitution · recall card
Explain why Reads(Ari) cannot match Runs(x).', 'b3d33a89a053af10bdce0811554a1b7716317fae39af7c8222ec2d4662c7180a'),
('bf2f576161188b93c014f61c12a74e8f7b93b767cac0dc4f17603008d102bbc3', '0101', NULL, 'Subject', 1, 'Artificial Intelligence / Intelligent Agents / Agent architecture • Subject
From intelligent agents to planning in a constrained world.', '4a30945039cbba11fe033b14bb1fdc7958470a799ed2c08af04fb93dc2ac3e1d'),
('c0b8769e9c5750b783aaf2b6004f4430fa98682ed2daa9e3d2a1536c1732cd04', '0302', NULL, 'Definition', 1, 'Artificial Intelligence / Knowledge Representation / Knowledge bases • Definition
A knowledge base stores assertions and rules. A consequence follows when the premises and rule justify it.', 'a842e9b1a6e05f13ff1644b4b9a789e4d5f6dc39578ecd160e6321521f6e73ff'),
('c82daa026d4a419369362e35717180ff874e85cca533fbc87431a95af6c7950c', '0203', NULL, 'Terminology', 1, 'Artificial Intelligence / Problem Solving / Uniform Cost Search • Terminology
Path cost g', '3ec84953cdd3bcc7f0dc81d51764576e4e6b1dc1dce63e487e437335a26662c0'),
('d492fdce43e7d02567f2701e0bca7a47a5a2f82fdf98ba04a53575b31ddf2528', '0602', NULL, 'Subject', 1, 'Discrete Mathematics / Sets and graphs / Graph paths • Subject
A short companion subject on sets and graphs.', 'f724af40d8441fade2520de658214b3ac478e5afac61c89598ce632bd81f014a'),
('d94d31d5f6093b413e3fe5bb27f6ceb1f5c4ee9025bc4dc37d98e55d5dea0403', '0601', NULL, 'Subject', 1, 'Discrete Mathematics / Sets and graphs / Sets and membership • Subject
A short companion subject on sets and graphs.', '9d3ee3fdc460a30f2db7ff793d7d8a8655521f3bbf5ae68ddf03e44e6d785ff0'),
('da8979d35fe337b9f12000f91499ab913ed2af279c539ff24c09512530db36f3', '0103', 'r0103', 'Observability · recall card', 1, 'Artificial Intelligence / Intelligent Agents / Environment types • Observability · recall card
Explain why observability differs from randomness.', 'f6a57dd056bc9ad102f3e5ab15a284ef2abdf7b3a5c1fdc111b702d7cb171f1e'),
('de28e2475c803bba2b8f34bd0ef140a3f62e90442f5c92977b6d504c57edabb2', '0103', NULL, 'Example', 1, 'Artificial Intelligence / Intelligent Agents / Environment types • Example
A driver cannot see traffic behind a blind corner, even with perfect eyesight.', 'e870e09ba1e8c472d548c2c885a2725fed846e5115bbd4cf8c36b3c57d2755d5'),
('df2f3269bcadbe98bc0613e90428d0dacd812bd6616e55d9f1a3bc59b3101ecc', '0301', NULL, 'Definition', 1, 'Artificial Intelligence / Knowledge Representation / Propositional logic • Definition
A proposition has a truth value. A conjunction is true only when both operands are true.', 'd5978ba42d694a4bae010d4494bf93e7a508452334e20fa83ef88040d6399f68'),
('e1bf4dd132e611210debcb09480039c6db922d85c438b8eb350c2abed7b8c988', '0601', NULL, 'Terminology', 1, 'Discrete Mathematics / Sets and graphs / Sets and membership • Terminology
Cardinality', 'e2e72332b2b2127c866bd62f4e29d72d2f3b53906bc0272e074d46bda6974d2a'),
('e2002e56df5d885c4ade7b98b14b0f50925eea96a7fb5d7d3afc0de9bf0497d5', '0201', NULL, 'Example', 1, 'Artificial Intelligence / Problem Solving / Breadth-first search (BFS) • Example
From S, discover A and B. Visit both before visiting a child of A.', '9900ccaa69c3a0687db86ae0f4618e817ef1a260764572d4495e5f9e40d3bd58'),
('e352051cb35fcaaf7a97a89358fe76332d2238dd261c1bbcdec8af01ad703674', '0302', NULL, 'Subject', 1, 'Artificial Intelligence / Knowledge Representation / Knowledge bases • Subject
From intelligent agents to planning in a constrained world.', 'a8d080a3b37a6bcaaa9b13fe12a4f789bc0c119ec69347638b15e682b953aeec'),
('e3c7fe735995adfdb8ff49421200cab1a61d530965305ba83b8da116ccc4f236', '0103', NULL, 'Subject', 1, 'Artificial Intelligence / Intelligent Agents / Environment types • Subject
From intelligent agents to planning in a constrained world.', 'a40ba3aab5643fe87556d00ee45e977192abd096f3bf81b12414691decf08531'),
('e8d5a7616487ab723010559321e56521c0e28565516828482fbc2f40d4f79feb', '0503', NULL, 'Definition', 1, 'Artificial Intelligence / Classical Planning / Classical planning • Definition
A classical plan orders actions so that each is applicable and the final state satisfies the goal.', '573745abce79d4ff43908d04cf8bfd5d3727de567fe09db570fa7af15477c5cc'),
('eaaf99f6a4d997feaae5b05437968e9fb20d2da61f2ba2e909c9bd2ac5ebd6f0', '0103', NULL, 'Terminology', 1, 'Artificial Intelligence / Intelligent Agents / Environment types • Terminology
Observability', 'c01103347704d4dcb42b5db2221772fe63989a219d4959646ace5eeb5539e2fc'),
('eb68334e449579aa1bb7fa937fb1f1ee2b2e782d044c3134199cba79e507a836', '0601', NULL, 'Example', 1, 'Discrete Mathematics / Sets and graphs / Sets and membership • Example
The set containing 2, 2 and 3 has only two distinct members.', '1ed52c2cf905242528ad73ed0efdb3e476698eeb4da4fb094296ce8d14fdc2ba'),
('f0cbadc2a060eecab19549ea6b6298fa6fd3d53c5229065e08dfdb684918f33a', '0402', NULL, 'Terminology', 1, 'Artificial Intelligence / First-Order Logic / Quantifiers • Terminology
Witness', '72620beff52cdf3b408125af73c6dc091ee759f0e58bcbaa6913abfe69bdb43a'),
('f4db000bd1a864edd79d3d5b92887e53c96fd95a83cd8f635d6ff6e07fad497f', '0601', 'r0601', 'Cardinality · recall card', 1, 'Discrete Mathematics / Sets and graphs / Sets and membership • Cardinality · recall card
List the union of {1,2} and {2,3}.', '061c87f7d9b2d3ed6fa098b6f9b55424b65a6d1c4155a90686d8c2ea7cfb8097'),
('f74db734bb3d73ff6ea0147f95cf0e639bbffd6df2d5dee2c58c4c18461ad983', '0502', 'r0502', 'Precondition · recall card', 1, 'Artificial Intelligence / Classical Planning / Actions and constraints • Precondition · recall card
Add a closing-time constraint.', 'abc9ed08c418ce3eeb79a79b8c192df42a4c4ecb64f186f5ca23715aa89b895e'),
('fa8ab5f946773ed489965c786463f32ee900e7be11d1cbe496ba6b80dd579c3b', '0401', NULL, 'Example', 1, 'Artificial Intelligence / First-Order Logic / Predicates • Example
Enrolled(Ari, AI) relates a student to a subject.', '870ed771d505f0590578c83ff3a74db636c81673c981ec4dad1e083acbd3ab57'),
('fe3b015dae02b6a76290327619dbeb9b263b7cb41808779969668c434ce01e59', '0503', NULL, 'Subject', 1, 'Artificial Intelligence / Classical Planning / Classical planning • Subject
From intelligent agents to planning in a constrained world.', '82f0007a630b10163a6c0d65bafa3b150a7c041020edebdee8453c9497c82a9d');

DO $verify$
BEGIN
  IF (SELECT version_num FROM alembic_version) <> '0014'
    OR (SELECT count(*) FROM topics) <> 17
    OR (SELECT count(*) FROM knowledge_chunks) <> 85
    OR (SELECT count(*) FROM users) <> 0 THEN
    RAISE EXCEPTION 'Synthetic staging verification failed';
  END IF;
END
$verify$;

COMMIT;
