"use client";
import { useRef, useState, useEffect, useCallback, useId } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import {
  ArrowUp,
  Copy,
  History as Clock,
  Mic,
  Plus,
  Square,
  ArrowUpRight,
  BookOpen,
  ChevronRight,
} from "lucide-react";
import { Models, api, ApiError, message } from "@/lib/api";
import { receive } from "@/lib/stream";
import { languages } from "./language";
import { useStudent } from "./student";
import { activeLab } from "./lab";
import { Card, Rich } from "./responses";
import { RunTrail } from "./run-trail";
import { PromptTextarea } from "./prompt-textarea";
import { BrowserDictation, dictationLocale } from "./browser-dictation";
import { ReadAloud, useSpeechReplies, SpeechRepliesControl } from "./read-aloud";
import { CortexMark, StudyArt, type StudyArtKind } from "./study-art";
import { FeedbackSlider, type Rating } from "./ui/feedback-slider";
import "./chat.css";

interface Props {
  embedded?: boolean;
  popup?: boolean;
  draft: string;
  setDraft: (value: string) => void;
  language: string;
  setLanguage: (value: string) => void;
  thread: string;
  setThread: (id: string) => void;
  close: () => void;
}
const suggestions: { prompt: string; art: StudyArtKind; kind: string }[] = [
  { prompt: "How do I compare two search paths?", art: "compare", kind: "Compare" },
  { prompt: "What makes a heuristic useful?", art: "recall", kind: "Understand" },
  { prompt: "What should I study next?", art: "plan", kind: "Plan" },
  { prompt: "Show my progress", art: "progress", kind: "Review" },
];
export function Chat({
  embedded = false,
  popup = false,
  draft,
  setDraft,
  language,
  setLanguage,
  thread,
  setThread,
  close,
}: Props) {
  const { account, profile, catalog, dashboard, run, busy } = useStudent();
  const path = usePathname();
  const assistantSurface = embedded || path === "/assistant";
  const disclosureId = useId();
  const voice = useSpeechReplies(account.id + path);
  const [status, configure] = useState<Models["Availability"] & { general_ai_ready?: boolean }>();
  const [mode, select] = useState("auto");
  const [statusChecking, setStatusChecking] = useState(true);
  const [statusUnavailable, setStatusUnavailable] = useState(false);
  const [historyNeedsRefresh, setHistoryNeedsRefresh] = useState(false);
  const [privateSubjects, setPrivateSubjects] = useState<
    { id: string; title: string }[]
  >([]);
  const [privateSubject, choosePrivateSubject] = useState("");
  useEffect(() => {
    if (path !== "/exam" && !assistantSurface) return;
    let active = true;
    void api<{ id: string; title: string }[]>(
      "/cram/subjects",
      "GET",
      undefined,
      account.id,
    )
      .then((items) => {
        if (active) setPrivateSubjects(items);
      })
      .catch(() => {
        if (active) setPrivateSubjects([]);
      });
    return () => {
      active = false;
    };
  }, [account.id, path, assistantSurface]);
  const [threads, list] = useState<Models["Thread"][]>([]),
    [query, search] = useState("");
  const [messages, display] = useState<Models["Message"][]>([]);
  const [events, trace] = useState<Models["PublicEvent"][]>([]);
  const [running, start] = useState(false),
    [error, fail] = useState(""),
    [notice, notify] = useState("");
  const [pending, ask] = useState(""),
    [loading, load] = useState(false);
  const field = useRef<HTMLTextAreaElement>(null),
    history = useRef<HTMLDetailsElement>(null);
  const controller = useRef<AbortController | null>(null),
    runId = useRef(""),
    stopping = useRef(false);
  const inspection = useRef(0);
  const activeQuestion = useRef<HTMLParagraphElement>(null);
  const transcriptRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Move to the question once, not to the composer when a long answer arrives
    // or when the reader requests earlier messages.
    if (!pending || !activeQuestion.current) return;
    const transcript = transcriptRef.current;
    if (!popup || !transcript) {
      activeQuestion.current.scrollIntoView({ block: "nearest" });
      return;
    }
    const question = activeQuestion.current.getBoundingClientRect();
    const region = transcript.getBoundingClientRect();
    if (question.bottom > region.bottom)
      transcript.scrollTop += question.bottom - region.bottom;
    else if (question.top < region.top)
      transcript.scrollTop += question.top - region.top;
  }, [pending, popup]);
  const revision = useRef(0);
  const topicId =
    typeof window === "undefined"
      ? null
      : new URLSearchParams(window.location.search).get("topic");
  const [focus, focusTopic] = useState<string | null>(null);
  const [more, showMore] = useState(false);
  const [offset, page] = useState(0);
  const current = catalog.graph.nodes.find(
    (t) => t.id === (topicId ?? focus ?? dashboard.last_topic),
  );
  const access = useCallback(
    <T,>(url: string, method = "GET", value?: unknown) =>
      api<T>(url, method, value, account.id),
    [account.id],
  );
  const report = useCallback((e: unknown) => {
    if (e instanceof ApiError && e.status === 401) {
      location.reload();
      return;
    }
    fail(
      e instanceof ApiError && e.status === 409
        ? "This action is stale or another turn is running. Reload the thread."
        : e instanceof ApiError && e.status === 503
          ? "AI provider unavailable. Use local course search."
          : message(e),
    );
  }, []);
  const refresh = useCallback(
    async (id: string, offset = 0) => {
      const token = ++revision.current;
      if (!id) return false;
      load(true);
      try {
        const h = await access<Models["History"]>(
          "/conversations/" + id + "?offset=" + offset,
        );
        if (token !== revision.current) return false;
        display((old) => (offset ? [...h.messages, ...old] : h.messages));
        showMore(h.messages.length === 40);
        const latest = h.messages.at(-1);
        if (!offset && latest) {
          // Conversation history is the durable answer; topic metadata is optional.
          void access<Models["Run"]>("/runs/" + latest.run_id).then(run => { if (token === revision.current) focusTopic(run.topic_id); }).catch(() => {});
        }
        return true;
      } catch (e) {
        report(e);
        return false;
      } finally {
        if (token === revision.current) load(false);
      }
    },
    [access, report],
  );
  const checkStatus = useCallback(async () => {
    setStatusChecking(true);
    setStatusUnavailable(false);
    try {
      configure(await access<Models["Availability"]>("/ai/status"));
    } catch {
      configure(undefined);
      setStatusUnavailable(true);
    } finally {
      setStatusChecking(false);
    }
  }, [access]);
  useEffect(() => {
    const timer = setTimeout(() => void checkStatus(), 0);
    return () => { clearTimeout(timer); controller.current?.abort(); };
  }, [checkStatus]);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      access<Models["Thread"][]>(
        "/conversations?q=" + encodeURIComponent(query) + "&offset=" + offset,
      )
        .then((x) => {
          if (active) list(x);
        })
        .catch(report);
    }, 180);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, access, report, thread, running, notice, offset]);
  useEffect(() => {
    if (!thread || controller.current) return;
    const timer = setTimeout(() => void refresh(thread), 0);
    return () => clearTimeout(timer);
  }, [thread, refresh]);
  function choose(id: string) {
    voice.reset();
    select("auto");
    setHistoryNeedsRefresh(false);
    revision.current++;
    inspection.current++;
    focusTopic(null);
    setThread(id);
    trace([]);
    ask("");
    display([]);
    fail("");
    notify("");
    load(!!id);
    if (history.current) history.current.open = false;
    if (id === thread) void refresh(id);
  }
  async function manage(remove: boolean) {
    const currentTitle =
      threads.find((t) => t.id === thread)?.title ?? "Study conversation";
    try {
      if (remove) {
        if (!confirm("Delete this conversation and its messages?")) return;
        await access("/conversations/" + thread, "DELETE");
        choose("");
      } else {
        const title = prompt("Conversation title", currentTitle)?.trim();
        if (title) {
          await access("/conversations/" + thread, "PUT", { title });
          search("");
          notify("Renamed · " + title);
        }
      }
    } catch (e) {
      report(e);
    }
  }
  async function send(question: string, explicitGeneral = false) {
    if (!question.trim() || loading || running || controller.current || historyNeedsRefresh || waitingForGeneral) return;
    if (explicitGeneral && !generalAvailable) return;
    const general = explicitGeneral || effectiveMode === "general";
    const speechTicket = voice.begin();
    let spokenAnswer = "";
    let completed = false;
    fail("");
    notify("");
    inspection.current++;
    trace([]);
    start(true);
    ask(question);
    // A consent retry on a previous response must not erase an unrelated draft.
    if (!explicitGeneral || draft.trim() === question.trim()) setDraft("");
    stopping.current = false;
    runId.current = crypto.randomUUID();
    const abort = new AbortController();
    controller.current = abort;
    let id = thread;
    let pendingEvents: Models["PublicEvent"][] = [];
    let frame: number | undefined;
    function recoverDraft() {
      // Keep anything the student typed while the previous answer streamed.
      if (field.current && !field.current.value.trim()) {
        setDraft(question);
        return true;
      }
      return false;
    }
    function flushEvents() {
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      if (!pendingEvents.length) return;
      const batch = pendingEvents;
      pendingEvents = [];
      trace((old) => [...old, ...batch]);
    }
    try {
      if (!id) {
        const created = await access<Models["Thread"]>(
          "/conversations",
          "POST",
          { title: question.replace(/\s+/g, " ").trim().slice(0, 75) },
        );
        id = created.id;
        setThread(id);
      }
      if (abort.signal.aborted) return;
      const params = new URLSearchParams(location.search);
      await receive(
        {
          question,
          conversation_id: id,
          request_id: runId.current,
          language: language as Models["Ask"]["language"],
          lab: !embedded && path.startsWith("/lab") ? activeLab.current : undefined,
          page: assistantSurface ? "assistant" : path.split("/")[1] as Models["Ask"]["page"],
          topic: !embedded && !general && !privateSubject && topicId ? current?.id : undefined,
          subject: embedded || general || privateSubject ? null : params.get("subject"),
          personal_subject_id: privateSubject || null,
          general_ai: general,
          use_ai: !general && (effectiveMode === "ai" || effectiveMode === "advanced"),
          advanced: !general && effectiveMode === "advanced",
        },
        account.id,
        AbortSignal.any([abort.signal, AbortSignal.timeout(150000)]),
        (event) => {
          runId.current = event.run_id;
          if (event.kind === "answer.delta") spokenAnswer += event.payload.delta;
          if (event.status === "completed") completed = true;
          if (event.status === "failed") {
            recoverDraft();
            notify("The answer was not completed. Review your draft and retry when ready.");
          }
          if (event.status === "cancelled" && !stopping.current) {
            notify(recoverDraft() ? "Connection interrupted. Your question is ready to retry." : "Connection interrupted. Your new draft was kept.");
          }
          pendingEvents.push(event);
          // Preserve every ordered event while limiting React work to one
          // update per animation frame during rapid streamed responses.
          if (["completed", "failed", "cancelled"].includes(event.status)) {
            flushEvents();
          } else if (frame === undefined) {
            frame = requestAnimationFrame(flushEvents);
          }
        },
      );
      if (completed && !stopping.current && !abort.signal.aborted) {
        voice.complete(speechTicket, spokenAnswer, dictationLocale(language === "auto" ? profile.language : language));
      }
    } catch (e) {
      if (!stopping.current) {
        report(e);
        recoverDraft();
      }
    } finally {
      flushEvents();
      controller.current = null;
      // Do not erase already-received output until durable history loads.
      // The user can reload the thread, without reposting the question.
      const synced = id ? await refresh(id) : true;
      if (synced) ask("");
      setHistoryNeedsRefresh(!synced);
      start(false);
    }
  }
  async function stop() {
    stopping.current = true;
    try {
      if (runId.current)
        await access("/runs/" + runId.current + "/cancel", "POST");
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 404)) report(e);
    } finally {
      controller.current?.abort();
      notify("Stopped");
    }
  }
  async function decide(id: string, action: string) {
    await run("/actions/" + id + "/" + action, "POST", {});
    await refresh(thread);
  }
  async function feedback(id: string, rating: Rating) {
    await access("/ai/feedback", "POST", { run_id: id, rating });
    display(old => old.map(m => m.role === "assistant" && m.run_id === id ? {...m, feedback: rating} : m));
  }
  async function inspect(id: string) {
    const ticket = ++inspection.current;
    if (events[0]?.run_id === id) {
      trace([]);
      return;
    }
    try {
      const result = await access<Models["PublicEvent"][]>("/runs/" + id + "/events");
      if (ticket === inspection.current) {
        trace(result);
        if (!result.length) notify("No recorded events for this answer.");
      }
    } catch (e) {
      if (ticket === inspection.current) report(e);
    }
  }
  const eventRun = events[0]?.run_id;
  const partialAnswer = events.filter((e) => e.kind === "answer.delta").map((e) => e.payload.delta).join("");
  const available =
    status && ["configured", "reachable"].includes(status.state);
  const generalAvailable = assistantSurface && !!status?.general_ai_ready && !privateSubject;
  // The visible default is course-first + safe general AI when the free
  // route is ready. Choosing course-only or a private subject overrides it.
  const effectiveMode = privateSubject ? "local" : mode === "auto" || mode === "general" ? (generalAvailable ? "general" : "local") : available ? mode : "local";
  const waitingForGeneral = assistantSurface && !privateSubject && mode === "auto" && statusChecking;
  const transcript = (
    <>
      <div className="chatBar">
        <span><span className="chat-heading-mark"><CortexMark size={26}/></span><span className="chat-heading-copy"><b>Study assistant</b><small>Ask, explore, and verify your sources.</small></span></span>
        <button
          title="New conversation"
          aria-label="New conversation"
          disabled={running}
          onClick={() => {
            choose("");
            setDraft("");
            field.current?.focus();
          }}
        >
          <Plus size={18} /><span className="new-chat-label">New chat</span>
        </button>
      </div>
      <details className="chat-history" ref={history}>
        <summary>
          <Clock className="inline mr-2" size={16} />
          Conversation history
        </summary>
        <input
          className="field mt-2"
          type="search"
          aria-label="Search conversations"
          placeholder="Find conversations"
          maxLength={100}
          value={query}
          onChange={(e) => {
            page(0);
            search(e.target.value);
          }}
        />
        {threads.map((t) => (
          <button
            key={t.id}
            disabled={running}
            className="thread"
            aria-pressed={thread === t.id}
            onClick={() => choose(t.id)}
          >
            {t.title}
          </button>
        ))}
        {!threads.length && <p>No matching conversations.</p>}
        <div className="flex justify-between">
          {offset > 0 && (
            <button className="link" onClick={() => page(offset - 30)}>
              Newer
            </button>
          )}
          {threads.length === 30 && (
            <button className="link" onClick={() => page(offset + 30)}>
              Older
            </button>
          )}
        </div>
        {thread && (
          <div className="flex gap-4">
            <button
              disabled={running}
              className="link"
              onClick={() => manage(false)}
            >
              Rename
            </button>
            <button
              disabled={running}
              className="link"
              onClick={() => manage(true)}
            >
              Delete conversation
            </button>
          </div>
        )}
      </details>
      <div className="contextLine">
        <span><BookOpen size={14}/>{current ? current.title : "My workspace"}</span>
        <span className="chat-mode"><i aria-hidden="true"/>{privateSubject ? "Private notes search" : effectiveMode === "local" ? "Local search" : effectiveMode === "general" ? "Course + general AI" : effectiveMode === "advanced" ? "Advanced AI" : "AI tutoring"}</span>
      </div>
      {assistantSurface && !privateSubject && (
        <div className="chat-answer-mode" role="group" aria-label="Study assistant answer mode">
          <div className="chat-answer-mode__choices">
            <button type="button" aria-pressed={effectiveMode !== "general"} disabled={running} onClick={() => select("local")}>Course sources</button>
            <button type="button" aria-pressed={effectiveMode === "general"} disabled={running || !generalAvailable} onClick={() => select("general")}>Course + general AI</button>
          </div>
          <p>{statusChecking ? "Checking general AI availability. Choose Course sources if you want to search immediately." : generalAvailable ? effectiveMode === "general" ? "General AI ready. Course sources come first; general explanations fill gaps and are clearly marked not course verified." : "Need help beyond your course? Choose general AI to allow your current question to be sent to Groq, or search your course first and choose it for one question." : "General AI is currently unavailable. Course search and your private sources still work."}</p>
          {!statusChecking && (!generalAvailable || statusUnavailable) && <button type="button" className="link" onClick={() => void checkStatus()}>Check general AI availability</button>}
        </div>
      )}
      <SpeechRepliesControl voice={voice} />
      {loading && <p role="status">Loading messages…</p>}
      {!messages.length && !pending && !loading && (
        <div className="chat-empty">
          <div className="empty-signature"><span aria-hidden="true"><CortexMark size={34}/></span><div className="eyebrow">CORTEX / Study</div></div>
          <h2>What are you learning?</h2>
          <p className="my-3">
            {available || generalAvailable
              ? "Ask for a worked example, compare two ideas, or pick a question below."
              : "Start with a course question. You can check the passages behind a course answer."}
          </p>
          <div className="idea-list">{suggestions.map(({prompt, art, kind}) => (
            <button
              className="idea"
              key={prompt}
              onClick={() => {
                setDraft(prompt);
                field.current?.focus();
              }}
            >
              <span className="idea-art"><StudyArt kind={art}/></span><span className="idea-copy"><small aria-hidden="true">{kind}</small><strong>{prompt}</strong></span><ArrowUpRight className="idea-arrow" size={16} aria-hidden="true"/>
            </button>
          ))}</div>
        </div>
      )}
      {more && messages.length > 0 && (
        <button
          className="link"
          disabled={loading || running}
          onClick={() => refresh(thread, messages.length)}
        >
          Earlier messages
        </button>
      )}
      {messages.map((m, i) =>
        m.role === "user" ? (
          <p key={m.id} className="question">
            {m.body}
          </p>
        ) : (
          <article key={m.id} className="response">
            <div className="response-meta"><span className="response-mark"><CortexMark size={21}/></span><strong>Cortex</strong><small>{m.mode} <span className="response-divider" aria-hidden="true">/</span> {m.status} <span className="response-divider" aria-hidden="true">/</span> {m.language}</small></div>
            <div className="answer-reading"><Rich text={m.body} /></div>
            {generalAvailable && !running && m.status === "completed" && !m.components.length && messages[i - 1]?.role === "user" && /(?:no relevant approved source|no usable approved passage|no course (?:source|passage)|no matching approved)/i.test(m.body) && (
              <div className="chat-general-offer">
                <p>Try a general explanation? Only this question will be sent to Groq, and the answer won’t be course verified. Do not send private information.</p>
                <button type="button" className="chat-general-retry" disabled={loading || historyNeedsRefresh} onClick={() => void send(messages[i - 1].body, true)}>Send this question to Groq <ArrowUpRight size={14} aria-hidden="true" /></button>
                <button type="button" className="link" onClick={() => { select("general"); setDraft(messages[i - 1].body); field.current?.focus(); notify("General AI selected. Review your question before sending to Groq."); }}>Ask general AI instead (edit question)</button>
              </div>
            )}
            {m.components.map((b, j) => (
              <Card
                key={j}
                block={b}
                decide={decide}
                busy={running || busy}
                navigate={close}
              />
            ))}
            <div className="chatTools">
              <ReadAloud compact text={m.body} locale={dictationLocale(language === "auto" ? profile.language : language)}/>
              <button
                aria-label="Copy response"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(m.body);
                    notify("Copied");
                  } catch {
                    notify("Clipboard unavailable. Select the answer text to copy it.");
                  }
                }}
              >
                <Copy size={15} />
              </button>
              {(m.status === "failed" || (m.mode.startsWith("General AI") && /temporarily unavailable|provider timed out|could not be validated|could not complete/i.test(m.body))) && (
                <button
                  disabled={running}
                  onClick={() => { setDraft(messages[i - 1]?.body ?? ""); field.current?.focus(); notify("Review your question and response mode before retrying."); }}
                >
                  Retry
                </button>
              )}
              <button
                disabled={running}
                aria-expanded={!running && eventRun === m.run_id}
                onClick={() => void inspect(m.run_id)}
              >
                {!running && eventRun === m.run_id ? "Hide run activity" : "Inspect run"}
              </button>
            </div>
            {m.status === "completed" && (
              <FeedbackSlider value={m.feedback ?? null} onSave={value => feedback(m.run_id, value)} />
            )}
            {!running && eventRun === m.run_id && <RunTrail events={events}/>}
          </article>
        ),
      )}
      {pending && (
        <>
          <p ref={activeQuestion} className="question">{pending}</p>
          <div className="streaming-response">
            <RunTrail events={events} live={running} />
            {partialAnswer && <div className="answer-reading"><Rich text={partialAnswer}/></div>}
            {!!events.length && <span className="sr-only" role="status">{events.filter(e => e.kind !== "answer.delta").at(-1)?.summary}</span>}
          </div>
        </>
      )}
      {thread && !running && messages.length > 0 && current && (
        <button
          className="link"
          onClick={() => {
            setDraft("Show prerequisites for " + current.title);
            field.current?.focus();
          }}
        >
          Explore prerequisites →
        </button>
      )}
      {historyNeedsRefresh && <div className="chat-alert" role="status">The connection interrupted history loading. Your received answer is retained above. <button type="button" className="link" disabled={loading || running} onClick={async () => { if (await refresh(thread)) { ask(""); setHistoryNeedsRefresh(false); fail(""); } }}>Reload conversation</button></div>}
      {error && <p className="chat-alert" role="alert"><strong>Couldn’t finish</strong> {error}</p>}
      {notice && <p role="status">{notice}</p>}
      <details>
        <summary>Privacy & provider</summary>
        <p>
          Messages are saved to your account. Inactive conversations expire
          after {status?.retention_days ?? 30} days on the next chat. AI mode
          sends your question, relevant approved course passages, language and style
          to the configured providers. Single-provider Gemini may use limited recent
          AI history. General AI sends only the current question to Groq when no relevant course passage is found. Private notes stay local. Avoid personal data.
        </p>
        {status && <p>{[status.general_ai_ready ? "General AI: ready (Groq)" : "General AI: not available", "Advanced AI: " + status.state, status.retrieval, typeof status.chunks === "number" ? `${status.chunks} indexed sections` : null].filter(Boolean).join(" · ")}</p>}
        <select
          className="field"
          aria-label="Response mode"
          value={effectiveMode}
          disabled={running || !!privateSubject}
          onChange={(e) => select(e.target.value)}
        >
          <option value="local">Local tools and search</option>
          {generalAvailable && <option value="general">Course + general AI (Groq)</option>}
          <option value="ai" disabled={!available}>
            AI tutoring
          </option>
          <option value="advanced" disabled={!available}>
            Advanced AI
          </option>
        </select>
        <p className="chat-provider-note">{privateSubject ? "Private-subject questions use your own matched passages only; external AI is not used." : generalAvailable ? "General AI uses approved course sources first, then Groq when sources are missing. General answers are not course verified." : available ? "Choose AI only if you consent to sending the described course context to the configured providers, including independent review when enabled." : "AI providers are not configured. Local course search and study tools remain available."}</p>
        {error && effectiveMode !== "local" && <button className="link" type="button" onClick={() => {select("local"); fail(""); notify("Local search selected. Review your draft and send again."); field.current?.focus();}}>Switch to local search</button>}
      </details>
    </>
  );
  const composer = (
    <>
      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
      >
        {!!privateSubjects.length && (
          <label className="block w-full">
            Answer from{" "}
            <select
              className="field max-w-full"
              disabled={running}
              value={privateSubject}
              onChange={(e) => { choosePrivateSubject(e.target.value); select("local"); }}
            >
              <option value="">Course and workspace</option>
              {privateSubjects.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title} · private sources
                </option>
              ))}
            </select>
          </label>
        )}
        <PromptTextarea
          field={field}
          maxHeight={popup ? 100 : undefined}
          value={draft}
          maxLength={2000}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={effectiveMode === "general" ? "Ask a question about anything, even outside your course…" : "Ask about a topic or your progress…"}
          aria-label="Draft question"
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing && e.nativeEvent.keyCode !== 229
            ) {
              e.preventDefault();
              void send(draft);
            }
          }}
        />
        <BrowserDictation locale={language === "auto" ? profile.language : language} disabled={running || loading} onTranscript={text => {
          const existing = field.current?.value ?? draft;
          setDraft([existing.trimEnd(), text].filter(Boolean).join(" ").slice(0, 2000));
          field.current?.focus();
        }} />
      <p id={disclosureId} className="composer-source-help composer-send-disclosure" aria-live="polite">
        {privateSubject ? "Private notes only. Your question and notes stay in CORTEX."
          : waitingForGeneral ? "Preparing general AI. You can choose Course sources to send now."
          : effectiveMode === "general" ? "By sending, you allow this question only to go to Groq if course sources don’t match. General answers aren’t course verified. Don’t include private information."
          : effectiveMode === "local" ? "Course-only search. No external AI receives this question."
          : "By sending, you allow your question and relevant approved course context to go to the configured AI providers."}
      </p>
        <div className="composer-actions">
          <div className="composer-context"><BookOpen size={15}/><span>{privateSubject?"Private sources":effectiveMode === "general" ? "Course + general AI" : "Course sources"}</span></div>
          <Link href="/live#documents" aria-label="Open private notes library" className="composer-library-link" title="Upload or search private PDFs in the notes library" onClick={close}><StudyArt kind="document"/><span>PDFs</span></Link>
          <select
            aria-label="Conversation language preference"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            <option value="auto">Auto · {languages[profile.language]}</option>
            {Object.entries(languages).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          {running ? (
            <button
              type="button"
              className="send"
              aria-label="Stop generation"
              onClick={stop}
            >
              <Square size={16} />
            </button>
          ) : (
            <button
              className="send"
              disabled={!draft.trim() || loading || historyNeedsRefresh || waitingForGeneral}
              aria-label="Send question"
              aria-describedby={disclosureId}
              title={effectiveMode === "general" ? "Send to course search, with general AI when needed" : "Send locally"}
            >
              <ArrowUp size={20} />
            </button>
          )}
        </div>
      </form>
    </>
  );
  const composerHelp = (
    <>
      <p className="composer-source-help">Upload or search PDFs in the <Link href="/live#documents" onClick={close}>notes library</Link>. To use them as assistant sources, add them to a <Link href="/exam" onClick={close}>private subject</Link> first.</p>
      <div className="composer-footnote"><span>Enter to send · Shift+Enter for a new line</span><Link className="voice-studio-link" href="/live" onClick={close}>Voice studio <Mic size={12} aria-hidden="true"/></Link><span>{draft.length}/2000 <ChevronRight size={12} aria-hidden="true"/></span></div>
    </>
  );
  return (
    <div className={popup ? "conversation conversation--popup" : "conversation"}>
      {popup ? (
        <>
          <div className="chat-popup-transcript" ref={transcriptRef} role="region" aria-label="Study conversation" tabIndex={0}>
            {transcript}
            {composerHelp}
          </div>
          <div className="chat-popup-composer">{composer}</div>
        </>
      ) : <>{transcript}{composer}{composerHelp}</>}
    </div>
  );
}
