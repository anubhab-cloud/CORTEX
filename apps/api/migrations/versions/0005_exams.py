from alembic import op

revision = "0005"
down_revision = "0004"


def upgrade() -> None:
    op.execute("""CREATE TABLE study_plans(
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
    CREATE INDEX quizzes_owner ON exam_quizzes(owner_id,submitted_at DESC);""")


def downgrade() -> None:
    op.execute("DROP TABLE exam_quizzes, study_plans")
