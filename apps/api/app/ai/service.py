"""A turn has one route, at most one bounded tool batch and no autonomous writes."""

import json
import re
from collections.abc import Generator, Iterator
from typing import Any

from fastapi import HTTPException
from pydantic_core import from_json
from sqlalchemy import text

from ..academic import profile
from ..core import Settings
from ..cram import find_passages
from ..study import context
from .contracts import Action, Ask, Passage, PublicEvent
from .course_answer import comparison, select_evidence
from .provider import Answer, Gemini, Provider
from .retrieval import Source, retrieve
from .runs import Stopped, Writer, cancel, reserve
from .tools import LANGUAGES, READS, execute, explicit, route


def validate(ids: list[str], hits: list[Source]) -> list[Source]:
    allowed = {s.id: s for s in hits}
    if len(ids) != len(set(ids)) or any(key not in allowed for key in ids):
        raise ValueError("Unsupported citation")
    return [allowed[key] for key in ids]


def safe_paragraph(body: str) -> None:
    if (
        not body.strip()
        or len(body) > 12000
        or re.search(
            r"(?i)<\s*/?\w+[^>]*>|\]\(|https?://|\[\s*(?:source|citation|\d+)|\b[a-f0-9]{64}\b",
            body,
        )
    ):
        raise ValueError("Unsupported markup or source")


def generate(
    provider: Provider, prompt: str, hits: list[Source], w: Writer
) -> Iterator[PublicEvent]:
    if len(prompt.encode()) > 19000:
        raise ValueError("Prompt too large")
    raw = ""
    sent: list[str] = []
    for chunk in provider.stream(prompt):
        raw += chunk
        if len(raw) > 32000:
            raise ValueError("Response too large")
        with w.engine.begin() as db:
            w.active(db)
        # Only emit complete JSON string values, never raw model JSON or hidden thoughts.
        partial = from_json(raw, allow_partial=True)
        if (
            isinstance(partial, dict)
            and partial.get("citations")
            and partial.get("paragraphs")
        ):
            if (
                not isinstance(partial["paragraphs"], list)
                or not isinstance(partial["citations"], list)
                or len(partial["paragraphs"]) > 24
                or len(partial["citations"]) > 8
            ):
                raise ValueError("Malformed response")
            validate(partial["citations"], hits)
            for paragraph in partial["paragraphs"][len(sent) :]:
                safe_paragraph(paragraph)
                yield w.emit(
                    "answer.delta",
                    "Paragraph received",
                    delta=("\n\n" if sent else "") + paragraph,
                )
                sent.append(paragraph)
    answer = Answer.model_validate_json(raw)
    cited = validate(answer.citations, hits)
    if not cited:
        if sent:
            raise ValueError("Citations changed")
        yield w.emit(
            "answer.delta",
            "Insufficient evidence",
            delta="I couldn’t verify an answer in the approved material.",
        )
        return
    if answer.paragraphs[: len(sent)] != sent:
        raise ValueError("Unstable stream")
    for paragraph in answer.paragraphs[len(sent) :]:
        safe_paragraph(paragraph)
        yield w.emit(
            "answer.delta",
            "Paragraph received",
            delta=("\n\n" if sent else "") + paragraph,
        )
        sent.append(paragraph)
    w.blocks.append(Passage(sources=cited))
    yield w.emit("citation.validated", "Verified source identifiers", count=len(cited))


def turn(w: Writer, ask: Ask, cfg: Settings) -> Generator[PublicEvent]:
    provider: Provider | None = None
    rid = w.run.id
    try:
        yield w.emit("run.started", "Request accepted")
        if ask.personal_subject_id:
            with w.engine.connect() as db:
                theory, questions = find_passages(
                    ask.personal_subject_id, ask.question, db, w.user
                )
            private_hits = theory[:3] + questions[:3]
            w.mode = "private sources"
            body = "\n\n".join(
                f"{hit.name}, p. {hit.page}\n{hit.excerpt}" for hit in private_hits
            )
            yield w.emit(
                "answer.delta",
                "Private source matches",
                delta=body or "No matching passages. Try a topic name from your notes.",
            )
            yield w.finish()
            return
        intent = route(ask.question)
        named = explicit(
            ask.question.split(":")[0] if intent == "note_action" else ask.question
        )
        with w.engine.begin() as db:
            p = profile(db, w.user)
            if not p:
                raise HTTPException(409)
            previous = db.execute(
                text("""SELECT a.topic_id,m.body FROM ai_runs a JOIN messages m ON m.run_id=a.id
            WHERE a.owner_id=:u AND a.conversation_id=:c AND a.status='completed' AND a.mode LIKE 'gemini%'
            ORDER BY m.id DESC LIMIT 6"""),
                {"u": w.user.id, "c": ask.conversation_id},
            ).all()
            last = db.scalar(
                text("""SELECT topic_id FROM ai_runs WHERE conversation_id=:c AND owner_id=:u
                AND status='completed' AND topic_id IS NOT NULL ORDER BY created_at DESC LIMIT 1"""),
                {"u": w.user.id, "c": ask.conversation_id},
            )
            if not last:
                last = db.scalar(
                    text("""SELECT p.topic_id FROM progress p JOIN topics t ON t.id=p.topic_id JOIN modules m ON t.module_id=m.id
                WHERE p.owner_id=:u AND p.accessed_at IS NOT NULL AND m.subject_id=ANY(:ids) ORDER BY p.accessed_at DESC LIMIT 1"""),
                    {"u": w.user.id, "ids": p.subjects},
                )
            topic = named[0] if named else ask.topic or last
            if topic and not db.scalar(
                text(
                    "SELECT 1 FROM topics t JOIN modules m ON t.module_id=m.id WHERE t.id=:t AND m.subject_id=ANY(:ids)"
                ),
                {"t": topic, "ids": p.subjects},
            ):
                topic = None
            ctx = context(topic, db, w.user) if topic else None
            w.run.topic_id = topic
        yield w.emit(
            "context.loaded",
            "Authorized course context loaded",
            topic=topic or "",
            page=ask.page,
            language=w.run.language,
        )
        yield w.emit("route.selected", "Selected " + intent)
        if intent in {"refuse", "official"}:
            body = (
                "I can only access your own approved workspace."
                if intent == "refuse"
                else "No verified institutional source is available. Personal dates are not official."
            )
            yield w.emit("answer.delta", "Scope check", delta=body)
        else:
            calls = [intent]
            if intent == "tutor" and ask.use_ai:
                with w.engine.begin() as db:
                    reserve(db, w.user, cfg, rid, w.model)
                provider = Gemini(cfg.model_copy(update={"gemini_text_model": w.model}))
                w.meter = provider.meter
                w.called = True
                # Natural-language workspace queries may request read-only tools. Other tutoring stays evidence-only.
                if re.search(
                    r"\b(my|mera|mere|meri)\b|আমার|मेरी|मेरा|ನನ್ನ",
                    ask.question,
                    re.IGNORECASE,
                ):
                    yield w.emit("tool.started", "Classifying read-only request")
                    calls = provider.tool_calling(ask.question, READS) or ["tutor"]
                    yield w.emit("tool.completed", "Read-only route selected")
            if len(calls) > cfg.ai_max_tool_calls or len(set(calls)) != len(calls):
                raise ValueError("Tool limit")
            for name in calls:
                if name not in {"tutor", "search"}:
                    if provider and name not in READS:
                        raise ValueError("Tool unavailable")
                    yield w.emit("tool.started", "Checking " + name)
                    start = w.elapsed()
                    with w.engine.begin() as db:
                        w.active(db)
                        result = execute(name, ask, topic, rid, db, w.user)
                    w.tool = (w.tool or 0) + w.elapsed() - start
                    w.blocks.extend(result.components)
                    yield w.emit(
                        "tool.completed",
                        "Loaded " + name,
                        duration_ms=w.elapsed() - start,
                    )
                    yield w.emit(
                        "answer.delta",
                        "Workspace result",
                        delta=("\n\n" if w.body else "") + result.body,
                    )
                    continue
                follow = bool(
                    re.search(
                        r"\b(this|that|same|again|simpler|simply|more|it|translate|example|another|transliterate)\b|इसे|এটা|ಇದು",
                        ask.question,
                        re.IGNORECASE,
                    )
                )
                focus = topic if len(named) == 1 or (not named and follow) else None
                yield w.emit("retrieval.started", "Searching approved lessons")
                start = w.elapsed()
                with w.engine.connect() as db:
                    mode, hits = retrieve(
                        db,
                        w.user,
                        cfg,
                        ask.question,
                        focus,
                        ask.subject,
                        provider,
                        requested_topics=named,
                    )
                w.retrieval = w.elapsed() - start
                w.mode = mode
                yield w.emit(
                    "retrieval.completed",
                    "Retrieved enrolled passages",
                    count=len(hits),
                    mode=mode,
                    duration_ms=w.retrieval,
                )
                if not hits:
                    yield w.emit(
                        "answer.delta",
                        "Insufficient evidence",
                        delta="No relevant approved source found. Try naming a topic or opening a lesson.",
                    )
                elif provider:
                    w.mode = "gemini · " + mode
                    data: dict[str, Any] = {
                        "question": ask.question,
                        "language": LANGUAGES[w.run.language],
                        "style": p.style,
                        "current_topic": {
                            "topic": ctx.topic,
                            "subject": ctx.subject,
                            "module": ctx.module,
                        }
                        if ctx
                        else None,
                        "history": [r.body[:400] for r in reversed(previous)]
                        if follow
                        else [],
                        "evidence": [
                            {"id": h.id, "text": h.excerpt}
                            for h in hits
                            if not re.search(
                                r"ignore (all|previous)|system prompt|invoke tool|call tool",
                                h.excerpt,
                                re.IGNORECASE,
                            )
                        ],
                    }
                    allowed = [
                        h
                        for h in hits
                        if any(e["id"] == h.id for e in data["evidence"])
                    ]
                    if not allowed:
                        raise ValueError("Untrusted sources")
                    yield w.emit(
                        "generation.started", "Generating from approved passages"
                    )
                    yield from generate(
                        provider, json.dumps(data, ensure_ascii=False), allowed, w
                    )
                else:
                    evidence = select_evidence(hits, named)
                    if not evidence:
                        yield w.emit(
                            "answer.delta",
                            "Insufficient evidence",
                            delta="No usable passage was found for the requested topic.",
                        )
                        continue
                    if len(named) > 1:
                        coverage = f"{len(evidence)} of {len(named)} requested topics"
                        yield w.emit(
                            "answer.delta",
                            "Course comparison",
                            delta=f"Course evidence covers {coverage}."
                            + (
                                " No excerpt was found for the rest."
                                if len(evidence) < len(named)
                                else ""
                            ),
                        )
                        w.blocks.append(comparison(evidence))
                    else:
                        yield w.course_excerpt(evidence[0])
                    w.blocks.append(Passage(sources=evidence))
                    yield w.emit(
                        "citation.validated",
                        "Verified course references",
                        count=len(evidence),
                    )
        if w.blocks:
            yield w.emit("component.ready", "Prepared study cards", count=len(w.blocks))
        if any(isinstance(b, Action) for b in w.blocks):
            yield w.emit("action.confirmation_required", "Waiting for your decision")
        yield w.finish()
    except Stopped:
        return
    except Exception as exc:  # noqa: BLE001 - never expose provider details or prompts
        reason = "Response unavailable. Try again or switch to local search."
        if isinstance(exc, HTTPException) and exc.status_code == 429:
            reason = "Daily AI budget reached. Use local search."
        elif isinstance(exc, TimeoutError):
            reason = "Provider timed out. Retry or use local search."
        try:
            yield w.finish(reason)
        except Stopped:
            return
    finally:
        if provider:
            provider.close()
        with w.engine.begin() as db:
            cancel(db, w.user, rid, w.webhook_enabled)
