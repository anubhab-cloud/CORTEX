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
from .ensemble import REVIEW_SYSTEM, order, request_answer
from .general_tutor import general_answer
from .provider import SYSTEM, Answer, Gemini, Provider
from .retrieval import Source, relevant_concept_hits, retrieve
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


def generate_ensemble(
    cfg: Settings, prompt: str, hits: list[Source], w: Writer, advanced: bool
) -> Generator[PublicEvent, None, bool]:
    """Only publish after distinct-provider review; no unverified partial stream."""
    remaining = order(cfg, advanced)
    draft: Answer | None = None
    author = ""
    cited: list[Source] = []
    while remaining:
        name = remaining.pop(0)
        yield w.emit("generation.started", f"Drafting with {name}", provider=name)
        try:
            current = request_answer(cfg, name, prompt, SYSTEM, w.meter)
            cited = validate(current.citations, hits)
            if not cited:
                raise ValueError("No supporting evidence")
            for paragraph in current.paragraphs:
                safe_paragraph(paragraph)
            # Keep the reviewer input bounded, including the answer.
            if len(current.model_dump_json().encode()) > 8000:
                raise ValueError("Draft too large to review")
            draft, author = current, name
            break
        except Exception:  # noqa: BLE001 - sanitize provider failures
            w.meter.uncertain = True
            yield w.emit("tool.completed", f"{name} draft unavailable", provider=name)
    if draft is None:
        return False
    review_prompt = json.dumps(
        {"context": json.loads(prompt), "candidate": draft.model_dump()},
        ensure_ascii=False,
    )
    for name in remaining:
        yield w.emit(
            "tool.started", f"Checking draft against sources with {name}", provider=name
        )
        try:
            verdict = request_answer(cfg, name, review_prompt, REVIEW_SYSTEM, w.meter)
        except Exception:  # noqa: BLE001 - sanitize provider failures
            w.meter.uncertain = True
            yield w.emit("tool.completed", f"{name} review unavailable", provider=name)
            continue
        if verdict.paragraphs != ["SUPPORTED"] or sorted(verdict.citations) != sorted(
            draft.citations
        ):
            yield w.emit(
                "tool.completed", f"{name} did not support the draft", provider=name
            )
            return False
        # Reauthorize the run before any visible answer. The model's agreement is
        # a second check, not proof of truth; citations remain independently validated.
        validate(verdict.citations, hits)
        yield w.emit("tool.completed", f"{name} supported the draft", provider=name)
        w.mode = f"ensemble · {author} + {name} · lexical"
        for paragraph in draft.paragraphs:
            yield w.emit(
                "answer.delta",
                "Reviewed paragraph",
                delta=("\n\n" if w.body else "") + paragraph,
            )
        w.blocks.append(Passage(sources=cited))
        yield w.emit(
            "citation.validated",
            "Validated source IDs; independently reviewed",
            count=len(cited),
        )
        return True
    return False


GREETINGS = {
    "en": "Hi! I'm your study assistant. Ask me a specific topic, request a worked example, or ask what to study next. I’ll check your course first; general AI is optional.",
    "hi": "नमस्ते! मैं आपका अध्ययन सहायक हूँ। कोई विषय या उदाहरण पूछें, या पूछें कि आगे क्या पढ़ना है। मैं पहले आपके पाठ्यक्रम में खोजूँगा; सामान्य AI वैकल्पिक है।",
    "hinglish": "Hi! Main tumhara study assistant hoon. Kisi topic, worked example ya aage kya padhna hai, woh poochho. Pehle course check karunga; general AI optional hai.",
    "bn": "নমস্কার! আমি তোমার পড়াশোনার সহায়ক। কোনো বিষয়, উদাহরণ বা এরপর কী পড়বে তা জানতে চাও। প্রথমে তোমার কোর্স দেখব; সাধারণ AI ঐচ্ছিক।",
    "kn": "ನಮಸ್ಕಾರ! ನಾನು ನಿಮ್ಮ ಅಧ್ಯಯನ ಸಹಾಯಕ. ವಿಷಯ, ಉದಾಹರಣೆ ಅಥವಾ ಮುಂದೆ ಏನು ಓದಬೇಕೆಂದು ಕೇಳಿ. ಮೊದಲು ನಿಮ್ಮ ಪಠ್ಯಕ್ರಮವನ್ನು ಪರಿಶೀಲಿಸುತ್ತೇನೆ; ಸಾಮಾನ್ಯ AI ಐಚ್ಛಿಕ.",
}
ACKNOWLEDGEMENTS = {
    "en": "You're welcome. What would you like to learn next?",
    "hi": "कोई बात नहीं। आप आगे क्या सीखना चाहेंगे?",
    "hinglish": "Koi baat nahi. Aage kya seekhna chahoge?",
    "bn": "স্বাগতম। এরপর কী শিখতে চাও?",
    "kn": "ಸ್ವಾಗತ. ಮುಂದೆ ಏನು ಕಲಿಯಲು ಬಯಸುತ್ತೀರಿ?",
}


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
        if ask.page == "assistant":
            normalized = ask.question.strip().casefold().rstrip(".!?")
            if re.fullmatch(
                r"(?:hi+|he+y+|hello+|namaste|namaskar|good (?:morning|afternoon|evening)|how are you|hola|kaise ho|kya haal|नमस्ते|नमस्कार|हाय|कैसे हो|হ্যালো|নমস্কার|কেমন আছো|ಹಲೋ|ನಮಸ್ಕಾರ|ಹೇಗಿದ್ದೀರಿ)(?:[ ,]+(?:cortex|bro|there|bhai))?",
                normalized,
            ):
                w.mode = "workspace"
                yield w.emit(
                    "answer.delta",
                    "Greeting",
                    delta=GREETINGS[w.run.language],
                )
                yield w.finish()
                return
            if re.fullmatch(
                r"(?:thanks?|thank you|okay|ok|got it|great|yes|cool|nice|hello assistant|धन्यवाद|शुक्रिया|ठीक है|shukriya|theek hai|ধন্যবাদ|ঠিক আছে|ಧನ್ಯವಾದಗಳು|ಸರಿ)",
                normalized,
            ):
                w.mode = "workspace"
                yield w.emit(
                    "answer.delta",
                    "Conversation",
                    delta=ACKNOWLEDGEMENTS[w.run.language],
                )
                yield w.finish()
                return
        intent = route(ask.question, general_ai=ask.general_ai)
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
            ensemble = (
                intent == "tutor" and ask.use_ai and cfg.ai_provider == "ensemble"
            )
            if intent == "tutor" and ask.use_ai and not ensemble:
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
                focus = (
                    topic
                    if len(named) == 1 or (not named and follow and not ask.general_ai)
                    else None
                )
                if (
                    ask.page == "assistant"
                    and (ask.general_ai or not topic)
                    and re.fullmatch(
                        r"(?:explain|tell me|show me|help me|help|explain more|tell me more|explain it|give an example|more details|simplify it|make it simpler)[.!?]*",
                        ask.question.strip(),
                        re.IGNORECASE,
                    )
                ):
                    yield w.emit(
                        "answer.delta",
                        "Clarification",
                        delta="Which topic should I explain? Include its name and whether you want a simple definition, example, or exam-style answer.",
                    )
                    continue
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
                if (
                    ask.page == "assistant"
                    and mode == "lexical"
                    and not named
                    and not focus
                    and not ask.topic
                ):
                    hits = relevant_concept_hits(ask.question, hits)
                w.retrieval = w.elapsed() - start
                w.mode = mode
                yield w.emit(
                    "retrieval.completed",
                    "Retrieved enrolled passages",
                    count=len(hits),
                    mode=mode,
                    duration_ms=w.retrieval,
                )
                if not hits and ask.general_ai and intent in {"tutor", "search"}:
                    yield from general_answer(w, ask, cfg)
                elif not hits:
                    yield w.emit(
                        "answer.delta",
                        "Insufficient evidence",
                        delta=(
                            "No relevant approved source found for this question. Your course library may not cover it. I haven’t sent your question to an AI provider; you can choose general AI for a broader explanation, or name a course topic."
                            if ask.page == "assistant"
                            and cfg.general_ai_ready
                            and not ask.use_ai
                            else "No relevant approved source found for this question. Try naming a topic in your course or opening a lesson."
                        ),
                    )
                elif provider or ensemble:
                    w.mode = "gemini · " + mode if provider else "ensemble · " + mode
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
                        if follow and not ensemble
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
                    if ensemble:
                        with w.engine.begin() as db:
                            w.active(db)
                            reserve(db, w.user, cfg, rid, "ensemble")
                        w.called = True
                        if not (
                            yield from generate_ensemble(
                                cfg,
                                json.dumps(data, ensure_ascii=False),
                                allowed,
                                w,
                                ask.advanced,
                            )
                        ):
                            w.mode = "local fallback · " + mode
                            yield w.emit(
                                "tool.completed",
                                "Independent review unavailable or unsupported; using course evidence",
                            )
                            evidence = select_evidence(allowed, named)
                            if evidence:
                                if len(named) > 1:
                                    yield w.emit(
                                        "answer.delta",
                                        "Course comparison",
                                        delta=f"Course evidence covers {len(evidence)} of {len(named)} requested topics.",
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
                            else:
                                yield w.emit(
                                    "answer.delta",
                                    "Insufficient evidence",
                                    delta="No usable approved passage was found.",
                                )
                    elif provider:
                        yield from generate(
                            provider, json.dumps(data, ensure_ascii=False), allowed, w
                        )
                else:
                    evidence = select_evidence(hits, named)
                    if (
                        not evidence
                        and ask.general_ai
                        and intent in {"tutor", "search"}
                    ):
                        yield from general_answer(w, ask, cfg)
                        continue
                    if not evidence:
                        yield w.emit(
                            "answer.delta",
                            "Insufficient evidence",
                            delta="No usable approved passage was found for the requested topic. Try a more specific course concept, or choose general AI when available.",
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
