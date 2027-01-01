from unittest.mock import Mock
from uuid import uuid4

from sqlalchemy import Connection

from app.ai.provider import Provider
from app.ai.retrieval import Source, rank_sources, relevant_concept_hits, retrieve
from app.ai.retrieval_evaluate import corpus, run
from app.ai.tools import explicit
from app.auth import Account
from app.core import Settings


def test_retrieval_benchmark() -> None:
    # Separate holdout metrics; avoid tuning against this assertion.
    from app.ai.retrieval_evaluate import Case, evaluate, scoped

    cases = [
        Case(query="DFS का उदाहरण", topics=["0202"], section="Example"),
        Case(query="Uniform cost search versus BFS", topics=["0201", "0203"]),
        Case(query="Give me a cake recipe", topics=[]),
    ]
    sources = corpus()

    def rank(case: Case) -> list[Source]:
        names, rows = scoped(case, sources)
        return rank_sources(
            case.query,
            [(row, 0.0) for row in rows],
            Settings(),
            focused=len(names) == 1,
            requested_topics=names,
        )

    metrics = evaluate(cases, rank)
    assert metrics.first_topic_correct == metrics.answerable == 2
    assert metrics.all_topics_found == 2
    assert metrics.section_correct == metrics.section_cases == 1
    assert metrics.abstained == metrics.unanswerable == 1
    assert run()["corpus_chunks"] == 85


def test_multi_topic_comparison_reserves_definitions() -> None:
    rows = [(s, 0.0) for s in corpus()]
    query = "BFS vs DFS vs UCS"
    names = explicit(query)
    hits = rank_sources(query, rows, Settings(ai_top_k=3), requested_topics=names)
    assert {hit.topic_id for hit in hits} == {"0201", "0202", "0203"}
    assert all(hit.section == "Definition" for hit in hits)


def test_multi_topic_ranking_cannot_create_unauthorized_evidence() -> None:
    # Only BFS was returned by the authorization query.
    rows = [(s, 0.0) for s in corpus() if s.topic_id == "0201"]
    query = "Compare BFS and DFS"
    hits = rank_sources(query, rows, Settings(), requested_topics=explicit(query))
    assert hits and all(hit.topic_id == "0201" for hit in hits)


def test_retrieve_ranked_hybrid_with_authorized_candidates() -> None:
    db = Mock(spec=Connection)
    cfg = Settings(ai_embeddings=True, embedding_dimension=128)
    user = Account(id=uuid4(), email="synthetic@example.test", role="student")
    chosen = next(
        s for s in corpus() if s.topic_id == "0203" and s.section == "Definition"
    )
    # Emulate a SQLAlchemy row mapping with attribute access.
    from collections import UserDict

    class Row(UserDict[str, object]):
        def __getattr__(self, key: str) -> object:
            return self[key]

    data = Row(
        {
            **chosen.model_dump(),
            "embedding": [1.0] * 128,
            "model": cfg.gemini_embedding_model,
        }
    )
    db.execute.return_value.mappings.return_value.all.return_value = [data]
    provider = Mock(spec=Provider)
    provider.embed.return_value = [1.0] * 128
    mode, hits = retrieve(db, user, cfg, "cheapest route", provider=provider)
    assert mode == "hybrid"
    assert hits == [chosen]
    provider.embed.assert_called_once()
    # The database query still scopes rows by user and approved resource.
    sql = str(db.execute.call_args.args[0])
    assert "e.owner_id=:u" in sql and "r.approved" in sql


def test_unnamed_concepts_require_coverage() -> None:
    candidates = [(s, 0.0) for s in corpus()]
    for query in (
        "What is a binary search tree?",
        "Explain binary search",
        "Explain hash tables",
    ):
        assert not relevant_concept_hits(
            query, rank_sources(query, candidates, Settings())
        )
    for query, expected in (
        ("What makes a heuristic useful?", "0204"),
        ("How do sensors and actuators work?", "0102"),
        ("How is graph path length calculated?", "0602"),
    ):
        filtered = relevant_concept_hits(
            query, rank_sources(query, candidates, Settings())
        )
        assert filtered and filtered[0].topic_id == expected
