from alembic import context
from app.core import Settings
from app.database import pool

provided = context.config.attributes.get("connection")
if context.is_offline_mode():
    # Export PostgreSQL SQL without reading a DSN or contacting any server.
    context.configure(
        dialect_name="postgresql", literal_binds=True, transactional_ddl=True
    )
    with context.begin_transaction():
        context.run_migrations()
elif provided is not None:
    # The isolated staging bootstrap holds an existing transaction and lock.
    context.configure(connection=provided)
    with context.begin_transaction():
        context.run_migrations()
else:
    engine = pool(Settings())
    if not engine:
        raise RuntimeError("Configure DATABASE_URL before migration")
    try:
        with engine.connect() as connection:
            context.configure(connection=connection)
            with context.begin_transaction():
                context.run_migrations()
    finally:
        engine.dispose()
