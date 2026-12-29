"""One-shot, isolated empty staging database initialization. Never a web endpoint."""

import argparse
import os
import sys
from getpass import getpass
from pathlib import Path

from alembic import command
from alembic.config import Config
from sqlalchemy import text
from sqlalchemy.engine import make_url

from .ai.retrieval import ingest
from .core import Settings
from .database import pool
from .seed import seed


def validate_target(settings: Settings, host: str, database: str) -> None:
    if settings.hosted_services or settings.app_env != "production":
        raise ValueError("Initialize only from a separate trusted operator terminal")
    if not settings.database_url or not database.startswith("cortex_staging"):
        raise ValueError("Require a separately named cortex_staging database")
    url = make_url(str(settings.database_url))
    if url.host != host or url.database != database or "-pooler" in host:
        raise ValueError("Direct database endpoint/name must match the approved target")
    if url.query.get("sslmode") not in {"require", "verify-ca", "verify-full"}:
        raise ValueError("Require an explicit TLS connection")
    if (
        settings.ai_enabled
        or settings.ai_embeddings
        or settings.live_enabled
        or settings.vision_enabled
        or settings.chat_webhook_enabled
    ):
        raise ValueError("External integrations must remain off during initialization")


def initialize(settings: Settings, host: str, database: str) -> int:
    validate_target(settings, host, database)
    engine = pool(settings)
    if engine is None:
        raise ValueError("Configure DATABASE_URL")
    try:
        with engine.begin() as db:
            if db.scalar(text("SELECT current_database()")) != database:
                raise ValueError("Connected database does not match the approved name")
            db.execute(text("SELECT pg_advisory_xact_lock(923156768)"))
            if db.scalar(
                text("""SELECT count(*) FROM pg_tables
                WHERE schemaname NOT LIKE 'pg_%' AND schemaname <> 'information_schema'""")
            ):
                raise ValueError("Staging initialization refuses a non-empty database")
            config = Config(str(Path(__file__).parents[1] / "alembic.ini"))
            config.attributes["connection"] = db
            command.upgrade(config, "head")
            seed(db)
            count = ingest(db, settings)
            if db.scalar(text("SELECT count(*) FROM users")) or count <= 0:
                raise ValueError("Synthetic staging verification failed")
            return count
    finally:
        engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", required=True, help="Exact approved DIRECT endpoint")
    parser.add_argument(
        "--database", required=True, help="Dedicated cortex_staging DB name"
    )
    parser.add_argument("--initialize-empty", action="store_true", required=True)
    args = parser.parse_args()
    if not os.environ.get("DATABASE_URL"):
        if not sys.stdin.isatty():
            raise SystemExit("Use a trusted terminal or server-side secret environment")
        dsn = getpass("Paste DIRECT database URL (hidden): ")
        os.environ["DATABASE_URL"] = dsn.replace(
            "postgresql://", "postgresql+psycopg://", 1
        )
    try:
        count = initialize(Settings(), args.host, args.database)
    except ValueError:
        # Never echo Pydantic input values or a driver exception's URL.
        raise SystemExit(
            "Staging initialization refused or configuration invalid. "
            "Check the dedicated name, direct endpoint, TLS, blank database and disabled integrations."
        ) from None
    except Exception:  # noqa: BLE001 - no credentials or driver internals in operator output
        raise SystemExit(
            "Staging initialization failed; transaction rolled back. Inspect the isolated database."
        ) from None
    print(
        f"Initialized empty staging database with {count} synthetic course chunks and no users."
    )


if __name__ == "__main__":
    main()
