"""Optional password reset grants and durable throttling."""

from alembic import op

revision = "0017"
down_revision = "0016"


def upgrade() -> None:
    op.execute("""
CREATE TABLE auth_reset_challenges (
 owner_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
 token_digest text NOT NULL UNIQUE,
 credential_digest text NOT NULL,
 expires_at timestamptz NOT NULL
);
CREATE INDEX auth_reset_expiry ON auth_reset_challenges(expires_at);
CREATE TABLE auth_reset_attempts (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 kind text NOT NULL CHECK(kind IN ('request','confirm')),
 subject_digest text NOT NULL,
 ip_digest text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_reset_attempts_time ON auth_reset_attempts(created_at);
CREATE INDEX auth_reset_attempts_subject ON auth_reset_attempts(kind,subject_digest,created_at);
CREATE INDEX auth_reset_attempts_ip ON auth_reset_attempts(kind,ip_digest,created_at);
""")


def downgrade() -> None:
    op.execute("DROP TABLE auth_reset_attempts, auth_reset_challenges")
