"""Owner-bound conversations, immutable event order and scoped course evidence."""

from alembic import op

revision = "0003"
down_revision = "0002"


def upgrade() -> None:
    op.execute("""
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
CREATE INDEX usage_day ON ai_usage(owner_id,created_at);
""")


def downgrade() -> None:
    op.execute(
        "DROP TABLE ai_usage, knowledge_chunks, pending_actions, ai_run_events, messages, ai_runs, conversations"
    )
