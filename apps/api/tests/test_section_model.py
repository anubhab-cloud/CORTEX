import json
from pathlib import Path
from typing import Any, cast

from app.ai.retrieval import rank_sources
from app.ai.retrieval_evaluate import corpus
from app.ai.retrieval_evaluate import run as retrieval_benchmark
from app.ai.section_model import MODEL_PATH, learned_preference, predict, section_kind
from app.ai.tools import explicit
from app.ai.train_sections import DATA, artifact, run
from app.core import Settings


def test_weights_are_reproducible() -> None:
    assert json.loads(MODEL_PATH.read_text(encoding="utf8")) == artifact()
    assert run()["correct"] >= 12
    assert run()["holdout"] == 14


def test_learned_preference_is_bounded() -> None:
    assert learned_preference("important vocabulary for PEAS") == "Terminology"
    assert learned_preference("quiz me about graph paths") == "Recall"
    assert predict("zzzzzz", {}) == ("Neutral", 0.0)
    assert learned_preference("zzzzzz") is None


def test_training_improves_section_retrieval_no_regression() -> None:
    rows = corpus()
    samples = json.loads(DATA.read_text(encoding="utf8"))["holdout"]
    correct = [0, 0]
    for sample in samples:
        q = sample["query"]
        names = explicit(q)
        candidates = [
            (s, 0.0) for s in rows if len(names) != 1 or s.topic_id == names[0]
        ]
        previous, learned = [
            rank_sources(
                q,
                candidates,
                Settings(),
                focused=len(names) == 1,
                requested_topics=names,
                use_learned=enabled,
            )
            for enabled in [False, True]
        ]
        if not sample["topics"]:
            assert bool(previous) == bool(learned)
        else:
            assert bool(learned)
            assert learned[0].topic_id in sample["topics"]
            if sample["section"] != "Neutral":
                for index, hits in enumerate([previous, learned]):
                    correct[index] += bool(
                        hits and section_kind(hits[0].section) == sample["section"]
                    )
    assert correct[1] >= 9 > correct[0]
    original = cast(dict[str, Any], retrieval_benchmark()["splits"])["holdout"][
        "candidate"
    ]
    assert original["all_topics_found"] == 13
    assert original["section_correct"] == 4
    assert original["abstained"] == 2


def test_model_does_not_unlock_other_sources() -> None:
    rows = [(s, 0.0) for s in corpus() if s.topic_id == "0201"]
    hits = rank_sources(
        "Important vocabulary about DFS",
        rows,
        Settings(),
        requested_topics=["0202", "0401"],
    )
    assert hits == []


def test_tuning_export_topic_disjoint_and_grounded(tmp_path: Path) -> None:
    from app.ai.provider import Answer
    from app.ai.tuning_dataset import export, records

    splits = records()
    manifest = export(tmp_path)
    train, val = splits["train"], splits["validation"]
    assert len(train) == 52 and len(val) == 16
    assert not {row["topic_id"] for row in train} & {row["topic_id"] for row in val}
    for row in train + val:
        answer = Answer.model_validate(row["output"])
        source = row["input"]["evidence"][0]
        assert answer.citations == [source["id"]]
        assert answer.paragraphs[0] in source["text"]
    assert export(tmp_path) == manifest
