from alembic import op

revision = "0012"
down_revision = "0011"


def upgrade() -> None:
    op.execute("""CREATE TABLE personal_paper_questions (
      subject_id uuid, document_id uuid, page integer,
      question text, marks integer CHECK (marks BETWEEN 1 AND 100),
      PRIMARY KEY(subject_id,document_id,page),
      FOREIGN KEY(subject_id,document_id) REFERENCES personal_sources ON DELETE CASCADE,
      FOREIGN KEY(document_id,page) REFERENCES study_document_pages ON DELETE CASCADE
    )""")
    op.execute("""UPDATE personal_practice p SET prompt='{}', answer=''
      WHERE p.prompt ? 'source' AND NOT EXISTS (
        SELECT 1 FROM study_documents d
        WHERE d.id=(p.prompt->'source'->>'document_id')::uuid
      )""")


def downgrade() -> None:
    op.execute("DROP TABLE personal_paper_questions")
