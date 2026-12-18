from alembic import op

revision = "0007"
down_revision = "0006"

def upgrade() -> None:
    op.execute("""CREATE TABLE live_sessions(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
      issued_at timestamptz NOT NULL DEFAULT now(), ended_at timestamptz);
      CREATE INDEX live_owner_time ON live_sessions(owner_id,issued_at DESC);""")

def downgrade() -> None:
    op.execute("DROP TABLE live_sessions")
