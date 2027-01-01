"""Independent bounded general-tutoring request reservations."""

from alembic import op

revision = "0016"
down_revision = "0015"


def upgrade() -> None:
    op.execute("""
CREATE TABLE groq_free_tutor_attempts (
  request_id uuid PRIMARY KEY,
  owner_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX groq_free_tutor_global ON groq_free_tutor_attempts(created_at);
CREATE INDEX groq_free_tutor_owner ON groq_free_tutor_attempts(owner_id,created_at);
""")


def downgrade() -> None:
    op.execute("DROP TABLE groq_free_tutor_attempts")
