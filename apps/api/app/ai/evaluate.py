"""Repeatable checks for intent, script routing and explicit topic recognition."""

import json
from pathlib import Path

from pydantic import BaseModel

from .tools import explicit, language, route


class Evaluation(BaseModel):
    total: int
    passed: int
    failures: list[int]
    languages: dict[str, int]


def evaluate() -> Evaluation:
    cases = json.loads(
        Path(__file__).with_name("cases.json").read_text(encoding="utf8")
    )
    errors = []
    counts: dict[str, int] = {}
    for i, (q, intent, lang, topic) in enumerate(cases, 1):
        counts[lang] = counts.get(lang, 0) + 1
        if (
            route(q) != intent
            or language(q, "auto", "en") != lang
            or (topic and topic not in explicit(q))
        ):
            errors.append(i)
    return Evaluation(
        total=len(cases),
        passed=len(cases) - len(errors),
        failures=errors,
        languages=counts,
    )


if __name__ == "__main__":
    result = evaluate()
    print(result.model_dump_json())
    raise SystemExit(bool(result.failures))
