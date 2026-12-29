"""Export the migration + synthetic seed from an isolated local test database."""
import os
import subprocess
import sys
from pathlib import Path

import psycopg
from psycopg import sql
from psycopg.conninfo import conninfo_to_dict

repo = Path(__file__).resolve().parents[1]
source = os.environ.get("CORTEX_STAGING_EXPORT_DSN", "")
params = conninfo_to_dict(source)
if params.get("host") not in {"127.0.0.1", "localhost", "::1"} or params.get(
    "dbname"
) != "cortex_staging_export":
    raise SystemExit("Use only a dedicated, seeded local cortex_staging_export database")
tables = {
    "institutions": "id name",
    "courses": "id institution_id scheme degree branch semester title version synthetic",
    "subjects": "id course_id title description",
    "modules": "id subject_id title position",
    "topics": "id module_id title position definition example term diagram question choices answer",
    "resources": "id topic_id title body approved",
    "topic_edges": "source target",
    "knowledge_chunks": "id topic_id resource_id section version body content_hash",
}
schema = subprocess.check_output(
    [sys.executable, "-m", "alembic", "upgrade", "head", "--sql"],
    cwd=repo / "apps/api",
    text=True,
)
schema = "\n".join(line.rstrip() for line in schema.splitlines()) + "\n"
if not schema.startswith("BEGIN;") or not schema.strip().endswith("COMMIT;"):
    raise SystemExit("Expected a transactional migration")
guard = """
-- Replace __EXPECTED_DATABASE__ with the precise name from SELECT current_database()
-- in the newly created CORTEX-only database. Do NOT run against another project.
-- Execute this entire file together, not selected individual statements.
SELECT pg_advisory_xact_lock(923156768);
DO $guard$
BEGIN
  IF current_database() <> '__EXPECTED_DATABASE__' THEN
    RAISE EXCEPTION 'Wrong database; initialization refused';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_tables
      WHERE schemaname NOT LIKE 'pg_%' AND schemaname <> 'information_schema') THEN
    RAISE EXCEPTION 'Database is not empty; initialization refused';
  END IF;
END
$guard$;
"""
data: list[str] = []
with psycopg.connect(source) as connection:
    with connection.cursor() as cursor:
        cursor.execute("SELECT count(*) FROM users")
        if cursor.fetchone() != (0,):
            raise SystemExit("Refusing to export a database with users")
        cursor.execute("SELECT count(*) FROM courses WHERE NOT synthetic")
        if cursor.fetchone() != (0,):
            raise SystemExit("Refusing non-synthetic courses")
        cursor.execute("SELECT count(*) FROM topics")
        if cursor.fetchone() != (17,):
            raise SystemExit("Unexpected synthetic lesson count")
        cursor.execute("SELECT count(*) FROM knowledge_chunks WHERE embedding IS NOT NULL OR model IS NOT NULL")
        if cursor.fetchone() != (0,):
            raise SystemExit("Refusing provider-generated data")
        cursor.execute("SELECT count(*) FROM knowledge_chunks")
        if cursor.fetchone() != (85,):
            raise SystemExit("Unexpected synthetic chunk count")
        for table, names in tables.items():
            columns = list(map(sql.Identifier, names.split()))
            heading = sql.SQL(", ").join(columns)
            cursor.execute(sql.SQL("SELECT {} FROM {} ORDER BY {}").format(
                heading, sql.Identifier(table), columns[0]
            ))
            rows = cursor.fetchall()
            values = sql.SQL(",\n").join(
                sql.SQL("({})").format(sql.SQL(", ").join(map(sql.Literal, row)))
                for row in rows
            )
            data.append(sql.SQL("INSERT INTO {} ({}) VALUES\n{};").format(
                sql.Identifier(table), heading, values
            ).as_string(connection))
verification = """
DO $verify$
BEGIN
  IF (SELECT version_num FROM alembic_version) <> '0014'
    OR (SELECT count(*) FROM topics) <> 17
    OR (SELECT count(*) FROM knowledge_chunks) <> 85
    OR (SELECT count(*) FROM users) <> 0 THEN
    RAISE EXCEPTION 'Synthetic staging verification failed';
  END IF;
END
$verify$;
"""
body = schema.strip().removeprefix("BEGIN;").removesuffix("COMMIT;")
result = "BEGIN;\n" + guard + body + "\n-- Authored synthetic course data only.\n" + "\n\n".join(data) + "\n" + verification + "\nCOMMIT;\n"
(repo / "docs/VERCEL_STAGING_BOOTSTRAP.sql").write_text(result, encoding="utf-8")
print("Exported guarded 0014 schema and authored synthetic data (no accounts, no secrets).")
