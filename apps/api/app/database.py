from typing import Literal

from sqlalchemy import Engine, create_engine, text
from sqlalchemy.exc import SQLAlchemyError

from .core import Settings

DatabaseState = Literal["connected", "unavailable", "unconfigured"]


def pool(settings: Settings) -> Engine | None:
    if not settings.database_url:
        return None
    return create_engine(
        str(settings.database_url),
        pool_pre_ping=True,
        pool_size=settings.db_pool_size,
        max_overflow=settings.db_max_overflow,
        pool_timeout=settings.db_pool_timeout,
        connect_args={"connect_timeout": 2, "options": "-c statement_timeout=2000"},
    )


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
