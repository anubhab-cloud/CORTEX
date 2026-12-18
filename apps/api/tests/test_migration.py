"""Exercise this revision in a transaction-local, empty PostgreSQL schema."""

from importlib import import_module
from uuid import uuid4

import pytest
from alembic.migration import MigrationContext
from alembic.operations import Operations
from sqlalchemy import text

from app.database import pool
from app.main import settings
from app.seed import seed


@pytest.mark.skipif(not settings.database_url, reason="Requires PostgreSQL")
def test_academic_migration() -> None:
    engine = pool(settings)
    assert engine is not None
    revision = import_module("migrations.versions.0002_academic")
    with engine.connect() as db:
        schema = "stage_test_" + uuid4().hex
        db.exec_driver_sql(f"CREATE SCHEMA {schema}")
        db.exec_driver_sql(f"SET LOCAL search_path TO {schema}")
        assert db.scalar(text("SELECT current_schema()")) == schema
        with Operations.context(MigrationContext.configure(db)):
            revision.upgrade()
            seed(db)
            seed(db)
            assert db.scalar(text("SELECT count(*) FROM topics")) == 17
            assert (
                db.scalar(text("SELECT count(*) FROM resources WHERE approved")) == 17
            )
            assistant = import_module("migrations.versions.0003_assistant")
            assistant.upgrade()
            assert db.scalar(text("SELECT count(*) FROM ai_runs")) == 0
            lab = import_module("migrations.versions.0004_lab")
            lab.upgrade()
            assert db.scalar(text("SELECT count(*) FROM lab_projects")) == 0
            lab.downgrade()
            assert db.scalar(text("SELECT to_regclass('lab_projects')")) is None
            assistant.downgrade()
            assert db.scalar(text("SELECT to_regclass('ai_runs')")) is None
            revision.downgrade()
            assert db.scalar(text("SELECT to_regclass('topics')")) is None
        db.rollback()
    engine.dispose()
