"""Export local, grounded tutoring examples for a future approved LLM tuning job.

Only the repository's authored synthetic curriculum is read. Never reads a
database, student messages, provider credentials, or uploads a dataset.
"""

import argparse
import json
from hashlib import sha256
from pathlib import Path
from typing import Any

from .retrieval_evaluate import corpus
from .section_model import section_kind

# Topic-disjoint validation, covering both seeded subjects.
VALIDATION_TOPICS = {"0202", "0402", "0503", "0602"}
QUESTIONS = {
    "Definition": "Explain {} in concise exam-ready English.",
    "Example": "Give a concrete example of {}.",
    "Terminology": "What key term is associated with {}?",
    "Recall": "Give me an active recall exercise about {}.",
}


def records() -> dict[str, list[dict[str, Any]]]:
    splits: dict[str, list[dict[str, Any]]] = {"train": [], "validation": []}
    for source in corpus():
        kind = section_kind(source.section)
        if kind not in QUESTIONS:
            continue
        split = "validation" if source.topic_id in VALIDATION_TOPICS else "train"
        excerpt = source.excerpt.split("\n", 1)[-1]
        splits[split].append(
            {
                "topic_id": source.topic_id,
                "section": kind,
                "input": {
                    "question": QUESTIONS[kind].format(source.title),
                    "evidence": [{"id": source.id, "text": source.excerpt}],
                },
                "output": {"citations": [source.id], "paragraphs": [excerpt]},
            }
        )
    return splits


def export(out: Path) -> dict[str, Any]:
    out.mkdir(parents=True, exist_ok=True)
    manifest: dict[str, Any] = {"schema": 1, "source": "authored synthetic course seed"}
    for name, rows in records().items():
        payload = "".join(
            json.dumps(row, ensure_ascii=False, sort_keys=True) + "\n" for row in rows
        ).encode("utf8")
        (out / (name + ".jsonl")).write_bytes(payload)
        manifest[name] = {
            "records": len(rows),
            "topics": sorted({row["topic_id"] for row in rows}),
            "sha256": sha256(payload).hexdigest(),
        }
    (out / "manifest.json").write_text(
        json.dumps(manifest, indent=2, sort_keys=True) + "\n", encoding="utf8"
    )
    return manifest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    print(json.dumps(export(args.out), indent=2))
