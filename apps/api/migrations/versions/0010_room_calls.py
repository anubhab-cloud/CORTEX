from alembic import op

revision = "0010"
down_revision = "0009"


def upgrade() -> None:
    op.execute("""CREATE TABLE study_room_calls(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        room_id uuid NOT NULL UNIQUE REFERENCES study_rooms ON DELETE CASCADE,
        caller uuid NOT NULL, recipient uuid NOT NULL,
        offer text NOT NULL, answer text,
        expires_at timestamptz NOT NULL DEFAULT now()+interval '15 minutes',
        FOREIGN KEY(room_id,caller) REFERENCES study_room_members(room_id,id) ON DELETE CASCADE,
        FOREIGN KEY(room_id,recipient) REFERENCES study_room_members(room_id,id) ON DELETE CASCADE,
        CHECK (caller <> recipient));""")


def downgrade() -> None:
    op.execute("DROP TABLE study_room_calls")
