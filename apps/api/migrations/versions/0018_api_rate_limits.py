"""Durable, bounded API request counters shared by serverless instances."""

from alembic import op

revision = "0018"
down_revision = "0017"


def upgrade() -> None:
    op.execute("""
CREATE TABLE api_rate_limits (
  bucket text NOT NULL,
  window_start bigint NOT NULL,
  hits integer NOT NULL CHECK (hits > 0),
  expires_at timestamptz NOT NULL,
  PRIMARY KEY (bucket, window_start)
);
CREATE INDEX api_rate_limits_expiry ON api_rate_limits(expires_at);
""")


def downgrade() -> None:
    op.execute("DROP TABLE api_rate_limits")
