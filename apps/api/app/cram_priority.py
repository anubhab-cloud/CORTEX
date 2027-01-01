"""Evidence-ranked, time-bounded exam revision suggestions from private material.

The scores order revision candidates, not probabilities of an exam event. No
external model, private data transmission, or persistence is needed here.
"""

import re
from dataclasses import dataclass, field
from hashlib import sha256
from itertools import groupby
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import text

from .ai.retrieval import ALIASES, normalized_terms
from .auth import DB, Input, User
from .cram import MARKS, QUESTION, SUBPART, PassageHit, authorize, excerpts

router = APIRouter(prefix="/cram")

MAX_PAGES = 1200
MAX_PER_PAGE = 24
MAX_PER_DOCUMENT = 100
MAX_PASTED_QUESTIONS = 120
MAX_QUESTIONS = 1000
MAX_NOTES = 1200
MAX_TOPICS = 100
MAX_ITEMS = 20
MAX_SOURCES = 8


class PrioritiesInput(Input):
    minutes: int = Field(ge=5, le=720)
    faculty_questions: str = Field(default="", max_length=12000)
    faculty_document_ids: list[UUID] = Field(default_factory=list, max_length=10)


class PriorityItem(BaseModel):
    question: str
    topic: str
    priority: Literal["high", "medium", "review"]
    paper_count: int
    years: list[int]
    faculty: bool
    minutes: int
    reason: str
    sources: list[PassageHit]


class PriorityResult(BaseModel):
    items: list[PriorityItem]
    summary: str
    minutes: int
    paper_count: int


# Distinct tasks on the same subject (e.g. define vs compare vs solve) should
# not be counted as repeated questions merely because their topic matches.
ACTIONS: tuple[tuple[str, str], ...] = (
    ("contrast", r"compare|contrast|differentiate|distinguish|difference|versus"),
    ("definition", r"define|definition|what (?:is|are)|meaning"),
    ("explain", r"explain|describe|discuss|outline|illustrate|elaborate"),
    ("solve", r"solve|calculate|determine|compute|find|evaluate|trace"),
    ("draw", r"draw|sketch"),
    ("convert", r"convert|transform|translate|construct"),
    ("list", r"list|state|enumerate|name"),
    ("prove", r"prove|derive|show that"),
)
ACTION_WORDS = {
    "compare",
    "contrast",
    "differentiate",
    "distinguish",
    "difference",
    "versus",
    "vs",
    "define",
    "definition",
    "meaning",
    "explain",
    "describe",
    "discuss",
    "outline",
    "illustrate",
    "elaborate",
    "solve",
    "calculate",
    "determine",
    "compute",
    "find",
    "evaluate",
    "trace",
    "draw",
    "sketch",
    "list",
    "state",
    "enumerate",
    "name",
    "prove",
    "derive",
    "show",
    "question",
    "mark",
    "pts",
    "answer",
    "any",
    "convert",
    "transform",
    "translate",
    "construct",
}
NUMBER = re.compile(r"-?\d+(?:[./]\d+)?")
MARK_DECORATION = re.compile(r"\(?\b\d{1,2}\s*(?:marks?|pts?)\b\)?", re.IGNORECASE)
BULLET = re.compile(r"^\s*[-*•▪‣]+\s*")
HEADING = re.compile(
    r"^(?:(?:faculty\s+)?(?:important|expected|practice)\s+questions?"
    r"|(?:unit|module|chapter|part|section)\s*[\w.-]+"
    r"|question\s+paper|engineering\s+examination|answer\s+any.*"
    r"|(?:\d{1,2}\s*)?marks?|cover)(?:\s*[:.]|\s*)$",
    re.IGNORECASE,
)


def clean_question(raw: str) -> str:
    value = " ".join(raw.split())
    value = BULLET.sub("", value)
    for prefix in (QUESTION, SUBPART):
        match = prefix.match(value)
        if match:
            value = value[match.end() :].strip()
    value = MARK_DECORATION.sub("", value)
    return " ".join(value.split()).strip(" :-–—")[:700]


def task(value: str) -> str:
    # The first operative verb conveys the task; comparison stays distinct.
    matches = [
        (match.start(), action)
        for action, pattern in ACTIONS
        if (match := re.search(r"\b(?:" + pattern + r")\b", value, re.IGNORECASE))
    ]
    return min(matches)[1] if matches else "topic"


def keywords(value: str) -> set[str]:
    return normalized_terms(value) - ACTION_WORDS


@dataclass(frozen=True)
class Observation:
    question: str
    intent: str
    words: frozenset[str]
    numbers: tuple[str, ...]
    source: PassageHit | None
    paper: int | None
    faculty: bool = False

    @property
    def key(self) -> tuple[str, tuple[str, ...], tuple[str, ...]]:
        if self.intent in {"definition", "contrast", "explain", "list"}:
            return self.intent, tuple(sorted(self.words)), self.numbers
        # A conversion/proof/trace may use identical terms in the reverse
        # direction. Retain word order when it changes the requested operation.
        phrase = self.question.casefold()
        for pattern, replacement in ALIASES:
            phrase = re.sub(pattern, replacement, phrase)
        ordered = tuple(
            word
            for word in re.findall(r"\w+", phrase)
            if word not in {"a", "an", "the"}
        )
        return self.intent, ordered, self.numbers


def observation(
    raw: str,
    source: PassageHit | None = None,
    paper: int | None = None,
    *,
    faculty: bool = False,
) -> Observation | None:
    question = clean_question(raw)
    words = frozenset(keywords(question))
    if not words or len(question) < 2 or HEADING.fullmatch(question):
        return None
    return Observation(
        question,
        task(question),
        words,
        tuple(NUMBER.findall(question)),
        source,
        paper,
        faculty,
    )


def faculty_lines(body: str, limit: int = MAX_PER_PAGE) -> list[str]:
    """Handle both lecturer bullet lists and numbered questions.

    Unnumbered lines are accepted as faculty topics, not invented PYQs.
    Merge short wrap lines only when continuation syntax is apparent.
    """
    numbered = excerpts(body, "pyq")
    nonblank = [line.strip() for line in body.splitlines() if line.strip()]
    if numbered and sum(bool(QUESTION.match(line)) for line in nonblank) >= 2:
        return numbered[:limit]
    return [line[:700] for line in nonblank if not HEADING.fullmatch(line)][:limit]


def similarity(a: Observation, b: Observation) -> bool:
    if a.intent != b.intent or a.numbers != b.numbers:
        return False
    if a.key == b.key:
        return True
    if a.intent not in {"definition", "contrast", "explain", "list"}:
        return False
    overlap = len(a.words & b.words)
    # Do not merge unrelated tasks from a broad syllabus topic. Allow one
    # small wording change only when the evidence strongly agrees.
    return overlap >= 3 and overlap / len(a.words | b.words) >= 0.8


@dataclass
class Group:
    representative: Observation
    entries: list[Observation] = field(default_factory=list)

    @property
    def papers(self) -> set[int]:
        return {o.paper for o in self.entries if o.paper is not None}

    @property
    def faculty(self) -> bool:
        return any(o.faculty for o in self.entries)


@dataclass
class Paper:
    content: str
    signature: set[tuple[str, tuple[str, ...], tuple[str, ...]]]
    years: set[int] = field(default_factory=set)


def paper_identity(
    known: list[Paper],
    content: str,
    signature: set[tuple[str, tuple[str, ...], tuple[str, ...]]],
    year: int | None,
) -> int:
    for index, paper in enumerate(known):
        # Equal complete text (even under a different filename/year label) is
        # one paper. Identical question sets also collapse same-year/undated
        # copies, but distinct dated papers with different contents can recur.
        same_label = not year or not paper.years or year in paper.years
        if paper.content == content or (same_label and paper.signature == signature):
            if year is not None:
                paper.years.add(year)
            return index
    known.append(Paper(content, signature, {year} if year is not None else set()))
    return len(known) - 1


def syllabus_topics(value: str) -> list[str]:
    return list(
        dict.fromkeys(line.strip()[:160] for line in value.splitlines() if line.strip())
    )[:MAX_TOPICS]


def topic_for(item: Observation, topics: list[str]) -> str:
    best: tuple[float, int, str] | None = None
    for topic in topics:
        words = keywords(topic)
        overlap = len(words & item.words)
        if not words or not overlap or overlap / len(words) < 0.65:
            continue
        quality = (overlap / len(words), overlap, topic)
        if best is None or quality[:2] > best[:2]:
            best = quality
    return best[2] if best else item.question[:160]


def note_hits(
    item: Observation, topic: str, notes: list[tuple[PassageHit, set[str]]]
) -> list[PassageHit]:
    words = keywords(topic) or set(item.words)
    best: list[tuple[float, PassageHit]] = []
    for hit, note_words in notes:
        common = len(words & note_words)
        if common and common / len(words) >= 0.65:
            # Specific question words increase useful note coverage.
            relevance = common / len(words) + len(item.words & note_words) * 0.01
            best.append((relevance, hit))
    best.sort(key=lambda result: (-result[0], result[1].name, result[1].page))
    selected: list[PassageHit] = []
    seen: set[tuple[UUID, int]] = set()
    for _, hit in best:
        key = hit.document_id, hit.page
        if key not in seen:
            selected.append(hit)
            seen.add(key)
        if len(selected) == 2:
            break
    return selected


def distribute(items: list[PriorityItem], minutes: int) -> None:
    if not items:
        return
    # Preserve the student's exact time budget, with more time on high priority.
    weight = {"high": 3, "medium": 2, "review": 1}
    remaining = minutes - len(items)
    total = sum(weight[item.priority] for item in items)
    allocated = [remaining * weight[item.priority] // total for item in items]
    for index in range(remaining - sum(allocated)):
        allocated[index % len(items)] += 1
    for item, extra in zip(items, allocated, strict=True):
        item.minutes = extra + 1


@router.post("/subjects/{sid}/priorities")
def priorities(sid: UUID, data: PrioritiesInput, db: DB, user: User) -> PriorityResult:
    authorize(sid, db, user)
    syllabus = db.scalar(
        text("SELECT syllabus FROM personal_subjects WHERE id=:s AND owner_id=:u"),
        {"s": sid, "u": user.id},
    )
    topics = syllabus_topics(syllabus or "")
    faculty_ids = set(data.faculty_document_ids)
    attached = {
        row.document_id
        for row in db.execute(
            text("""SELECT s.document_id FROM personal_sources s
            JOIN study_documents d ON d.id=s.document_id
            WHERE s.subject_id=:s AND d.owner_id=:u"""),
            {"s": sid, "u": user.id},
        )
    }
    if not faculty_ids.issubset(attached):
        raise HTTPException(404)

    observations: list[Observation] = []
    faculty: list[Observation] = []
    notes: list[tuple[PassageHit, set[str]]] = []
    papers: list[Paper] = []
    # Group all owned, attached pages by document for duplicate-paper detection.
    rows = db.execute(
        text("""SELECT d.id,d.name,p.page,p.body,s.kind,s.paper_year,q.question,q.marks
        FROM personal_sources s JOIN study_documents d ON d.id=s.document_id
        JOIN study_document_pages p ON p.document_id=d.id
        LEFT JOIN personal_paper_questions q ON q.subject_id=s.subject_id
        AND q.document_id=d.id AND q.page=p.page
        WHERE s.subject_id=:s AND d.owner_id=:u
        ORDER BY d.name,d.id,p.page LIMIT :limit"""),
        {"s": sid, "u": user.id, "limit": MAX_PAGES},
    ).all()
    pyq_documents = 0
    truncated = False
    for doc, entries in groupby(rows, key=lambda row: row.id):
        document_rows = list(entries)
        first = document_rows[0]
        if doc in faculty_ids:
            faculty_start = len(faculty)
            for row in document_rows:
                lines = faculty_lines(row.body, MAX_PER_PAGE + 1)
                truncated |= len(lines) > MAX_PER_PAGE
                for raw in lines[:MAX_PER_PAGE]:
                    if (
                        len(faculty) >= MAX_QUESTIONS
                        or len(faculty) - faculty_start >= MAX_PER_DOCUMENT
                    ):
                        truncated = True
                        break
                    hit = PassageHit(
                        document_id=doc,
                        name=row.name,
                        page=row.page,
                        excerpt=raw[:700],
                    )
                    entry = observation(raw, hit, faculty=True)
                    if entry:
                        faculty.append(entry)
            continue
        if first.kind == "theory":
            for row in document_rows:
                for excerpt in excerpts(row.body, "theory")[:MAX_PER_PAGE]:
                    if len(notes) >= MAX_NOTES:
                        break
                    words = keywords(excerpt)
                    if words:
                        notes.append(
                            (
                                PassageHit(
                                    document_id=doc,
                                    name=row.name,
                                    page=row.page,
                                    excerpt=excerpt,
                                ),
                                words,
                            )
                        )
            continue

        pyq_documents += 1
        current: list[Observation] = []
        for row in document_rows:
            parsed = [(entry, None) for entry in excerpts(row.body, "pyq")]
            tagged = [(row.question, row.marks)] if row.question else []
            candidates = tagged + parsed
            truncated |= len(candidates) > MAX_PER_PAGE
            for raw, manual_marks in candidates[:MAX_PER_PAGE]:
                if (
                    len(current) >= MAX_PER_DOCUMENT
                    or len(current) + len(observations) >= MAX_QUESTIONS
                ):
                    truncated = True
                    break
                mark = MARKS.search(raw)
                stated_marks = (
                    manual_marks
                    if manual_marks is not None
                    else (int(mark[1]) if mark else None)
                )
                source = PassageHit(
                    document_id=doc,
                    name=row.name,
                    page=row.page,
                    excerpt=raw,
                    paper_year=row.paper_year,
                    marks=stated_marks,
                )
                entry = observation(raw, source)
                if entry:
                    current.append(entry)
        if not current:
            continue
        fingerprint = sha256(
            " ".join(
                " ".join(row.body.casefold().split()) for row in document_rows
            ).encode()
        ).hexdigest()
        index = paper_identity(
            papers, fingerprint, {entry.key for entry in current}, first.paper_year
        )
        observations.extend(
            Observation(o.question, o.intent, o.words, o.numbers, o.source, index)
            for o in current
        )

    pasted = faculty_lines(data.faculty_questions, MAX_PASTED_QUESTIONS + 1)
    truncated |= len(pasted) > MAX_PASTED_QUESTIONS
    for raw in pasted[:MAX_PASTED_QUESTIONS]:
        if len(faculty) >= MAX_QUESTIONS:
            truncated = True
            break
        entry = observation(raw, faculty=True)
        if entry:
            faculty.append(entry)

    groups: list[Group] = []
    exact: dict[tuple[str, tuple[str, ...], tuple[str, ...]], Group] = {}
    for entry in observations + faculty:
        # A lecturer may nominate just a topic (rather than a fully worded
        # question). Promote matching real PYQs without fabricating a prompt.
        if entry.faculty and entry.intent == "topic":
            matching = [
                group
                for group in groups
                if entry.words.issubset(group.representative.words)
                and (not entry.numbers or entry.numbers == group.representative.numbers)
            ]
            if matching:
                for group in matching:
                    group.entries.append(entry)
                continue
        existing = exact.get(entry.key)
        if existing is None:
            existing = next(
                (group for group in groups if similarity(group.representative, entry)),
                None,
            )
        if existing is None:
            existing = Group(entry)
            groups.append(existing)
        exact[entry.key] = existing
        existing.entries.append(entry)

    newest = max((year for paper in papers for year in paper.years), default=None)
    scored: list[tuple[float, PriorityItem]] = []
    mapped_topics: set[str] = set()
    for group in groups:
        representative = group.representative
        topic = topic_for(representative, topics)
        mapped_topics.add(topic)
        year_labels = sorted(
            {
                next(iter(papers[index].years))
                for index in group.papers
                if len(papers[index].years) == 1
            },
            reverse=True,
        )
        supporting_notes = note_hits(representative, topic, notes)
        count = len(group.papers)
        high = group.faculty or count >= 2
        priority: Literal["high", "medium", "review"] = "high" if high else "medium"
        marks = max(
            (entry.source.marks or 0 for entry in group.entries if entry.source),
            default=0,
        )
        reasons = []
        if group.faculty:
            reasons.append(
                "Faculty-important (pasted list or selected faculty document)"
            )
        if count:
            reasons.append(
                f"Appeared in {count} distinct PYQ{'s' if count != 1 else ''}"
            )
        if marks:
            reasons.append(f"Up to {marks} stated marks in source material")
        if year_labels:
            reasons.append("Paper year labels: " + ", ".join(map(str, year_labels)))
        reasons.append(
            "Matching theory notes available"
            if supporting_notes
            else "No matching theory notes found"
        )
        source_hits: list[PassageHit] = []
        seen: set[tuple[UUID, int, str]] = set()
        picked_papers: set[int] = set()
        # Give each different exam paper one source before duplicate pages.
        for entry in sorted(
            group.entries,
            key=lambda o: (not o.faculty, -(o.source.marks or 0) if o.source else 0),
        ):
            if not entry.source:
                continue
            key = (entry.source.document_id, entry.source.page, entry.source.excerpt)
            if key in seen or (
                entry.paper is not None and entry.paper in picked_papers
            ):
                continue
            seen.add(key)
            if entry.paper is not None:
                picked_papers.add(entry.paper)
            source_hits.append(entry.source)
            if len(source_hits) >= MAX_SOURCES - len(supporting_notes):
                break
        source_hits.extend(
            hit
            for hit in supporting_notes
            if (hit.document_id, hit.page, hit.excerpt) not in seen
        )
        recent = (
            max(0.0, 1.5 - 0.25 * (newest - year_labels[0]))
            if year_labels and newest is not None
            else 0.0
        )
        score = (
            (100 if high else 40)
            + 8 * min(6, count)
            + (14 if group.faculty else 0)
            + 0.2 * min(20, marks)
            + recent
            + (0.25 if supporting_notes else 0)
        )
        scored.append(
            (
                score,
                PriorityItem(
                    question=representative.question,
                    topic=topic,
                    priority=priority,
                    paper_count=count,
                    years=year_labels,
                    faculty=group.faculty,
                    minutes=0,
                    reason="; ".join(reasons) + ".",
                    sources=source_hits[:MAX_SOURCES],
                ),
            )
        )
    for topic in topics:
        if topic in mapped_topics:
            continue
        entry = observation(topic)
        hits = note_hits(entry, topic, notes) if entry else []
        scored.append(
            (
                1 if hits else 0,
                PriorityItem(
                    question=topic,
                    topic=topic,
                    priority="review",
                    paper_count=0,
                    years=[],
                    faculty=False,
                    minutes=0,
                    reason="Syllabus review only; no supporting PYQ or faculty question found."
                    + (" Matching theory notes available." if hits else ""),
                    sources=hits,
                ),
            )
        )
    scored.sort(
        key=lambda item: (
            -item[0],
            item[1].topic.casefold(),
            item[1].question.casefold(),
        )
    )
    selected = [item for _, item in scored[: min(MAX_ITEMS, max(1, data.minutes // 5))]]
    distribute(selected, data.minutes)
    if not papers and not faculty:
        summary = (
            "No readable numbered PYQs or faculty-important questions yet. "
            "Any syllabus rows are review reminders, not exam predictions. "
            "Attach selectable-text PDFs or paste faculty questions; scans need a transcription."
        )
    else:
        summary = (
            f"Ranked revision suggestions using {len(papers)} distinct readable PYQ"
            f"{'s' if len(papers) != 1 else ''} and "
            f"{'your faculty-important material' if faculty else 'no faculty list yet'}. "
            "Ranking is evidence-based, not a probability or guarantee of tomorrow's exam."
        )
        if len(papers) < 2:
            summary += " PYQ coverage is sparse; results are especially uncertain."
        if pyq_documents > len(papers):
            summary += " Duplicate or unparsed papers do not inflate recurrence counts."
    if truncated:
        summary += " Some very long question lists reached the extraction limit; review those separately."
    if len(selected) < len(scored):
        summary += " The available study time limits this shortlist; other syllabus topics remain."
    return PriorityResult(
        items=selected, summary=summary, minutes=data.minutes, paper_count=len(papers)
    )
