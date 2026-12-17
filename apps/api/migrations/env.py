from alembic import context
from app.core import Settings
from app.database import pool

engine = pool(Settings())
if not engine:
    raise RuntimeError("Configure DATABASE_URL before migration")
with engine.connect() as connection:
    context.configure(connection=connection)
    with context.begin_transaction():
        context.run_migrations()
