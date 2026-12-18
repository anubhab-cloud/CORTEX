from alembic import op

revision = "0009"
down_revision = "0008"


def upgrade() -> None:
    op.execute("""CREATE TABLE study_rooms(
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
      title text NOT NULL, revision integer NOT NULL DEFAULT 0, board jsonb NOT NULL DEFAULT '[]',
      created_at timestamptz NOT NULL DEFAULT now());
    CREATE TABLE study_room_members(
      room_id uuid NOT NULL REFERENCES study_rooms ON DELETE CASCADE,
      user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
      id uuid NOT NULL DEFAULT gen_random_uuid(), alias text NOT NULL, joined_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY(room_id,user_id), UNIQUE(room_id,id));
    CREATE INDEX room_member_user ON study_room_members(user_id);
    CREATE TABLE study_room_invites(
      digest text PRIMARY KEY, room_id uuid NOT NULL REFERENCES study_rooms ON DELETE CASCADE,
      expires_at timestamptz NOT NULL DEFAULT now()+interval '15 minutes');
    CREATE TABLE study_room_messages(
      id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, room_id uuid NOT NULL REFERENCES study_rooms ON DELETE CASCADE,
      alias text NOT NULL, body text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
    CREATE INDEX room_messages_order ON study_room_messages(room_id,id DESC);""")


def downgrade() -> None:
    op.execute(
        "DROP TABLE study_room_messages, study_room_invites, study_room_members, study_rooms"
    )
