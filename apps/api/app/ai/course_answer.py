"""Present authored course passages without generating or storing a second answer copy."""

from collections.abc import Sequence

from .contracts import Comparison
from .retrieval import Source
from .section_model import section_kind

REFERENCE = "cortex:course-excerpt:"
UNAVAILABLE = "This course passage is no longer available."


def passage_body(s: Source) -> str:
    # ingest adds one context/header line, not one line per paragraph.
    return s.excerpt.split("\n", 1)[-1].strip()


def label(s: Source) -> str:
    kind = section_kind(s.section)
    return {
        "Terminology": "Key term",
        "Recall": "Recall prompt",
        "Subject": "Subject overview",
    }.get(kind, kind)


def direct_answer(s: Source) -> str:
    return f"{s.title} · {label(s)}\n{passage_body(s)}"


def select_evidence(hits: list[Source], named: Sequence[str]) -> list[Source]:
    """Keep the ranker's winning section. Never splice unrelated topics into one answer."""
    usable = [s for s in hits if passage_body(s)]
    if len(named) < 2:
        return [s for s in usable if s.topic_id == usable[0].topic_id] if usable else []

    # The ranker reserves a section per named topic (definitions, examples, etc.).
    # One actual excerpt per topic; don't fill an unauthorized/missing topic.
    best: dict[str, Source] = {}
    for s in usable:
        best.setdefault(s.topic_id, s)
    return [best[key] for key in dict.fromkeys(named) if key in best]


def comparison(evidence: list[Source]) -> Comparison:
    return Comparison(
        rows=[(f"{s.title} · {label(s)}", passage_body(s)) for s in evidence]
    )
