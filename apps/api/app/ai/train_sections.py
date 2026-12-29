"""Train reproducible smoothed log-frequency intent weights, evaluate without providers."""

import argparse
import json
import math
from collections import Counter
from hashlib import sha256
from pathlib import Path
from typing import Any

from .section_model import LABELS, MODEL_PATH, features, predict

DATA = Path(__file__).with_name("section_training.json")


def train(data: dict[str, list[str]]) -> dict[str, dict[str, float]]:
    # Remove topic placeholders: learn the requested output type, not the topic.
    counts = {
        label: Counter(
            feature
            for row in data[label]
            for feature in features(row.replace("{topic}", " ")).elements()
        )
        for label in LABELS
    }
    vocab = set().union(*(set(values) for values in counts.values()))
    # Bernoulli-like per-feature likelihood ratio with Laplace smoothing.
    # Center across classes so unseen words contribute zero.
    result: dict[str, dict[str, float]] = {label: {} for label in LABELS}
    for feature in sorted(vocab):
        logp = {
            label: math.log((counts[label][feature] + 1) / (len(data[label]) + 2))
            for label in LABELS
        }
        center = sum(logp.values()) / len(LABELS)
        for label in LABELS:
            result[label][feature] = round(logp[label] - center, 8)
    return result


def artifact() -> dict[str, Any]:
    payload = DATA.read_bytes()
    data = json.loads(payload)
    return {
        "schema": 1,
        "training_sha256": sha256(payload).hexdigest(),
        "training_templates": sum(map(len, data["train"].values())),
        "weights": train(data["train"]),
    }


def run() -> dict[str, Any]:
    data = json.loads(DATA.read_text(encoding="utf8"))
    model = artifact()["weights"]
    rows = []
    for item in data["holdout"]:
        label, confidence = predict(item["query"], model)
        chosen = label if confidence >= 0.65 else "Neutral"
        rows.append(
            {
                "query": item["query"],
                "expected": item["section"],
                "predicted": chosen,
                "confidence": round(confidence, 3),
            }
        )
    return {
        "training_templates": artifact()["training_templates"],
        "holdout": len(rows),
        "correct": sum(r["expected"] == r["predicted"] for r in rows),
        "results": rows,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--write", action="store_true", help="write deterministic local weights"
    )
    args = parser.parse_args()
    if args.write:
        MODEL_PATH.write_text(
            json.dumps(artifact(), ensure_ascii=False, sort_keys=True, indent=2) + "\n",
            encoding="utf8",
        )
    print(json.dumps(run(), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
