from alembic import op
revision="0004"
down_revision="0003"
def upgrade()->None:
 op.execute("""CREATE TABLE lab_projects(id uuid PRIMARY KEY,owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 name text NOT NULL, snapshot jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now());
 CREATE INDEX lab_owner ON lab_projects(owner_id,created_at DESC)""")
def downgrade()->None:op.execute("DROP TABLE lab_projects")
