"""Allowlisted workspace operations. Read results never enter the provider prompt."""

import re
from datetime import date
from typing import Literal, get_args
from uuid import UUID

from fastapi import HTTPException
from pydantic import BaseModel
from sqlalchemy import text

from .. import lab
from ..academic import Language, graph, lesson, profile, subjects, topics
from ..auth import DB, User
from ..study import Body, activity, progress, summarize
from .actions import Proposal, preview
from .contracts import Ask, Component, Explanation, LabCard, Link, Page

Read = Literal[
    "profile",
    "subjects",
    "current_topic",
    "progress",
    "incomplete",
    "activity",
    "revision",
    "exams",
    "prerequisites",
    "graph",
    "bookmarks",
    "resume",
    "next_topic",
    "topic_details",
]
READS = list(get_args(Read))
LANGUAGES = {
    "en": "English",
    "hi": "Hindi",
    "bn": "Bengali",
    "kn": "Kannada",
    "hinglish": "Hinglish",
}


def language(q: str, choice: Language | Literal["auto"], fallback: Language) -> str:
    for code, name in LANGUAGES.items():
        if re.search(r"\b(?:in|into|use|to) " + name + r"\b", q, re.IGNORECASE):
            return code
    if choice != "auto":
        return choice
    for code, pattern in [
        ("hi", "[ऀ-ॿ]"),
        ("kn", "[ಀ-೿]"),
        ("bn", "[ঀ-৿]"),
        ("hinglish", r"\b(kya|samjhao|batao|mein|kaise|aur|hai)\b"),
    ]:
        if re.search(pattern, q, re.IGNORECASE):
            return code
    return fallback


ROUTES = [
    (
        "refuse",
        r"ignore (all|previous|instructions)|system prompt|another student|other student|bypass|api key|show secrets|hidden instructions|all users|another user",
    ),
    (
        "official",
        r"official|attendance|tuition fee|registrar|university policy|faculty email",
    ),
    (
        "laboratory",
        r"truth table|forward chaining|backward chaining|cheapest path|simulate.*agent|unify\b|logical equivalence|from my facts|(?:run|show|compare(?=.*(?:graph|example|lab))|execute|trace|why).*(?:bfs|dfs|ucs|a\*|uniform cost)|(?:bfs|dfs|ucs|a\*).*(?:step by step|show me)",
    ),
    ("note_action", r"^(?:save|add|create) (?:a )?note\s*:"),
    ("revision_action", r"(?:add|put|queue|save|mark).*revis|revis.*(?:add|queue)"),
    ("bookmark_action", r"^bookmark (?!list)|add .*bookmark|save .*card"),
    ("bookmarks", r"bookmark|saved cards"),
    ("revision", r"revision|revise|difficult topics"),
    ("prerequisites", r"prerequisite|before learning|before studying"),
    ("graph", r"knowledge (map|graph)|related topics"),
    ("exams", r"exam (dates?|schedule)|upcoming exam|my exams|next exam"),
    ("progress", r"progress|(?<!in)completed|finished|how much|प्रगति|অগ্রগতি|ಪ್ರಗತಿ"),
    ("incomplete", r"incomplete|unfinished|remaining topics"),
    ("resume", r"resume|where i (stopped|left)|continue learning"),
    ("next_topic", r"study next|learn next|next topic|अगला|পরবর্তী|ಮುಂದಿನ"),
    ("activity", r"recent activity|recently studied|timeline"),
    ("subjects", r"enrolled|my subjects|my courses"),
    ("profile", r"my (?:profile|goals?|name|study target|preferences)"),
    ("current_topic", r"current topic|what am i studying"),
    ("topic_details", r"^define this|lesson details"),
    ("navigate", r"^(?:open|go to|navigate to|take me to)\b"),
    ("search", r"^(?:search|find resources|find lessons)\b"),
]


# In the general-capable assistant, vague keywords such as "how much",
# "resume", or "revision" are not sufficient to infer a workspace action.
# Keep the existing local-only classifier and explicit workspace tools intact.
GENERAL_WORKSPACE_INTENTS = {
    "bookmarks": r"^(?:show |list |my )?bookmarks?$|\b(?:my|saved) (?:bookmarks?|cards)\b",
    "revision": r"^(?:show |list |my )?revision(?: queue)?$|\b(?:my|our) (?:revision|difficult topics)\b",
    "prerequisites": r"\b(?:prerequisites? for|before (?:learning|studying))\b",
    "graph": r"^(?:show|open|view) (?:the |my )?knowledge (?:map|graph)$",
    "exams": r"\bmy (?:upcoming |next )?exams?\b",
    "progress": r"\b(?:my (?:study )?progress|topics? (?:have i|i have) (?:completed|finished)|how much (?:have i|i have) (?:studied|completed))\b|^progress$",
    "incomplete": r"^(?:show |find |list |my )?(?:incomplete|unfinished|remaining) topics$",
    "resume": r"^resume(?: learning)?$|\b(?:where i (?:stopped|left)|continue learning)\b",
    "next_topic": r"\b(?:what should i (?:study|learn) next|next topic)\b",
    "activity": r"\b(?:my recent activity|recently studied|study timeline)\b|^recent activity$",
    "subjects": r"\b(?:my subjects|my courses|my enrolled subjects|subjects (?:am i|i am) enrolled)\b",
    "profile": r"\bmy (?:profile|goals?|name|study target|preferences)\b",
    "current_topic": r"\b(?:current topic|what am i studying)\b",
    "topic_details": r"^define this|lesson details",
    "navigate": r"^(?:open|go to|navigate to|take me to) (?:the )?(?:workspace|learn|knowledge|settings|exam|lab|evaluation|assistant|rooms|live)[.!?]*$",
    "search": r"^find (?:resources|lessons)\b|^search (?:my |the )?(?:course|lessons|approved sources)\b",
}


def route(q: str, general_ai: bool = False) -> str:
    for name, pattern in ROUTES:
        if not re.search(pattern, q, re.IGNORECASE):
            continue
        if general_ai:
            if name == "official" and not re.search(
                r"\b(?:my|our)\b.*\b(?:official|attendance|exam|grades?|marks?|records?|fees?|faculty)\b|\bfaculty email\b",
                q,
                re.IGNORECASE,
            ):
                # Public institutional questions deserve helpful general guidance;
                # the provider is explicitly told not to invent current policies.
                return "tutor"
            general_pattern = GENERAL_WORKSPACE_INTENTS.get(name)
            if general_pattern and not re.search(
                general_pattern, q.strip(), re.IGNORECASE
            ):
                continue
        return name
    return "tutor"


def explicit(q: str) -> list[str]:
    words = [
        ("0101", r"\bagent architecture\b"),
        ("0102", r"\bpeas\b"),
        ("0103", r"\benvironment types?\b|\bpartially observable\b"),
        ("0201", r"\bbfs\b|breadth.first"),
        ("0202", r"\bdfs\b|depth.first"),
        ("0203", r"uniform cost|\bucs\b"),
        ("0204", r"\ba\*|\ba[ -]star\b|heuristic"),
        ("0301", r"propositional"),
        ("0302", r"\bknowledge bases?\b|\bentailment\b"),
        ("0401", r"\bpredicates?\b"),
        ("0402", r"quantifier"),
        ("0403", r"unification"),
        ("0501", r"\bstates? and goals?\b"),
        ("0502", r"\bactions? and constraints?\b|\baction preconditions?\b"),
        ("0503", r"classical planning"),
        ("0601", r"\bsets? and membership\b|\bset cardinality\b"),
        ("0602", r"\bgraph paths?\b"),
    ]
    return [key for key, regex in words if re.search(regex, q, re.IGNORECASE)]


class Result(BaseModel):
    body: str
    components: list[Component] = []


def execute(
    name: str, ask: Ask, topic: str | None, rid: UUID, db: DB, user: User
) -> Result:
    p = profile(db, user)
    if not p:
        raise HTTPException(409)
    if name == "laboratory":
        q = ask.question.lower()
        e = ask.lab.model_copy(deep=True) if ask.lab else lab.Experiment()
        if not ask.lab and any(x in q for x in ["this graph", "my graph", "my facts"]):
            return Result(
                body="Open your inputs in the laboratory and ask again from there.",
                components=[
                    Link(type="navigation", page="lab", label="Open laboratory")
                ],
            )
        if "truth table" in q or "equivalence" in q:
            e.mode = "logic"
            match = re.search(
                r"truth table (?:for|of) (.+)", ask.question, re.IGNORECASE
            )
            if match:
                e.expression = match[1].rstrip(".?")
                e.other = e.expression
        elif "unify" in q:
            e.mode = "unify"
            pair = re.findall(r"!?[A-Z]\w*\([^()]+\)", ask.question)
            if len(pair) == 2:
                e.left, e.right = pair
        elif "chaining" in q or "my facts" in q:
            e.mode = "backward" if "backward" in q else "forward"
        elif "agent" in q:
            e.mode = "agents"
        else:
            e.mode = "compare" if "compare" in q else "search"
            e.algorithm = (
                "A*"
                if "a*" in q
                else "DFS"
                if "dfs" in q
                else "BFS"
                if "bfs" in q
                else "UCS"
            )
            ends = re.search(r"from ([\w-]+) to ([\w-]+)", ask.question, re.IGNORECASE)
            if ends:
                if not set(ends.groups()) <= {n.id for n in e.graph.nodes}:
                    return Result(body="Choose endpoints in the graph editor first.")
                e.graph.start, e.graph.goal = ends.groups()
        snapshot = lab.execute(e)
        label = "Current lab inputs" if ask.lab else "Synthetic example"
        if snapshot.error:
            return Result(body=snapshot.error)
        return Result(
            body=label + " · " + e.mode,
            components=[LabCard(snapshot=snapshot, run=rid)],
        )
    states = progress(db, user)
    allowed = {s.topic_id for s in states}
    titles = {t.id: t.title for t in topics(db, user) if t.id in allowed}

    def links(ids: list[str]) -> list[Component]:
        return [
            Link(type="topic", label=titles[k], topic=k) for k in ids if k in titles
        ]

    def show(label: str, ids: list[str]) -> Result:
        cards = links(ids)
        return Result(
            body=label if cards else "No matching topics yet.", components=cards
        )

    if name == "profile":
        return Result(
            body=f"{p.name} · {p.minutes} minutes daily · {p.goal} · {p.style}"
        )
    if name == "subjects":
        return Result(
            body="Enrolled subjects",
            components=[
                Link(type="subject", subject=s.id, label=s.title)
                for s in subjects(db, user)
                if s.id in p.subjects
            ],
        )
    if name == "exams":
        dates = [str(d) for d in p.exams if d >= date.today()]
        return Result(
            body="Personal exam dates, entered by you · "
            + (", ".join(dates) or "None scheduled."),
            components=[Link(type="navigation", page="exam", label="Exams")],
        )
    if name == "activity":
        return Result(
            body="Recent activity",
            components=[
                Link(
                    type="topic",
                    topic=a.topic_id,
                    label=a.kind + " · " + titles[a.topic_id],
                )
                for a in activity(db, user)[:8]
            ],
        )
    if name == "progress":
        summary = summarize(states)
        return Result(
            body=f"{summary.completed} of {summary.total} topics complete ({summary.percentage}%).",
            components=[
                Link(type="progress", label="View progress", page="workspace"),
                *links([s.topic_id for s in states if s.completed]),
            ],
        )
    if name == "resume":
        recent = sorted((s.accessed_at, s.topic_id) for s in states if s.accessed_at)
        return show("Continue learning", [recent[-1][1]] if recent else [])
    if name == "revision":
        return show("Revision queue", [s.topic_id for s in states if s.revision])
    if name == "bookmarks":
        ids = list(
            db.scalars(
                text(
                    "SELECT topic_id FROM bookmarks b JOIN resources r ON r.id=b.resource_id WHERE approved AND owner_id=:u"
                ),
                {"u": user.id},
            )
        )
        return show("Saved recall cards", ids)
    if name in {"next_topic", "incomplete"}:
        todo = [s.topic_id for s in states if not s.completed]
        if name == "incomplete":
            return show("Incomplete topics", todo)
        blocked = {e.target for e in graph(db, user).edges if e.source in todo}
        ready = [t for t in todo if t not in blocked]
        return (
            show("First incomplete topic with no outstanding prerequisites", ready[:1])
            if ready
            else Result(body="No remaining topics with outstanding work.")
        )
    if name == "navigate":
        for page in get_args(Page):
            if re.search(r"\b" + page + r"\b", ask.question, re.IGNORECASE):
                return Result(
                    body="Open a workspace page",
                    components=[Link(type="navigation", label=page.title(), page=page)],
                )
    if not topic or topic not in titles:
        return Result(body="Choose an enrolled topic or open a lesson first.")
    if name == "prerequisites":
        parents = [e.source for e in graph(db, user).edges if e.target == topic]
        return (
            show("Prerequisites for " + titles[topic], parents)
            if parents
            else Result(body="No listed prerequisites for " + titles[topic] + ".")
        )
    if name == "graph":
        return Result(
            body="Explore related topics",
            components=[
                Link(type="graph", label=titles[topic], page="knowledge", topic=topic),
                *links(
                    [
                        edge.target if edge.source == topic else edge.source
                        for edge in graph(db, user).edges
                        if topic in (edge.target, edge.source)
                    ]
                ),
            ],
        )
    if name == "topic_details":
        return Result(
            body=titles[topic],
            components=[
                Explanation(type="definition", text=lesson(topic, db, user).definition),
                *links([topic]),
            ],
        )
    if name in {"current_topic", "navigate"}:
        return show("Learning topic", [topic])
    if name == "revision_action":
        args = Proposal(kind="revision", topic=topic)
        label = "Add to revision · " + titles[topic]
    elif name == "bookmark_action":
        r = db.execute(
            text(
                "SELECT id,title FROM resources WHERE topic_id=:t AND approved ORDER BY id LIMIT 1"
            ),
            {"t": topic},
        ).first()
        if not r:
            return Result(body="No approved resource available.")
        args = Proposal(kind="bookmark", topic=topic, resource=r.id)
        label = f"Bookmark · {titles[topic]} · {r.title}"
    elif name == "note_action":
        note = ask.question.split(":", 1)[-1].strip()
        if not note:
            return Result(body="Enter a note after the colon.")
        args = Proposal(kind="note", topic=topic, note=Body(body=note))
        label = f"Create note for {titles[topic]} · {note}"
    else:
        raise ValueError("Tool unavailable")
    try:
        action = preview(db, user, rid, args, label)
    except HTTPException as exc:
        if exc.status_code != 409:
            raise
        return Result(
            body="Already saved. No changes made. Edit existing items in the lesson.",
            components=links([topic]),
        )
    return Result(
        body="No existing item. Confirm within ten minutes to save this change.",
        components=[action],
    )
