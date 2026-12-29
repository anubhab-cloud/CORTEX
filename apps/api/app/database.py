from typing import Literal

from sqlalchemy import Connection, Engine, create_engine, event, text
from sqlalchemy.exc import SQLAlchemyError

from .core import Settings

DatabaseState = Literal["connected", "unavailable", "unconfigured"]


def pool(settings: Settings) -> Engine | None:
    if not settings.database_url:
        return None
    connect_args: dict[str, int | str] = {
        "connect_timeout": settings.db_connect_timeout
    }
    if not settings.hosted_services:
        connect_args["options"] = "-c statement_timeout=2000"
    engine = create_engine(
        str(settings.database_url),
        pool_pre_ping=True,
        pool_size=settings.db_pool_size,
        max_overflow=settings.db_max_overflow,
        pool_timeout=settings.db_pool_timeout,
        connect_args=connect_args,
    )
    if settings.hosted_services:
        # Pooled Neon connections are transaction-scoped; the timeout must
        # be set locally each transaction instead of in startup parameters.
        event.listen(engine, "begin", _transaction_timeout)
    return engine


def _transaction_timeout(connection: Connection) -> None:
    connection.exec_driver_sql("SET LOCAL statement_timeout = 2000")


def check(engine: Engine | None) -> DatabaseState:
    if engine is None:
        return "unconfigured"
    try:
        with engine.connect() as connection:
            return (
                "connected"
                if connection.scalar(text("SELECT 1")) == 1
                else "unavailable"
            )
    except SQLAlchemyError:
        return "unavailable"
