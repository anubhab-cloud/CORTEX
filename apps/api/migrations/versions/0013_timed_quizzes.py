"""Persist timed quiz deadlines and draft answers without changing old quizzes."""

from alembic import op

revision = "0013"
down_revision = "0012"


def upgrade() -> None:
    op.execute("""ALTER TABLE exam_quizzes
      ADD COLUMN expires_at timestamptz,
      ADD COLUMN draft_choices jsonb;
      CREATE UNIQUE INDEX one_active_timed_quiz_per_owner
      ON exam_quizzes(owner_id) WHERE expires_at IS NOT NULL AND result IS NULL;""")


def downgrade() -> None:
    op.execute("""DROP INDEX one_active_timed_quiz_per_owner;
      ALTER TABLE exam_quizzes DROP COLUMN draft_choices, DROP COLUMN expires_at;""")
