"""Small-corpus hybrid retrieval. Authorize before scoring or returning excerpts."""

import math
import re
from collections import Counter
from collections.abc import Iterator, Sequence
from hashlib import sha256

from pydantic import BaseModel
from sqlalchemy import Connection, text

from ..auth import Account
from ..core import Settings
from ..database import pool
from .provider import Gemini, Provider
from .section_model import learned_preference, section_kind


class Source(BaseModel):
    id: str
    resource_id: str | None
    course_id: str
    subject_id: str
    topic_id: str
    title: str
    section: str
    version: int
    excerpt: str
    page: int | None = None


def split(value: str, cfg: Settings) -> Iterator[str]:
    for start in range(0, len(value), cfg.chunk_size - cfg.chunk_overlap):
        yield value[start : start + cfg.chunk_size]
        if start + cfg.chunk_size >= len(value):
            break


def ingest(db: Connection, cfg: Settings, provider: Provider | None = None) -> int:
    rows = (
        db.execute(
            text("""SELECT t.id,t.title,t.definition,t.term,t.example,m.title module,s.title subject,s.description,c.version
    FROM topics t JOIN modules m ON m.id=t.module_id JOIN subjects s ON s.id=m.subject_id JOIN courses c ON c.id=s.course_id""")
        )
        .mappings()
        .all()
    )
    # Old versions can share a section hash. Retire them before the unique-key insert.
    db.execute(
        text("""DELETE FROM knowledge_chunks k WHERE NOT EXISTS (
    SELECT 1 FROM topics t JOIN modules m ON m.id=t.module_id JOIN subjects s ON s.id=m.subject_id
    JOIN courses c ON c.id=s.course_id WHERE t.id=k.topic_id AND c.version=k.version)
    OR (k.resource_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM resources r
    WHERE r.id=k.resource_id AND r.approved AND r.topic_id=k.topic_id))""")
    )
    keep = []
    for row in rows:
        header = f"{row.subject} / {row.module} / {row.title}"
        sections: list[tuple[str, str, str | None]] = [
            ("Definition", row.definition, None),
            ("Example", row.example, None),
            ("Terminology", row.term, None),
            ("Subject", row.description, None),
        ]
        sections.extend(
            (r.title, r.body, r.id)
            for r in db.execute(
                text(
                    "SELECT id,title,body FROM resources WHERE approved AND topic_id=:t"
                ),
                {"t": row.id},
            )
        )
        for section, value, rid in sections:
            for part in split(value, cfg):
                body = f"{header} • {section}\n{part}"
                digest = sha256(body.encode()).hexdigest()
                key = sha256(
                    f"{row.id}:{rid}:{row.version}:{digest}".encode()
                ).hexdigest()
                keep.append(key)
                db.execute(
                    text("""INSERT INTO knowledge_chunks(id,topic_id,resource_id,section,version,body,content_hash)
                VALUES(:id,:t,:r,:s,:v,:b,:h) ON CONFLICT DO NOTHING"""),
                    {
                        "id": key,
                        "t": row.id,
                        "r": rid,
                        "s": section,
                        "v": row.version,
                        "b": body,
                        "h": digest,
                    },
                )
    db.execute(
        text("DELETE FROM knowledge_chunks WHERE NOT(id=ANY(:keys))"), {"keys": keep}
    )
    if provider:
        missing = db.execute(
            text("""SELECT id,body FROM knowledge_chunks WHERE model IS DISTINCT FROM :m
        OR cardinality(embedding) IS DISTINCT FROM :n"""),
            {"m": cfg.gemini_embedding_model, "n": cfg.embedding_dimension},
        ).all()
        for item in missing:
            vector = provider.embed("title: CORTEX | text: " + item.body)
            db.execute(
                text("UPDATE knowledge_chunks SET embedding=:v,model=:m WHERE id=:id"),
                {"v": vector, "m": cfg.gemini_embedding_model, "id": item.id},
            )
    return len(keep)


JOIN = """ FROM knowledge_chunks k JOIN topics t ON t.id=k.topic_id JOIN modules m ON m.id=t.module_id
JOIN subjects s ON s.id=m.subject_id JOIN courses c ON c.id=s.course_id AND c.version=k.version
JOIN enrollments e ON e.subject_id=s.id LEFT JOIN resources r ON r.id=k.resource_id AND r.topic_id=t.id
WHERE e.owner_id=:u AND (k.resource_id IS NULL OR r.approved) """
COLUMNS = """SELECT k.id,k.resource_id,s.course_id,s.id subject_id,t.id topic_id,t.title,k.section,k.version,k.body excerpt"""


def source(db: Connection, user: Account, key: str) -> Source | None:
    row = (
        db.execute(text(COLUMNS + JOIN + " AND k.id=:id"), {"u": user.id, "id": key})
        .mappings()
        .first()
    )
    return Source.model_validate(row) if row else None


def cosine(a: list[float], b: list[float]) -> float:
    norm = math.hypot(*a) * math.hypot(*b)
    if not norm or not math.isfinite(norm):
        return 0
    return sum(x * y for x, y in zip(a, b, strict=True)) / norm


STOP = {
    "the",
    "and",
    "or",
    "to",
    "a",
    "an",
    "my",
    "show",
    "explain",
    "please",
    "what",
    "how",
    "are",
    "is",
    "me",
    "in",
    "of",
    "with",
    "give",
    "does",
    "can",
    "you",
    "this",
    "it",
    "compare",
    "difference",
    "between",
    "about",
    "more",
    "for",
    "same",
    "topic",
    "simpler",
    "simple",
    "hindi",
    "english",
    "kannada",
    "bengali",
    "hinglish",
    "kya",
    "hai",
    "aur",
    "mein",
}


def terms(value: str) -> set[str]:
    value = re.sub(r"\ba\*", "astar", value.lower())
    return {w for w in re.findall(r"\w+", value) if len(w) > 1 and w not in STOP}


# Expand only established course terminology, never external content or credentials.
ALIASES = (
    (r"\b(?:breadth[ -]first(?: search)?|bfs)\b", " bfs breadth first "),
    (r"\b(?:depth[ -]first(?: search)?|dfs)\b", " dfs depth first "),
    (r"\b(?:uniform[ -]cost(?: search)?|ucs)\b", " ucs uniform cost "),
    (r"\ba(?:\*|[ -]star\b)", " astar "),
    (r"\bquantif(?:ier|iers|ication)\b", " quantifier "),
)
QUERY_STOP = STOP | {
    "vs",
    "versus",
    "example",
    "examples",
    "definition",
    "define",
    "meaning",
    "algorithm",
    "work",
    "works",
    "working",
    "explain",
    "clearly",
    "batao",
    "samjhao",
    "ka",
    "ki",
    "ke",
    "kaise",
    "kuch",
    "do",
    "does",
    "an",
    "would",
    "could",
    "give",
    "find",
    "tomorrow",
    "please",
    "calculated",
    "का",
    "की",
    "के",
    "उदाहरण",
    "क्या",
    "है",
    "और",
    "में",
    "समझाओ",
    "এর",
    "উদাহরণ",
    "কী",
    "এবং",
    "ಉದಾಹರಣೆ",
    "ಮತ್ತು",
}


def normalized_terms(value: str) -> set[str]:
    value = value.casefold()
    for pattern, replacement in ALIASES:
        value = re.sub(pattern, replacement, value)
    # Keep Indic combining marks together with their letters.
    tokens = re.findall(r"[\w\u0900-\u097f\u0980-\u09ff\u0c80-\u0cff]+", value)
    return {
        t[:-1]
        if t.isascii() and len(t) > 4 and t.endswith("s") and not t.endswith("ss")
        else t
        for t in tokens
        if len(t) > 1 and t not in QUERY_STOP
    }


def relevant_concept_hits(query: str, hits: list[Source]) -> list[Source]:
    """Abstain when lexical retrieval only matched a generic part of a concept.

    Do not change rank scores or named-topic retrieval. For an unpinned English
    concept, consider substantive query vocabulary across each candidate topic,
    not incidental matches such as "search" in "binary search tree".
    """
    if not query.isascii():
        return hits
    conversational = {
        "make",
        "useful",
        "two",
        "different",
        "help",
        "tell",
        "detail",
        "detailed",
        "good",
        "better",
        "understand",
        "learning",
        "learn",
        "about",
        "explain",
        "step",
        "step-by-step",
        "study",
        "quick",
        "quickly",
        "short",
        "brief",
        "basic",
        "basics",
        "simply",
        "ai",
        "concept",
        "concepts",
        "mean",
        "meanings",
        "really",
        "exactly",
    }
    wanted = normalized_terms(query) - conversational
    if len(wanted) < 2:
        return hits
    coverage: dict[str, set[str]] = {}
    for hit in hits:
        coverage.setdefault(hit.topic_id, set()).update(
            wanted & normalized_terms(hit.title + " " + hit.excerpt)
        )
    required = max(2, math.ceil(len(wanted) / 2))
    return [hit for hit in hits if len(coverage[hit.topic_id]) >= required]


def section_preference(query: str) -> str | None:
    if re.search(r"\bexamples?\b|उदाहरण|উদাহরণ|ಉದಾಹರಣೆ", query, re.IGNORECASE):
        return "Example"
    if re.search(r"\b(definition|define|meaning)\b", query, re.IGNORECASE):
        return "Definition"
    return None


def rank_sources(
    query: str,
    candidates: Sequence[tuple[Source, float]],
    cfg: Settings,
    *,
    focused: bool = False,
    requested_topics: Sequence[str] = (),
    title_weight: float | None = None,
    section_weight: float | None = None,
    use_learned: bool = True,
) -> list[Source]:
    """Rank authorized passages, preserving multiple explicitly requested topics."""
    title_weight = cfg.ai_rank_title_weight if title_weight is None else title_weight
    section_weight = (
        cfg.ai_rank_section_weight if section_weight is None else section_weight
    )
    words = normalized_terms(query)
    # Inverse topic frequency: repeated course metadata must not dominate evidence.
    topic_terms: dict[str, set[str]] = {}
    prepared: list[tuple[Source, float, set[str], set[str]]] = []
    for item, semantic in candidates:
        title = normalized_terms(item.title)
        body = normalized_terms(item.excerpt.split("\n", 1)[-1])
        topic_terms.setdefault(item.topic_id, set()).update(title | body)
        prepared.append((item, semantic, title, body))
    freq = Counter(word for group in topic_terms.values() for word in group)
    weights = {word: math.log1p(len(topic_terms) / (1 + freq[word])) for word in words}
    total = sum(weights.values()) or 1.0

    def coverage(tokens: set[str]) -> float:
        return sum(weights[word] for word in words & tokens) / total

    # Prefer a requested example/definition, but never admit irrelevant passages.
    preferred = section_preference(query)
    if preferred is None and use_learned and cfg.ai_learned_section:
        preferred = learned_preference(query)
    requested = set(requested_topics)
    scored: list[tuple[float, Source]] = []
    for item, semantic, title, body in prepared:
        if len(requested) > 1 and item.topic_id not in requested:
            continue
        title_score = coverage(title)
        body_score = coverage(body | normalized_terms(item.section))
        lexical = coverage(title | body | normalized_terms(item.section))
        if focused:
            lexical = max(0.35, lexical)
        semantic_score = max(0.0, (semantic - 0.45) * 1.6)
        base = max(lexical, semantic_score)
        if base < cfg.ai_threshold:
            continue
        if (
            not focused
            and not (words & (title | body | normalized_terms(item.section)))
            and semantic_score < cfg.ai_threshold
        ):
            continue
        bonus = {"Definition": 0.12, "Example": 0.06, "Terminology": 0.02}.get(
            item.section, 0
        )
        score = (
            base
            + title_weight * title_score
            + 0.25 * body_score
            + bonus
            + semantic * 0.1
        )
        if preferred == section_kind(item.section):
            score += section_weight
        if item.section == "Subject":
            score -= 0.20
        scored.append((score, item))
    ranked = sorted(scored, key=lambda pair: (-pair[0], pair[1].id))
    hits: list[Source] = []
    seen: set[str] = set()

    def add(item: Source) -> None:
        key = item.excerpt.split("\n", 1)[-1]
        if len(hits) < cfg.ai_top_k and key not in seen:
            hits.append(item)
            seen.add(key)

    if len(requested) > 1:
        # Comparisons reserve one relevant definition per named topic before filling.
        for topic_id in dict.fromkeys(requested_topics):
            topic_hits = [item for _, item in ranked if item.topic_id == topic_id]
            if topic_hits:
                best = next(
                    (
                        item
                        for item in topic_hits
                        if section_kind(item.section) == (preferred or "Definition")
                    ),
                    topic_hits[0],
                )
                add(best)
    for _, item in ranked:
        add(item)
    return hits


def retrieve(
    db: Connection,
    user: Account,
    cfg: Settings,
    query: str,
    topic: str | None = None,
    subject: str | None = None,
    provider: Provider | None = None,
    *,
    requested_topics: Sequence[str] = (),
) -> tuple[str, list[Source]]:
    # Avoid transferring vectors on lexical-only requests (the default path).
    # At 768 dimensions × 2,000 chunks, this can avoid >1.5M float values.
    extra = ",k.embedding,k.model" if provider and cfg.ai_embeddings else ""
    rows = (
        db.execute(
            text(
                COLUMNS
                + extra
                + JOIN
                + " AND (CAST(:t AS text) IS NULL OR t.id=:t) AND (CAST(:s AS text) IS NULL OR s.id=:s) ORDER BY k.id LIMIT 2000"
            ),
            {"u": user.id, "t": topic, "s": subject},
        )
        .mappings()
        .all()
    )
    hybrid = bool(
        provider
        and cfg.ai_embeddings
        and rows
        and all(
            r.model == cfg.gemini_embedding_model
            and len(r.embedding or []) == cfg.embedding_dimension
            for r in rows
        )
    )
    vector = (
        provider.embed("task: search result | query: " + query)
        if provider and hybrid
        else []
    )
    candidates = [
        (Source.model_validate(r), cosine(vector, r.embedding) if vector else 0.0)
        for r in rows
    ]
    return ("hybrid" if hybrid else "lexical"), rank_sources(
        query, candidates, cfg, focused=bool(topic), requested_topics=requested_topics
    )


if __name__ == "__main__":
    settings = Settings()
    engine = pool(settings)
    if engine is None:
        raise SystemExit("Set DATABASE_URL")
    import sys

    client = (
        Gemini(settings) if "--embed" in sys.argv and settings.ai_embeddings else None
    )
    try:
        with engine.begin() as connection:
            print(ingest(connection, settings, client), "course chunks indexed")
    finally:
        if client:
            client.close()
        engine.dispose()
