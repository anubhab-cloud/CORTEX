from uuid import uuid4

import pytest
from sqlalchemy import text

from app.ai.retrieval import cosine, ingest, retrieve, source, split
from app.auth import Account
from app.core import Settings
from app.database import pool


def test_chunking() -> None:
    assert cosine([1.0, 0.0], [0.0, 1.0]) == 0
    assert list(split("a" * 129, Settings(chunk_size=128, chunk_overlap=2))) == [
        "a" * 128,
        "aaa",
    ]


@pytest.mark.skipif(not Settings().database_url, reason="PostgreSQL")
def test_authorized_retrieval() -> None:
    cfg = Settings()
    engine = pool(cfg)
    assert engine is not None
    with engine.connect() as db:
        count = ingest(db, cfg)
        assert ingest(db, cfg) == count and count >= 85
        u = Account(id=uuid4(), email=f"{uuid4()}@example.test", role="student")
        db.execute(
            text(
                "INSERT INTO users(id,email,password_hash,recovery_hash) VALUES(:id,:email,'disabled','disabled')"
            ),
            u.model_dump(),
        )
        assert retrieve(db, u, cfg, "BFS")[1] == []
        db.execute(
            text("INSERT INTO enrollments(owner_id,subject_id) VALUES(:u,'AI101')"),
            {"u": u.id},
        )
        mode, hits = retrieve(db, u, cfg, "Explain BFS")
        assert mode == "lexical" and hits[0].topic_id == "0201"
        assert retrieve(db, u, cfg, "A*")[1][0].topic_id == "0204"
        assert retrieve(db, u, cfg, "disconnected quasar")[1] == []
        assert retrieve(db, u, cfg, "BFS", subject="DM101")[1] == []
        assert source(db, u, hits[0].id) == hits[0]
        db.execute(text("DELETE FROM enrollments WHERE owner_id=:u"), {"u": u.id})
        assert source(db, u, hits[0].id) is None
    engine.dispose()
