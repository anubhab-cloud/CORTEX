from alembic import op

revision = "0006"
down_revision = "0005"


def upgrade() -> None:
    op.execute("""CREATE TABLE study_documents(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
      name text NOT NULL, pages integer NOT NULL, duration_ms integer NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now());
    CREATE INDEX documents_owner ON study_documents(owner_id, created_at DESC);
    CREATE TABLE study_document_pages(
      document_id uuid NOT NULL REFERENCES study_documents ON DELETE CASCADE,
      page integer NOT NULL, body text NOT NULL, PRIMARY KEY(document_id,page));""")


def downgrade() -> None:
    op.execute("DROP TABLE study_document_pages, study_documents")
