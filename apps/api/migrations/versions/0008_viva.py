from alembic import op

revision = "0008"
down_revision = "0007"


def upgrade() -> None:
    op.execute("""CREATE TABLE viva_sessions(
       id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
       owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
       prompts jsonb NOT NULL, turns jsonb NOT NULL DEFAULT '[]',
       created_at timestamptz NOT NULL DEFAULT now());""")


def downgrade() -> None:
    op.execute("DROP TABLE viva_sessions")
