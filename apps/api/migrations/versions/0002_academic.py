"""Student identity, curriculum and private workspace."""

from alembic import op

revision = "0002"
down_revision = "0001"


def upgrade() -> None:
    op.execute("""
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
 created_at timestamptz DEFAULT now(), updated_at timestamptz DEFAULT now(), UNIQUE(owner_id,topic_id));
""")


def downgrade() -> None:
    op.execute("""DROP TABLE notes,revision_items,bookmarks,progress,activity_events,enrollments,
 resources,topic_edges,topics,modules,subjects,courses,institutions,user_settings,profiles,sessions,users""")
