"""Private, evidence-backed exam answers without an external model or fabricated facts."""

import math
import re
from collections import Counter
from dataclasses import dataclass
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import Connection, text

from .ai.retrieval import normalized_terms
from .auth import DB, Account, Input, User
from .cram import MARKS, PassageHit, authorize, excerpts

router = APIRouter(prefix="/cram")

MODE = Literal["quick", "5-mark", "10-mark", "revision-notes"]
MODEL_MODE = "local-extractive-rag"
MAX_PAGES = 1200
MAX_PAGE_CHARS = 12_000
# Generic commands and marks are not subject concepts.
COMMAND_WORDS = {
    "answer",
    "answers",
    "question",
    "questions",
    "exam",
    "mark",
    "marks",
    "note",
    "notes",
    "short",
    "long",
    "detailed",
    "detail",
    "write",
    "list",
    "describe",
    "discuss",
    "state",
    "solve",
    "calculate",
    "compute",
    "evaluate",
    "derive",
    "trace",
    "draw",
    "illustrate",
    "find",
    "mention",
    "important",
    "revision",
    "handwritten",
    "hand",
    "written",
    "examination",
    "from",
    "using",
    "which",
    "why",
    "when",
    "should",
    "be",
    "choose",
    "chosen",
}
UNTRUSTED = re.compile(
    r"\b(?:ignore (?:all |any |the )?(?:previous|prior|above) (?:instructions?|prompts?)"
    r"|(?:reveal|expose|print|send|exfiltrate) (?:the )?(?:system prompt|api keys?|passwords?|secrets?)"
    r"|developer message|system instruction|jailbreak)\b",
    re.IGNORECASE,
)
QUESTION = re.compile(
    r"^(?:(?:q(?:uestion)?[.\s]*\d{1,3}[.):\s]*|\d{1,3}[.):]\s*|"
    r"\([a-z0-9]{1,6}\)\s*|(?:[a-z]|[ivxlcdm]{1,6})[.)]\s+)){0,3}"
    r"(?:what|why|how|explain|describe|discuss|compare|define|state|draw|illustrate|"
    r"calculate|compute|solve|derive|evaluate|write (?:a |the )?note)\b",
    re.IGNORECASE,
)
WORKED = re.compile(
    r"\b(?:worked example|solution|solved example|result|therefore|hence|answer is|"
    r"final answer|trace|distance|total cost|final cost)\b|\banswer\s*[:=]",
    re.IGNORECASE,
)
SOLUTION_REQUEST = re.compile(
    r"\b(?:solve|calculate|compute|derive|evaluate|trace|find (?:the )?(?:value|cost|"
    r"path|distance|result|output))\b",
    re.IGNORECASE,
)
EXAMPLE = re.compile(
    r"\b(?:example|application|for instance|worked|illustration)\b", re.IGNORECASE
)
STEPS = re.compile(
    r"\b(?:step\s*\d*|procedure|algorithm|first[, :]|then[, :]|finally[, :]|method)\b|"
    r"^\s*\d+[.)]\s",
    re.IGNORECASE,
)
NUMBERS = re.compile(r"(?<!\w)\d+(?:\.\d+)?(?!\w)")
# PDF extractors often use a Unicode/private-use bullet immediately before
# question commands. Treat these as formatting, not as part of the command.
PRINTED_BULLET = re.compile(r"^(?:\s*(?:[-*–—•▪‣◦●○■□✓✔\ue000-\uf8ff])\s*)+")
LINE_BOUNDARY = re.compile(
    r"^(?:[-*–—]\s+|[•▪‣◦●○■□✓✔\ue000-\uf8ff]\s*|"
    r"(?:[A-Z]|\d{1,3})[.)]\s+|\([a-z0-9]+\)\s*|"
    r"Q(?:uestion)?[.\s]*\d+|(?:unit|module|chapter|section)\s+\w+)",
    re.IGNORECASE,
)


class AnswerInput(Input):
    question: str = Field(min_length=2, max_length=700)
    mode: MODE = "quick"
    faculty_document_ids: list[UUID] = Field(default_factory=list, max_length=10)

    @field_validator("question")
    @classmethod
    def nonblank(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Enter a question or topic")
        return value


class AnswerSection(BaseModel):
    heading: str
    text: str


class ExamAnswer(BaseModel):
    question: str
    mode: MODE
    status: Literal["grounded", "insufficient"]
    sections: list[AnswerSection]
    sources: list[PassageHit]
    model_mode: str = MODEL_MODE
    disclaimer: str


@dataclass(frozen=True)
class Candidate:
    hit: PassageHit
    words: set[str]
    score: float = 0.0


def concepts(value: str) -> set[str]:
    cleaned = re.sub(r"(?i)\b\d{1,3}\s*(?:marks?|pts?)\b", "", value)
    # Recognize an ordinary-language cost superlative without relaxing the
    # evidence threshold or dropping an explicit negation in the question.
    cleaned = re.sub(r"(?i)\bcheapest\b", "minimum cost optimal", cleaned)
    cleaned = re.sub(r"(?i)\bsearch strategy\b", "search", cleaned)
    # In an AI course, the conventional term intelligent agent is a domain
    # synonym for agent, not a request about intelligence in general.
    cleaned = re.sub(r"(?i)\bintelligent agents?\b", "agent", cleaned)
    # In graph search, edge costs and step costs are the same transition
    # quantity. Normalize unequal-cost wording without removing negation.
    cleaned = re.sub(r"(?i)\b(?:edge|step) costs?\b", "step cost", cleaned)
    cleaned = re.sub(
        r"(?i)\b(?:step )?costs? (?:vary|varies|differ|differs)\b",
        "step cost differ",
        cleaned,
    )
    return set(normalized_terms(cleaned)) - COMMAND_WORDS


def is_exam_question(value: str) -> bool:
    line = value.strip()
    if not line:
        return True
    # A leading question command or a question-mark ending should never be used
    # as factual answer evidence. Preserve factual sentences with examples.
    # Strip bullets only for classification; cite the original page verbatim.
    command = PRINTED_BULLET.sub("", line)
    return bool(line.endswith("?") or QUESTION.match(command) or MARKS.search(line))


def is_page_metadata(value: str) -> bool:
    # Pagination / explicit demo disclaimers are not study evidence.
    return bool(
        re.fullmatch(r"(?i)(?:page\s+)?\d{1,4}(?:\s*(?:of|/)\s*\d{1,4})?", value)
        or re.fullmatch(
            r"(?i)(?:[^.!?]{0,90}[|–—-]\s*)?(?:not an actual university paper|"
            r"synthetic demo material)[.!]?",
            value,
        )
    )


def sentence_units(body: str, *, preserve_breaks: bool = False) -> list[str]:
    """Keep original text snippets; distinguish sentences/lines from headings."""
    # PDF extraction inserts line breaks at the printed page margin, even in
    # the middle of a sentence. Reassemble likely soft wraps before splitting
    # sentences, retaining explicit questions, headings, lists and paragraphs.
    lines: list[str] = []
    pending = ""
    for raw in body[:MAX_PAGE_CHARS].splitlines():
        line = raw.strip()
        if not line:
            if pending:
                lines.append(pending)
            pending = ""
            if preserve_breaks and lines and lines[-1]:
                lines.append("")
            continue
        continuation = (
            bool(pending)
            and not re.search(r"[.!?:]$", pending)
            and not LINE_BOUNDARY.match(line)
            and not is_exam_question(line)
            and (line[0].islower() or bool(re.search(r"[,;]$", pending)))
        )
        if continuation:
            pending += " " + line
        else:
            if pending:
                lines.append(pending)
            pending = line
    if pending:
        lines.append(pending)
    pieces = [piece for line in lines for piece in re.split(r"(?<=[.!?])\s+", line)]
    output: list[str] = []
    for piece in pieces:
        piece = piece.strip()
        if not piece:
            if preserve_breaks and output and output[-1]:
                output.append("")
            continue
        # Split overlong paragraphs into exact bounded pieces at whitespace.
        while len(piece) > 700:
            end = piece.rfind(" ", 400, 700)
            if end < 0:
                end = 700
            output.append(piece[:end].strip())
            piece = piece[end:].strip()
        if piece:
            output.append(piece)
    return output


def theory_candidates(hit: PassageHit, body: str, query: set[str]) -> list[Candidate]:
    pieces = sentence_units(body, preserve_breaks=True)
    tokens = [concepts(piece) for piece in pieces]
    clean = [
        not (
            is_exam_question(piece)
            or is_page_metadata(piece)
            or UNTRUSTED.search(piece)
        )
        for piece in pieces
    ]
    found: list[Candidate] = []
    for index, anchor in enumerate(pieces):
        if not clean[index] or not query.intersection(tokens[index]):
            continue
        # A topic heading alone is not an answer. Carry its next nearby factual
        # lines; preserve adjacent procedural/context details.
        paragraph = [anchor]
        words = set(tokens[index])
        heading = len(anchor) < 90 and not re.search(r"[.!?]$", anchor)
        # A named topic heading can introduce the full mechanism rather than
        # repeat its keyword on every line. Keep a few adjacent lines, still
        # bounded by a section break and the original 800-character limit.
        context = 5 if heading and heading_matches(query, anchor) else 2
        for nearby in range(index + 1, min(index + context + 1, len(pieces))):
            # A PDF may place a blank line immediately after a section title.
            if context == 5 and nearby == index + 1 and not pieces[nearby]:
                continue
            if not clean[nearby] or len("\n".join(paragraph + [pieces[nearby]])) > 800:
                break
            # Avoid consuming the next separate heading/short topic label.
            next_unit = pieces[nearby]
            if (
                len(next_unit) < 20
                and not STEPS.search(next_unit)
                and not (
                    context == 5
                    and re.search(
                        r"[a-z]\s*\([^)]{1,20}\)\s*=", next_unit, re.IGNORECASE
                    )
                )
            ):
                break
            if not (
                heading
                or query & tokens[nearby]
                or STEPS.search(next_unit)
                or re.match(
                    r"(?i)^(?:it|this|they|then|the method|the algorithm|the process|"
                    r"for example|for instance|because|therefore|hence|next|repeat|"
                    r"enqueue|dequeue|visit|start|stop|return|use|uses)\b",
                    next_unit,
                )
            ):
                break
            paragraph.append(next_unit)
            words |= tokens[nearby]
        excerpt = "\n".join(paragraph)
        # A topic-only faculty list is useful for ranking, not for answering.
        factual = any(
            len(re.findall(r"\w+", line)) >= 4
            and (
                re.search(r"[.!;,=→]", line)
                or re.search(
                    r"(?i)\b(?:is|are|has|have|uses?|means?|requires?|"
                    r"contains?|returns?|processes?|allows?|visits?|"
                    r"follows?|consists?|starts?|works?|stores?|provides?|"
                    r"includes?|maintains?|computes?|compares?|can|must|"
                    r"enqueue|dequeue|select|repeat|step)\b",
                    line,
                )
            )
            for line in paragraph
        )
        if len(excerpt) >= 22 and factual:
            found.append(Candidate(hit.model_copy(update={"excerpt": excerpt}), words))
    return found


def collect(
    sid: UUID, question: str, db: Connection, user: Account, faculty_ids: set[UUID]
) -> tuple[list[Candidate], list[PassageHit]]:
    authorize(sid, db, user)
    if faculty_ids:
        attached = set(
            db.scalars(
                text("""SELECT s.document_id FROM personal_sources s
            JOIN study_documents d ON d.id=s.document_id
            WHERE s.subject_id=:s AND d.owner_id=:u"""),
                {"s": sid, "u": user.id},
            )
        )
        if not faculty_ids.issubset(attached):
            raise HTTPException(404)
    query = concepts(question)
    if not query:
        return [], []
    theories: list[Candidate] = []
    papers: list[PassageHit] = []
    for row in db.execute(
        text("""SELECT d.id,d.name,p.page,p.body,s.kind,s.paper_year,q.question,q.marks
        FROM personal_sources s JOIN study_documents d ON d.id=s.document_id
        JOIN study_document_pages p ON p.document_id=d.id
        LEFT JOIN personal_paper_questions q ON q.subject_id=s.subject_id AND q.document_id=d.id AND q.page=p.page
        WHERE s.subject_id=:s AND d.owner_id=:u
        ORDER BY d.id,p.page LIMIT :limit"""),
        {"s": sid, "u": user.id, "limit": MAX_PAGES},
    ):
        base = PassageHit(
            document_id=row.id,
            name=row.name,
            page=row.page,
            excerpt="",
            paper_year=row.paper_year,
        )
        if row.kind == "theory" and row.id not in faculty_ids:
            theories.extend(theory_candidates(base, row.body, query))
        elif row.kind == "pyq" or row.id in faculty_ids:
            items = [(row.question, row.marks)] if row.question else []
            items.extend(
                (item, None)
                for item in excerpts(row.body[:MAX_PAGE_CHARS], "pyq")
                if item != row.question
            )
            for item, marked in items:
                if UNTRUSTED.search(item) or not query.intersection(concepts(item)):
                    continue
                mark = MARKS.search(item)
                papers.append(
                    base.model_copy(
                        update={
                            "excerpt": item,
                            "marks": marked
                            if marked is not None
                            else int(mark[1])
                            if mark
                            else None,
                        }
                    )
                )
    return theories, papers


# A definition or direct operational statement has higher pedagogical value
# than a short incidental mention, section heading, or numerical example.
DIRECT_PREDICATE = re.compile(
    r"(?i)\b(?:is|are|means?|refers? to|describes?|uses?|works? by|"
    r"expands?|selects?|explores?|visits?|perceives?|acts?|processes?|"
    r"starts?|searches?|consists? of|represents?|computes?)\b"
)


def topic_terms(query: set[str]) -> set[str]:
    # A* is an established name with or without the word "search".
    return query - {"search"} if "astar" in query else query


def heading_matches(query: set[str], line: str) -> bool:
    """Match a complete named heading, not a neighbouring topic's mention."""
    title = re.sub(r"^[^\w]+", "", line).strip()
    title = re.sub(r"^\d+(?:\.\d+)*(?:[.)])?\s+", "", title)
    title = title.partition(":")[0]
    return bool(query and topic_terms(concepts(title)) == topic_terms(query))


def focus_topic(question: str, query: set[str]) -> set[str]:
    # For procedural questions, "how does X choose the next node" requests
    # the mechanism of X, not arbitrary text about the next node.
    match = re.match(
        r"(?i)^how\s+(?:does|do)\s+(.+?)\s+"
        r"(?:choose|select|expand|work|operate|decide|find|process|search|act)s?\b",
        question.strip(),
    )
    if match:
        subject = concepts(match.group(1))
        if subject and len(subject) <= 4 and subject <= query:
            return subject
    return query if len(query) <= 4 else set()


def foundation_score(query: set[str], excerpt: str) -> float:
    """Prefer definitions and mechanisms whose subject is the named topic."""
    query = topic_terms(query)
    if not query:
        return 0.0
    best = 0.0
    units = sentence_units(excerpt)
    for line in units[:2]:
        # Remove common printed bullets and section numbering without changing
        # the quoted evidence. A numerical example is never a definition.
        statement = re.sub(r"^[^\w]+", "", line).strip()
        statement = re.sub(r"^\d+(?:\.\d+)*(?:[.)])?\s+(?=[A-Za-z])", "", statement)
        if not statement or re.match(r"^\d", statement):
            continue
        verb = DIRECT_PREDICATE.search(statement[:180])
        if not verb:
            continue
        subject_text = statement[: verb.start()]
        # "The agent's goal is ..." defines a goal, not the agent. Likewise
        # "graph-search version of A*" is a variant, not the core concept.
        # Don't allow extra substantive nouns to sneak through via coverage.
        if (
            re.search(r"(?i)\b\w+[’']s\b", subject_text)
            or re.match(
                r"(?i)^(?:when|if|while|because|although|for example)\b", subject_text
            )
            or topic_terms(concepts(subject_text)) != query
        ):
            continue
        tail = statement[verb.start() :].casefold()
        basic = bool(
            re.match(
                r"(?:is|are)\s+(?:an?|the|defined as|called|anything|systems?|"
                r"software|entities|programs?|devices?)\b",
                tail,
            )
            or not re.match(r"(?:is|are)\b", tail)
        )
        # A direct operational description is better than a short definition
        # with no explanatory content. Do not reward short incidental density.
        detail = min(0.2, len(concepts(tail)) / 100)
        best = max(best, (1.0 + detail) if basic else 0.35)

    # Headings with a neighbouring factual mechanism (e.g. a pronoun-led
    # procedure or a formula) are legitimate evidence. Bare headings,
    # optimization-property lists and examples do not get this same bonus.
    if units and len(units) > 1 and heading_matches(query, units[0]):
        body = " ".join(units[1:])
        if re.search(
            r"(?i)\b(?:this (?:algorithm|method|process|approach)|it|they)\s+"
            r"(?:works?|starts?|uses?|selects?|expands?|searches?|proceeds?|"
            r"computes?|represents?|acts?|perceives?|consists?)\b"
            r"|[a-z]\s*\([^)]{1,20}\)\s*=\s*[a-z]",
            body,
        ):
            best = max(best, 1.25)
        elif ":" in units[0] and len(concepts(units[0].partition(":")[2])) >= 3:
            best = max(best, 0.55)
    return best


def rank(question: str, candidates: list[Candidate], cap: int) -> list[Candidate]:
    query = concepts(question)
    if not query or not candidates:
        return []
    # Prefer the complete local source window over a nested excerpt which
    # matches the same concepts. Otherwise density favours a short example
    # over the definition and method that immediately precede it.
    by_page: dict[tuple[UUID, int], list[Candidate]] = {}
    for candidate in candidates:
        by_page.setdefault((candidate.hit.document_id, candidate.hit.page), []).append(
            candidate
        )
    candidates = [
        candidate
        for group in by_page.values()
        for candidate in group
        if not any(
            len(other.hit.excerpt) > len(candidate.hit.excerpt)
            and candidate.hit.excerpt in other.hit.excerpt
            and (candidate.words & query) <= (other.words & query)
            for other in group
        )
    ]
    frequency = Counter(word for c in candidates for word in c.words & query)
    weights = {
        word: math.log1p(len(candidates) / (1 + frequency[word])) for word in query
    }
    total = sum(weights.values()) or 1.0
    focus = (
        set()
        if SOLUTION_REQUEST.search(question)
        or re.search(r"(?i)\b(?:compare|difference|vs|versus|between)\b", question)
        else focus_topic(question, query)
    )
    prepared: list[Candidate] = []
    for candidate in candidates:
        overlap = query & candidate.words
        coverage = sum(weights[word] for word in overlap) / total
        # Candidate windows are exact short passages, so coverage and density
        # jointly prevent a very long passage matching one generic word.
        density = len(overlap) / max(1, len(candidate.words))
        score = coverage + 0.35 * math.sqrt(density)
        if focus:
            score += 1.2 * foundation_score(focus, candidate.hit.excerpt)
        if coverage > 0:
            prepared.append(Candidate(candidate.hit, candidate.words, score))
    prepared.sort(
        key=lambda c: (-c.score, str(c.hit.document_id), c.hit.page, c.hit.excerpt)
    )
    chosen: list[Candidate] = []
    covered: set[str] = set()
    while prepared and len(chosen) < cap:
        # Coverage diversity is important for comparison questions. Repeated
        # identical notes and overlapping windows should not fill the answer.
        viable = [
            c
            for c in prepared
            if not any(
                c.hit.excerpt.casefold() in prior.hit.excerpt.casefold()
                or prior.hit.excerpt.casefold() in c.hit.excerpt.casefold()
                or len(c.words & prior.words) / max(1, len(c.words | prior.words))
                > 0.88
                for prior in chosen
            )
        ]
        # For a specific, already-supported question, additional passages
        # must add evidence about another requested concept. Otherwise broad
        # keyword matches can dilute the short exam answer with other topics.
        if len(query) >= 5 and len(covered) / len(query) >= 0.6:
            viable = [c for c in viable if (query & c.words) - covered]
        if not viable:
            break
        best = max(
            viable,
            key=lambda c: c.score + 0.5 * len((query & c.words) - covered) / len(query),
        )
        chosen.append(best)
        covered |= best.words & query
        prepared.remove(best)

    # Preserve contiguous source text while eliminating repeated sentences
    # in overlapping windows. Keep new portions of a window instead of
    # discarding a useful answer sentence simply because it overlaps.
    used: set[str] = set()
    unique: list[Candidate] = []
    for item in chosen:
        run: list[str] = []
        for unit in sentence_units(item.hit.excerpt) + [""]:
            key = " ".join(unit.casefold().split())
            if key and key not in used:
                run.append(unit)
                used.add(key)
                continue
            if run:
                excerpt = "\n".join(run)
                unique.append(
                    Candidate(
                        item.hit.model_copy(update={"excerpt": excerpt}),
                        concepts(excerpt),
                        item.score,
                    )
                )
                run = []
    return unique[:cap]


def note_sections(
    mode: MODE, chosen: list[Candidate], worked: bool
) -> list[AnswerSection]:
    def format_one(index: int) -> str:
        return f"{chosen[index].hit.excerpt} [{index + 1}]"

    def section(
        heading: str, indexes: list[int], bullet: bool = False
    ) -> AnswerSection:
        prefix = "• " if bullet else ""
        return AnswerSection(
            heading=heading, text="\n\n".join(prefix + format_one(i) for i in indexes)
        )

    if mode == "quick":
        return [
            section(
                "Worked solution from notes" if worked else "Core answer",
                list(range(len(chosen))),
            )
        ]
    if mode == "revision-notes":
        return [section("Last-minute revision notes", list(range(len(chosen))), True)]
    categories: dict[str, list[int]] = {}
    for i, value in enumerate(chosen):
        body = value.hit.excerpt
        heading = (
            "Worked solution / example"
            if worked and WORKED.search(body)
            else "Core concepts"
            if i == 0 and not worked
            else "Example or application"
            if EXAMPLE.search(body)
            else "Method / steps"
            if STEPS.search(body)
            else "Supporting points"
        )
        categories.setdefault(heading, []).append(i)
    order = [
        "Core concepts",
        "Method / steps",
        "Worked solution / example",
        "Example or application",
        "Supporting points",
    ]
    return [
        section(heading, categories[heading], True)
        for heading in order
        if heading in categories
    ]


def build_answer(
    data: AnswerInput, sid: UUID, db: Connection, user: Account
) -> ExamAnswer:
    theories, papers = collect(
        sid, data.question, db, user, set(data.faculty_document_ids)
    )
    query = concepts(data.question)
    cap = {"quick": 1, "5-mark": 3, "10-mark": 6, "revision-notes": 4}[data.mode]
    comparison = bool(
        re.search(r"(?i)\b(compare|difference|vs|versus|between)\b", data.question)
    )
    parts = [
        concepts(part)
        for part in re.split(
            r"(?i)\b(?:vs\.?|versus|and|with)\b", data.question, maxsplit=2
        )
        if concepts(part)
    ]
    if comparison and len(parts) > 1:
        cap = max(cap, len(parts))
    # Search more broadly than the display cap for supported worked examples.
    chosen = rank(data.question, theories, cap)
    covered: set[str] = set()
    for candidate in chosen:
        covered |= candidate.words & query
    sufficient = bool(query and chosen and len(covered) / len(query) >= 0.6)
    if (
        sufficient
        and len(query) == 1
        and re.match(
            r"(?i)^(?:explain|define|describe|what (?:is|are))\b", data.question.strip()
        )
    ):
        # A possessive-only mention ("the agent's destination") is related
        # evidence, not an answer to a definition request.
        plain_mentions = [
            concepts(re.sub(r"(?i)\b\w+[’']s\b", "", candidate.hit.excerpt)) & query
            for candidate in chosen
        ]
        sufficient = any(plain_mentions)
    if comparison and len(parts) > 1:
        # A complete comparison needs evidence of both topics, not only one.
        sufficient = sufficient and all(
            len(part & covered) / len(part) >= 0.6 for part in parts
        )
    solving = bool(SOLUTION_REQUEST.search(data.question))
    worked = False
    if solving:
        givens = re.sub(r"(?i)\b\d+\s*marks?\b", "", data.question)
        numerical = NUMBERS.findall(givens)
        labels = set(re.findall(r"(?<!\w)[A-Z](?!\w)", givens))

        def compatible_givens(excerpt: str) -> bool:
            supplied = iter(NUMBERS.findall(excerpt))
            # Same order for explicit given values (subtraction, path traversal,
            # etc. are not commutative). Never infer an unseen problem.
            return all(number in supplied for number in numerical) and labels.issubset(
                set(re.findall(r"(?<!\w)[A-Z](?!\w)", excerpt))
            )

        examples = rank(
            data.question,
            [
                c
                for c in theories
                if WORKED.search(c.hit.excerpt) and compatible_givens(c.hit.excerpt)
            ],
            cap,
        )
        worked = bool(
            examples and query and len(examples[0].words & query) / len(query) >= 0.75
        )
        if worked:
            chosen = examples
        sufficient = sufficient and worked
    if not sufficient:
        # Questions in PYQs can establish exam relevance, never an answer.
        papers.sort(
            key=lambda hit: (
                -len(query & concepts(hit.excerpt)),
                -(hit.paper_year or 0),
                str(hit.document_id),
                hit.page,
            )
        )
        matches = [c.hit for c in chosen[:2]]
        if not matches:
            matches = papers[:2]
        if solving:
            help_text = (
                "No matching worked solution was found in the attached notes. "
                "Add a solved example with the same givens or ask for a concept explanation; "
                "I won't invent a calculation or claim the old answer is correct for this problem."
            )
        else:
            help_text = (
                "The attached theory notes do not provide enough matching evidence to answer this question. "
                "Add relevant notes or a reviewed transcription. A question in a past paper is not a verified answer."
            )
        sections = [AnswerSection(heading="More evidence needed", text=help_text)]
        if matches and chosen:
            sections.append(
                AnswerSection(
                    heading="Related notes (not a complete answer)",
                    text="\n\n".join(
                        f"{hit.excerpt} [{i + 1}]" for i, hit in enumerate(matches)
                    ),
                )
            )
        elif matches:
            sections.append(
                AnswerSection(
                    heading="Question evidence only",
                    text="\n\n".join(
                        f"{hit.excerpt} [{i + 1}]" for i, hit in enumerate(matches)
                    ),
                )
            )
        return ExamAnswer(
            question=data.question,
            mode=data.mode,
            status="insufficient",
            sections=sections,
            sources=matches,
            disclaimer="Local source retrieval only; no verified worked answer or external model was used.",
        )
    return ExamAnswer(
        question=data.question,
        mode=data.mode,
        status="grounded",
        sections=note_sections(data.mode, chosen, worked),
        sources=[c.hit for c in chosen],
        disclaimer=(
            "Extractive draft from your attached notes. Check citation pages and lecturer expectations; "
            "mark labels guide answer length, not a grading guarantee. "
            "Worked examples are retrieved, not independently solved. "
            "This is local retrieval, not an externally generated or fine-tuned model answer."
        ),
    )


@router.post("/subjects/{sid}/answer")
def answer(data: AnswerInput, sid: UUID, db: DB, user: User) -> ExamAnswer:
    return build_answer(data, sid, db, user)
