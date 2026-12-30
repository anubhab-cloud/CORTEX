"""Optional external identity and email ownership verification."""

from alembic import op

revision = "0015"
down_revision = "0014"


def upgrade() -> None:
    op.execute("""
ALTER TABLE users ADD COLUMN email_verified_at timestamptz;
ALTER TABLE users ADD COLUMN google_subject text UNIQUE;
CREATE TABLE auth_google_flows (
 state_digest text PRIMARY KEY, browser_digest text NOT NULL,
 verifier text NOT NULL, nonce text NOT NULL,
 expires_at timestamptz NOT NULL
);
CREATE INDEX auth_google_expiry ON auth_google_flows(expires_at);
CREATE TABLE auth_email_challenges (
 owner_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
 token_digest text NOT NULL UNIQUE, created_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL
);
CREATE TABLE auth_email_attempts (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_email_attempts_time ON auth_email_attempts(created_at);
CREATE INDEX auth_email_attempts_owner ON auth_email_attempts(owner_id, created_at);
""")


def downgrade() -> None:
    # Losing the Google identity would permanently strand Google-only accounts.
    # Refuse to discard identity data, and roll back application code instead.
    op.execute("""
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM users WHERE google_subject IS NOT NULL OR email_verified_at IS NOT NULL)
 THEN RAISE EXCEPTION 'Authentication identities exist; retain revision 0015';
 END IF;
END $$;
DROP TABLE auth_email_attempts, auth_email_challenges, auth_google_flows;
ALTER TABLE users DROP COLUMN google_subject, DROP COLUMN email_verified_at;
""")
