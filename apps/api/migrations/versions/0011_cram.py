from alembic import op

revision = "0011"
down_revision = "0010"


def upgrade() -> None:
    op.execute("""CREATE TABLE personal_subjects(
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
    CREATE INDEX personal_practice_subject ON personal_practice(subject_id,answered_at DESC);""")


def downgrade() -> None:
    op.execute("DROP TABLE personal_practice, personal_sources, personal_subjects")
