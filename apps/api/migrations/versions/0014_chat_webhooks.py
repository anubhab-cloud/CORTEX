"""Durable, minimal chat lifecycle delivery queue; opt-in only."""

from alembic import op

revision = "0014"
down_revision = "0013"


def upgrade() -> None:
    op.execute("""
CREATE TABLE chat_webhooks(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 run_id uuid NOT NULL UNIQUE REFERENCES ai_runs ON DELETE CASCADE,
 event text NOT NULL CHECK(event IN ('run.completed','run.failed','run.cancelled')),
 created_at timestamptz NOT NULL DEFAULT now(),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','delivered','failed')),
 attempts smallint NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),
 next_attempt timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX due_chat_webhooks ON chat_webhooks(next_attempt) WHERE state='pending';
""")


def downgrade() -> None:
    op.execute("DROP TABLE chat_webhooks")
