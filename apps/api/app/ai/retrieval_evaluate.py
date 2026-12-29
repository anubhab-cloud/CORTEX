"""Provider-free retrieval benchmark and bounded parameter calibration.

Uses only the repository's synthetic, authored course seed. The development
queries are for tuning; holdout queries are reported separately.
"""

import argparse
import json
from collections.abc import Callable
from dataclasses import dataclass
from functools import partial
from hashlib import sha256
from itertools import product
from pathlib import Path

from pydantic import BaseModel

from ..core import Settings
from ..seed import lessons, modules, subjects
from .retrieval import Source, rank_sources, terms
from .tools import explicit


class Case(BaseModel):
    query: str
    topics: list[str]
    section: str | None = None


def corpus() -> list[Source]:
    sources = []
    for topic, lesson in lessons.items():
        title, definition, example, term = lesson[:4]
        subject_id = "DM101" if topic.startswith("06") else "AI101"
        subject, description = subjects[subject_id]
        for section, body, resource in (
            ("Definition", definition, None),
            ("Example", example, None),
            ("Terminology", term, None),
            ("Subject", description, None),
            (term + " · recall card", lesson[8], "r" + topic),
        ):
            excerpt = f"{subject} / {modules[topic[:2]]} / {title} • {section}\n{body}"
            digest = sha256(excerpt.encode()).hexdigest()
            key = sha256(f"{topic}:{resource}:1:{digest}".encode()).hexdigest()
            sources.append(
                Source(
                    id=key,
                    resource_id=resource,
                    course_id="eng",
                    subject_id=subject_id,
                    topic_id=topic,
                    title=title,
                    section=section,
                    version=1,
                    excerpt=excerpt,
                )
            )
    return sorted(sources, key=lambda item: item.id)


def baseline(
    query: str, sources: list[Source], cfg: Settings, focused: bool
) -> list[Source]:
    """Dec 29 pre-change lexical scoring, retained solely for comparison."""
    words = terms(query)
    scored = []
    for item in sources:
        title = terms(item.title)
        relevant = title | terms(item.excerpt.split("\n", 1)[-1]) | terms(item.section)
        lexical = len(words & relevant) / max(1, len(words))
        if title & words:
            lexical = max(lexical, 0.8)
        if focused:
            lexical = max(0.35, lexical)
        if lexical >= cfg.ai_threshold:
            bonus = {"Definition": 0.12, "Example": 0.06, "Terminology": 0.02}.get(
                item.section, 0
            )
            scored.append((lexical + bonus, item))
    hits: list[Source] = []
    seen: set[str] = set()
    for _, item in sorted(scored, key=lambda pair: -pair[0]):
        key = item.excerpt.split("\n", 1)[-1]
        if key not in seen:
            hits.append(item)
            seen.add(key)
    return hits[: cfg.ai_top_k]


@dataclass
class Metrics:
    answerable: int = 0
    first_topic_correct: int = 0
    all_topics_found: int = 0
    section_cases: int = 0
    section_correct: int = 0
    unanswerable: int = 0
    abstained: int = 0

    def objective(self) -> float:
        return (
            self.first_topic_correct / max(1, self.answerable)
            + self.all_topics_found / max(1, self.answerable)
            + self.section_correct / max(1, self.section_cases)
            + self.abstained / max(1, self.unanswerable)
        )


Rank = Callable[[Case], list[Source]]


def evaluate(cases: list[Case], rank: Rank) -> Metrics:
    m = Metrics()
    for case in cases:
        hits = rank(case)
        if case.topics:
            m.answerable += 1
            m.first_topic_correct += bool(hits and hits[0].topic_id in case.topics)
            m.all_topics_found += set(case.topics) <= {hit.topic_id for hit in hits}
            if case.section:
                m.section_cases += 1
                m.section_correct += bool(
                    hits
                    and hits[0].topic_id in case.topics
                    and hits[0].section == case.section
                )
        else:
            m.unanswerable += 1
            m.abstained += not hits
    return m


def scoped(case: Case, sources: list[Source]) -> tuple[list[str], list[Source]]:
    named = explicit(case.query)
    return named, [s for s in sources if len(named) != 1 or s.topic_id == named[0]]


def run(*, tune: bool = False) -> dict[str, object]:
    cfg = Settings(
        ai_top_k=4,
        ai_threshold=0.14,
        ai_rank_title_weight=0.65,
        ai_rank_section_weight=0.35,
    )
    splits = {
        name: [Case.model_validate(case) for case in values]
        for name, values in json.loads(
            Path(__file__).with_name("retrieval_cases.json").read_text(encoding="utf8")
        ).items()
    }
    sources = corpus()

    def old(case: Case) -> list[Source]:
        named, rows = scoped(case, sources)
        return baseline(case.query, rows, cfg, len(named) == 1)

    def candidate(
        case: Case, title: float = 0.65, section: float = 0.35
    ) -> list[Source]:
        named, rows = scoped(case, sources)
        return rank_sources(
            case.query,
            [(s, 0.0) for s in rows],
            cfg,
            focused=len(named) == 1,
            requested_topics=named,
            title_weight=title,
            section_weight=section,
        )

    # Deterministic grid calibration based on development queries only.
    trial_count = 0
    title_weight, section_weight = 0.65, 0.35
    if tune:
        best = -1.0
        for title, section in product((0.65, 0.4, 0.9), (0.18, 0.35, 0.6, 0.9)):
            trial_count += 1
            score = evaluate(
                splits["development"],
                partial(candidate, title=title, section=section),
            ).objective()
            if score > best:
                best, title_weight, section_weight = score, title, section
    return {
        "corpus_chunks": len(sources),
        "trials": trial_count,
        "selected_weights": {"title": title_weight, "section": section_weight},
        "splits": {
            name: {
                "baseline": vars(evaluate(cases, old)),
                "candidate": vars(
                    evaluate(
                        cases,
                        lambda case: candidate(case, title_weight, section_weight),
                    )
                ),
            }
            for name, cases in splits.items()
        },
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--tune", action="store_true", help="Grid-search the development split only"
    )
    print(json.dumps(run(tune=parser.parse_args().tune), indent=2))
