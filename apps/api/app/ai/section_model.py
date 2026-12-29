"""Tiny offline supervised query-intent model for section reranking."""

import json
import math
import re
from collections import Counter
from functools import lru_cache
from itertools import pairwise
from pathlib import Path

LABELS = ("Definition", "Example", "Terminology", "Recall", "Neutral")
MODEL_PATH = Path(__file__).with_name("section_weights.json")


def features(query: str) -> Counter[str]:
    words = re.findall(
        r"[\w\u0900-\u097f\u0980-\u09ff\u0c80-\u0cff]+", query.casefold()
    )
    # Word and adjacent-word features; bounded input and repeated-word counts.
    return Counter(words + [a + " " + b for a, b in pairwise(words)])


@lru_cache(maxsize=1)
def weights() -> dict[str, dict[str, float]]:
    # An optional checked-in artifact, not a remotely supplied model or pickle.
    try:
        data = json.loads(MODEL_PATH.read_text(encoding="utf8"))
        if data["schema"] != 1 or set(data["weights"]) != set(LABELS):
            return {}
        result: dict[str, dict[str, float]] = data["weights"]
        if not all(
            math.isfinite(value) for row in result.values() for value in row.values()
        ):
            return {}
        return result
    except (OSError, ValueError, TypeError, KeyError, AttributeError):
        return {}


def predict(
    query: str, model: dict[str, dict[str, float]] | None = None
) -> tuple[str, float]:
    model = weights() if model is None else model
    if not model:
        return "Neutral", 0.0
    fs = features(query[:4000])
    logits = {
        label: sum(row.get(key, 0.0) * min(count, 2) for key, count in fs.items())
        for label, row in model.items()
    }
    label = max(logits, key=lambda key: logits[key])
    confidence = 1 / sum(math.exp(value - logits[label]) for value in logits.values())
    return label, confidence


def learned_preference(query: str) -> str | None:
    label, confidence = predict(query)
    return label if label != "Neutral" and confidence >= 0.65 else None


def section_kind(section: str) -> str:
    return "Recall" if section.endswith(" · recall card") else section
