"use client";
import { useRef, useState, useEffect, useCallback } from "react";
import { usePathname } from "next/navigation";
import {
  ArrowUp,
  Copy,
  History as Clock,
  Mic,
  Paperclip,
  Plus,
  Square,
  BookMarked,
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { Models, api, ApiError, message } from "@/lib/api";
import { receive } from "@/lib/stream";
import { languages } from "./language";
import { useStudent } from "./student";
import { activeLab } from "./lab";
import { Card, Rich } from "./responses";
import { RunTrail } from "./run-trail";
import { PromptTextarea } from "./prompt-textarea";
import "./chat.css";

interface Props {
  draft: string;
  setDraft: (value: string) => void;
  language: string;
  setLanguage: (value: string) => void;
  thread: string;
  setThread: (id: string) => void;
  close: () => void;
}
const suggestions = [
  "How do I compare two search paths?",
  "What makes a heuristic useful?",
  "What should I study next?",
  "Show my progress",
];
export function Chat({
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
  const [status, configure] = useState<Models["Availability"]>();
  const [mode, select] = useState("local");
  const [privateSubjects, setPrivateSubjects] = useState<
    { id: string; title: string }[]
  >([]);
  const [privateSubject, choosePrivateSubject] = useState("");
  useEffect(() => {
    if (path !== "/exam" && path !== "/assistant") return;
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
  }, [account.id, path]);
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
  const end = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (pending || messages.length)
      end.current?.scrollIntoView({ block: "nearest" });
  }, [pending, messages.length]);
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
          ? "Gemini unavailable. Use local course search."
          : message(e),
    );
  }, []);
  const refresh = useCallback(
    async (id: string, offset = 0) => {
      const token = ++revision.current;
      if (!id) return;
      load(true);
      try {
        const h = await access<Models["History"]>(
          "/conversations/" + id + "?offset=" + offset,
        );
        if (token !== revision.current) return;
        display((old) => (offset ? [...h.messages, ...old] : h.messages));
        showMore(h.messages.length === 40);
        const latest = h.messages.at(-1);
        if (!offset && latest) {
          const run = await access<Models["Run"]>("/runs/" + latest.run_id);
          if (token === revision.current) focusTopic(run.topic_id);
        }
      } catch (e) {
        report(e);
      } finally {
        if (token === revision.current) load(false);
      }
    },
    [access, report],
  );
  useEffect(() => {
    access<Models["Availability"]>("/ai/status").then(configure).catch(report);
    return () => controller.current?.abort();
  }, [access, report]);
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
  async function send(question: string) {
    if (!question.trim() || running || controller.current) return;
    fail("");
    notify("");
    inspection.current++;
    trace([]);
    start(true);
    ask(question);
    setDraft("");
    stopping.current = false;
    runId.current = crypto.randomUUID();
    const abort = new AbortController();
    controller.current = abort;
    let id = thread;
    let pendingEvents: Models["PublicEvent"][] = [];
    let frame: number | undefined;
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
          lab: path.startsWith("/lab") ? activeLab.current : undefined,
          page: path.split("/")[1] as Models["Ask"]["page"],
          topic: !privateSubject && topicId ? current?.id : undefined,
          subject: privateSubject ? null : params.get("subject"),
          personal_subject_id: privateSubject || null,
          use_ai: !privateSubject && mode !== "local",
          advanced: !privateSubject && mode === "advanced",
        },
        account.id,
        AbortSignal.any([abort.signal, AbortSignal.timeout(150000)]),
        (event) => {
          runId.current = event.run_id;
          if (event.status === "cancelled" && !stopping.current) {
            notify("Connection interrupted. Your draft is ready to retry.");
            setDraft(question);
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
    } catch (e) {
      if (!stopping.current) {
        report(e);
        setDraft(question);
      }
    } finally {
      flushEvents();
      controller.current = null;
      start(false);
      ask("");
      if (id) await refresh(id);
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
  async function feedback(id: string, rating: number) {
    try {
      await access("/ai/feedback", "POST", { run_id: id, rating });
      notify("Feedback recorded");
    } catch (e) {
      report(e);
    }
  }
  async function inspect(id: string) {
    const ticket = ++inspection.current;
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
  return (
    <div className="conversation">
      <div className="chatBar">
        <span><span className="chat-heading-mark"><BookMarked size={20}/></span><span className="chat-heading-copy"><b>Study assistant</b><small>Ask, explore, and verify your sources.</small></span></span>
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
        <span className="chat-mode"><i aria-hidden="true"/>{mode === "local" ? "Local search" : mode === "advanced" ? "Advanced Gemini" : "Gemini"}</span>
      </div>
      {loading && <p role="status">Loading messages…</p>}
      {!messages.length && !pending && !loading && (
        <div className="chat-empty">
          <div className="empty-signature"><span aria-hidden="true"><BookMarked size={22}/></span><div className="eyebrow">CORTEX / Study</div></div>
          <h2>What are you learning?</h2>
          <p className="my-3">
            {available
              ? "Choose local tools or opt in to Gemini below."
              : "Gemini is unavailable. Search course passages and use your workspace tools locally."}
          </p>
          <div className="idea-list">{suggestions.map((q) => (
            <button
              className="idea"
              key={q}
              onClick={() => {
                setDraft(q);
                field.current?.focus();
              }}
            >
              <span>{q}</span><ArrowUpRight size={16} aria-hidden="true"/>
            </button>
          ))}</div>
        </div>
      )}
      {more && messages.length > 0 && (
        <button
          className="link"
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
            <div className="response-meta"><span className="response-mark"><BookMarked size={15}/></span><strong>Cortex</strong><small>{m.mode} · {m.status} · {m.language}</small></div>
            <div className="answer-reading"><Rich text={m.body} /></div>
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
              <button
                aria-label="Copy response"
                onClick={() =>
                  navigator.clipboard
                    .writeText(m.body)
                    .then(() => notify("Copied"))
                    .catch(report)
                }
              >
                <Copy size={15} />
              </button>
              {m.status === "completed" && (
                <>
                  <button
                    aria-label="Helpful"
                    onClick={() => feedback(m.run_id, 1)}
                  >
                    <ThumbsUp size={15} />
                  </button>
                  <button
                    aria-label="Not helpful"
                    onClick={() => feedback(m.run_id, -1)}
                  >
                    <ThumbsDown size={15} />
                  </button>
                </>
              )}
              {m.status === "failed" && (
                <button
                  disabled={running}
                  onClick={() => send(messages[i - 1]?.body ?? "")}
                >
                  Retry
                </button>
              )}
              <button
                disabled={running}
                onClick={() => void inspect(m.run_id)}
              >
                Inspect run
              </button>
            </div>
            {!running && eventRun === m.run_id && <RunTrail events={events}/>}
          </article>
        ),
      )}
      {pending && (
        <>
          <p className="question">{pending}</p>
          <div className="streaming-response">
            <RunTrail events={events} live />
            {partialAnswer && <div className="answer-reading"><Rich text={partialAnswer}/></div>}
            {!!events.length && <span className="sr-only" role="status">{events.filter(e => e.kind !== "answer.delta").at(-1)?.summary}</span>}
          </div>
        </>
      )}
      {thread && !running && messages.length > 0 && (
        <button
          className="link"
          onClick={() => {
            setDraft("Show prerequisites for this topic");
            field.current?.focus();
          }}
        >
          Explore prerequisites →
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      <details>
        <summary>Privacy & provider</summary>
        <p>
          Messages are saved to your account. Inactive conversations expire
          after {status?.retention_days ?? 30} days on the next chat. Gemini
          receives your question, relevant course passages, language, style and
          limited recent Gemini history. Saved notes stay local. Avoid personal
          data.
        </p>
        <p>
          {status?.model} · {status?.retrieval} · {status?.state} ·{" "}
          {status?.chunks} indexed sections
        </p>
        <select
          className="field"
          aria-label="Response mode"
          value={mode}
          disabled={running}
          onChange={(e) => select(e.target.value)}
        >
          <option value="local">Local tools and search</option>
          <option value="ai" disabled={!available}>
            Gemini tutoring
          </option>
          <option value="advanced" disabled={!available}>
            Advanced Gemini
          </option>
        </select>
      </details>
      <form
        ref={end}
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
              onChange={(e) => choosePrivateSubject(e.target.value)}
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
          value={draft}
          maxLength={2000}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Ask about a topic or your progress…"
          aria-label="Draft question"
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.shiftKey &&
              !e.nativeEvent.isComposing
            ) {
              e.preventDefault();
              void send(draft);
            }
          }}
        />
        <div className="composer-actions">
          <div className="composer-context"><BookOpen size={15}/><span>{privateSubject?"Private sources":"Course sources"}</span></div>
          <button type="button" disabled aria-label="Attachments unavailable" title="Use the document library to add sources">
            <Paperclip size={18} />
          </button>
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
          <button type="button" disabled aria-label="Microphone unavailable" title="Use the live studio for microphone features">
            <Mic size={18} />
          </button>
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
              disabled={!draft.trim() || loading}
              aria-label="Send question"
            >
              <ArrowUp size={20} />
            </button>
          )}
        </div>
      </form>
      <div className="composer-footnote"><span>Enter to send · Shift+Enter for a new line</span><span>{draft.length}/2000 <ChevronRight size={12} aria-hidden="true"/></span></div>
    </div>
  );
}
