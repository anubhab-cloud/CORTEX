"use client";
import { BookOpenText as HeadingIcon } from "lucide-react";
import { WorkspaceHeading } from "./workspace-heading";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Bookmark, Check, ArrowRight } from "lucide-react";
import { Models, Topic } from "@/lib/api";
import { route, useCourse } from "./desk";
import { Launcher } from "./assistant";
import "./learn.css";

function Save({ resource }: { resource: string }) {
  const { dashboard, run, busy } = useCourse();
  const saved = dashboard.bookmarks.includes(resource);
  return (
    <button
      className="link"
      disabled={busy}
      aria-pressed={saved}
      onClick={() => run("/bookmarks/" + resource, saved ? "DELETE" : "PUT")}
    >
      <Bookmark size={16} fill={saved ? "currentColor" : "none"} />
      {saved ? "Remove bookmark" : "Bookmark"}
    </button>
  );
}
export function Learn() {
  const params = useSearchParams(),
    id = params.get("topic");
  const { catalog, nodes, profile } = useCourse();
  const topic = nodes.find((t) => t.id === id);
  if (id)
    return topic ? (
      <Studio key={id} topic={topic} />
    ) : (
      <div className="academic">
        Topic unavailable.{" "}
        <Link className="link" href="/learn">
          View subjects
        </Link>
      </div>
    );
  const subject =
    catalog.subjects.find(
      (s) => s.id === (params.get("subject") ?? profile.subjects[0]),
    ) ?? catalog.subjects[0];
  if (!subject) return (
    <div className="academic">
      <WorkspaceHeading icon={HeadingIcon} section="Study" title="No courses available" description="Choose your enrolled subjects in settings or check again later." />
      <Link className="btn" href="/settings">Open settings</Link>
    </div>
  );
  return <SubjectBrowser key={subject.id} subject={subject} />;
}

function SubjectBrowser({subject}: { subject: Models["Subject"] }) {
  const params = useSearchParams();
  const { catalog, nodes, states, stats, title } = useCourse();
  const [q, setQ] = useState(""), [filter, select] = useState("All");
  const topics = nodes.filter((n) => n.subject_id === subject.id);
  const recent = topics
    .filter((t) => states.get(t.id)?.accessed_at)
    .sort(
      (a, b) =>
        Date.parse(states.get(b.id)!.accessed_at!) -
        Date.parse(states.get(a.id)!.accessed_at!),
    )[0];
  const next = recent ?? topics[0];
  const modules = catalog.modules.filter((m) => m.subject_id === subject.id);
  const matching = topics.filter(
    (t) =>
      [
        subject.title,
        subject.id,
        t.title,
        modules.find((m) => m.id === t.module_id)?.title,
        ...catalog.resources
          .filter((r) => r.topic_id === t.id)
          .map((r) => r.title),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q.toLowerCase()) &&
      (filter === "All" || filter === states.get(t.id)?.status),
  );
  return (
    <div className="academic">
      <WorkspaceHeading icon={HeadingIcon} section="Study / Synthetic curriculum" title={subject.title} description={subject.description}/>
      <div className="flex flex-wrap gap-2 my-6">
        {catalog.subjects.map((s) => (
          <Link
            key={s.id}
            className={"btn " + (s.id === subject.id ? "" : "secondary")}
            aria-current={s.id === subject.id ? "page" : undefined}
            href={"/learn?subject=" + s.id}
          >
            {s.id} · {s.title}
          </Link>
        ))}
      </div>
      {!next ? (
        <Link className="link" href="/settings">
          Edit preferences to enroll →
        </Link>
      ) : (
        <>
          <div className="row">
            <strong>{stats(topics.map((t) => t.id))} topics</strong>
            <Link className="link" href={route(next.id)}>
              {recent ? "Continue" : "Start"} · {next.title} →
            </Link>
          </div>
          <div className="row lesson-filters my-3">
            <input
              className="field flex-1"
              aria-label="Filter lessons"
              placeholder="Search this subject"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <select
              aria-label="Progress filter"
              className="field w-auto!"
              value={filter}
              onChange={(e) => select(e.target.value)}
            >
              {[
                "All",
                "Not started",
                "In progress",
                "Completed",
                "Needs revision",
              ].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </div>
          {!matching.length && (
            <section className="panel lesson-empty" aria-label="No matching topics">
              <h3>No matching topics.</h3>
              <p>Try a different phrase or clear the progress filter.</p>
              <button className="btn secondary" onClick={() => { setQ(""); select("All"); }}>Clear filters</button>
            </section>
          )}
          {modules.map((m, i) => {
            const group = matching.filter((t) => t.module_id === m.id);
            return group.length ? (
              <details
                key={m.id}
                open={
                  !!q ||
                  filter !== "All" ||
                  (params.get("module") ?? modules[0]?.id) === m.id
                }
              >
                <summary>
                  0{i + 1}　{m.title}　·　
                  {stats(
                    topics.filter((t) => t.module_id === m.id).map((t) => t.id),
                  )}
                </summary>
                {group.map((t) => (
                  <div key={t.id} className="panel mb-3">
                    <div className="row">
                      <Link className="link text-lg!" href={route(t.id)}>
                        {t.title} <ArrowRight size={16} />
                      </Link>
                      <small>{states.get(t.id)?.status}</small>
                    </div>
                    <p>
                      Prerequisites ·{" "}
                      {catalog.graph.edges
                        .filter((e) => e.target === t.id)
                        .map((e) => title(e.source))
                        .join(", ") || "None"}
                    </p>
                    {catalog.resources
                      .filter((r) => r.topic_id === t.id)
                      .map((r) => (
                        <div key={r.id} className="row">
                          <small>{r.title}</small>
                          <Save resource={r.id} />
                        </div>
                      ))}
                  </div>
                ))}
              </details>
            ) : null;
          })}
        </>
      )}
    </div>
  );
}

function Studio({ topic }: { topic: Topic }) {
  const { run, busy, profile, states, nodes, catalog, dashboard } = useCourse();
  const [lesson, set] = useState<Models["Lesson"]>(),
    [feedback, answer] = useState(""),
    [saved, status] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const id = topic.id,
    state = states.get(id)!;
  const note = dashboard.notes.find((n) => n.topic_id === id);
  const [draft, write] = useState<string>();
  const body = draft ?? note?.body ?? "";
  const group = nodes.filter((n) => n.subject_id === topic.subject_id),
    index = group.findIndex((n) => n.id === id);
  const modules = catalog.modules.filter(
    (m) => m.subject_id === topic.subject_id,
  );
  const active = modules.find((m) => m.id === topic.module_id)!;
  useEffect(() => {
    let active = true;
    void run<Models["Lesson"]>("/topics/" + id).then((x) => {
      if (active) {
        if (x) {
          set(x);
          void run("/topics/" + id + "/visit", "POST");
        } else setLoadFailed(true);
      }
    });
    return () => {
      active = false;
    };
  }, [id, run, loadAttempt]);
  if (!lesson)
    return (
      <div className="academic">
        <WorkspaceHeading icon={HeadingIcon} section="Study / Lesson" title={topic.title} />
        {loadFailed ? (
          <div className="panel lesson-empty">
            <p role="status">Lesson could not be loaded. Check your connection and try again.</p>
            <button className="btn" onClick={() => { setLoadFailed(false); setLoadAttempt((n) => n + 1); }}>Retry lesson</button>
          </div>
        ) : <p role="status">Opening lesson…</p>}
        <Link className="link" href={"/learn?subject=" + topic.subject_id}>Return to subjects</Link>
      </div>
    );
  const concept = (
    <section>
      <h3>Definition</h3>
      <p>{lesson.definition}</p>
    </section>
  );
  const example = (
    <section>
      <h3>Worked example</h3>
      <p>{lesson.example}</p>
      <div className="diagram">
        {lesson.diagram.map((v, i) => (
          <span key={i}>{v}</span>
        ))}
      </div>
    </section>
  );
  return (
    <div className="academic lesson">
      <div className="row mb-5">
        <Link href={"/learn?subject=" + topic.subject_id} className="link">
          ← {topic.subject_id} / {active.title}
        </Link>
        <small>
          {state.status} · {index + 1} of {group.length}
        </small>
      </div>
      <div className="reader">
        <aside className="outlineNav">
          {modules.map((m) => (
            <details key={m.id} open={m.id === active.id}>
              <summary>{m.title}</summary>
              {group
                .filter((n) => n.module_id === m.id)
                .map((n) => (
                  <Link
                    className={n.id === id ? "selected" : ""}
                    aria-current={n.id === id ? "page" : undefined}
                    href={route(n.id)}
                    key={n.id}
                  >
                    {states.get(n.id)?.completed ? "✓ " : ""}
                    {n.title}
                  </Link>
                ))}
            </details>
          ))}
        </aside>
        <div className="panel">
          <div className="eyebrow">Key term · {lesson.term}</div>
          <h1>{topic.title}</h1>
          <Link
            className="link"
            href={
              "/lab/" +
              (id.startsWith("01")
                ? "agents"
                : id.startsWith("03")
                  ? "logic"
                  : id.startsWith("04")
                    ? "inference"
                    : "search")
            }
          >
            Open AI Laboratory →
          </Link>
          {profile.style === "Examples first" ? (
            <>
              {example}
              {concept}
            </>
          ) : (
            <>
              {concept}
              {example}
            </>
          )}
          <section className="practice">
            <div className="row">
              <h3>Practice</h3>
              <small>
                {state.attempts} {state.attempts === 1 ? "attempt" : "attempts"}
              </small>
            </div>
            <p>{lesson.question}</p>
            {lesson.choices.map((v, i) => (
              <button
                className="btn secondary"
                disabled={busy}
                key={i}
                onClick={async () => {
                  const r = await run<Models["app__study__Result"]>(
                    "/topics/" + id + "/practice",
                    "POST",
                    { choice: i },
                  );
                  if (r)
                    answer(
                      r.correct ? "Correct." : "Try again. Review the example.",
                    );
                }}
              >
                {v}
              </button>
            ))}
            <p role="status">{feedback}</p>
          </section>
          <button
            className="btn mt-5"
            disabled={busy}
            onClick={() =>
              run("/progress/" + id, "PUT", { completed: !state.completed })
            }
          >
            <Check size={16} />
            {state.completed ? "Reopen topic" : "Mark complete"}
          </button>
        </div>
        <aside className="studyTools">
          <Launcher />
          <details open>
            <summary>Study tools</summary>
            {catalog.resources
              .filter((r) => r.topic_id === id)
              .map((r) => (
                <div key={r.id}>
                  <strong>{r.title}</strong>
                  <p>{r.body}</p>
                  <Save resource={r.id} />
                </div>
              ))}
            <Link className="link" href={"/knowledge?topic=" + id}>
              View prerequisites →
            </Link>
            {!state.difficult && (
              <button
                className="link"
                disabled={busy}
                onClick={() =>
                  run("/revision/" + id, "PUT", { difficult: true })
                }
              >
                Mark difficult
              </button>
            )}
            <button
              className="link"
              disabled={busy}
              onClick={() =>
                run(
                  "/revision/" + id,
                  state.revision ? "DELETE" : "PUT",
                  state.revision ? undefined : { difficult: false },
                )
              }
            >
              {state.revision ? "Finish revision" : "Add to revision"}
            </button>
          </details>
          <details open>
            <summary>Personal notes</summary>
            <textarea
              className="field"
              rows={5}
              aria-label="Personal note"
              value={body}
              maxLength={5000}
              placeholder="Write a reminder…"
              onChange={(e) => {
                write(e.target.value);
                status("");
              }}
            />
            <div className="row">
              <button
                className="link"
                disabled={busy || !body.trim()}
                onClick={async () => {
                  if (
                    await run<Models["Note"]>(
                      note ? "/notes/" + note.id : "/topics/" + id + "/notes",
                      note ? "PUT" : "POST",
                      { body },
                    )
                  )
                    status("Saved");
                }}
              >
                Save note
              </button>
              {note && (
                <button
                  className="link"
                  disabled={busy}
                  onClick={async () => {
                    if (confirm("Delete your note?")) {
                      await run("/notes/" + note.id, "DELETE");
                      write(undefined);
                      status("");
                    }
                  }}
                >
                  Delete note
                </button>
              )}
            </div>
            <small role="status">{saved}</small>
          </details>
        </aside>
      </div>
      <div className="row topicControls">
        {index > 0 ? (
          <Link className="link" href={route(group[index - 1].id)}>
            ← Previous
          </Link>
        ) : (
          <Link className="link" href="/learn">
            All subjects
          </Link>
        )}
        {index + 1 < group.length ? (
          <Link className="link" href={route(group[index + 1].id)}>
            Next topic →
          </Link>
        ) : (
          <Link className="link" href="/workspace">
            Dashboard →
          </Link>
        )}
      </div>
    </div>
  );
}
