"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

import { StudyGlyph } from "./study-glyph";
import { useStudent } from "./student";
import { GuideAssistantLink } from "./assistant";
import { useLanguage } from "./language";
import { Models } from "@/lib/api";
import "./academic.css";
import "./workspace-dashboard.css";
export const route = (topic: string) =>
  "/learn?topic=" + encodeURIComponent(topic);
export function useCourse() {
  const student = useStudent();
  const { dashboard, catalog } = student;
  const states = new Map(dashboard.progress.map((p) => [p.topic_id, p]));
  const nodes = catalog.graph.nodes.filter((t) => states.has(t.id));
  function stats(ids: string[]) {
    const done = ids.filter((id) => states.get(id)?.completed).length;
    return (
      done +
      " / " +
      ids.length +
      (done && done === ids.length ? " · Completed" : "")
    );
  }
  const title = (id: string) => nodes.find((n) => n.id === id)?.title ?? id;
  return { ...student, states, nodes, stats, title };
}
export function Results({
  query,
  close,
  hasPages,
}: {
  query: string;
  hasPages: boolean;
  close: () => void;
}) {
  const { run, profile } = useStudent();
  const [results, set] = useState<Models["Hit"][] | undefined>();
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      const hits = await run<Models["Hit"][]>(
        "/search?q=" + encodeURIComponent(query.trim()),
      );
      if (active) {
        set(hits);
        setFailed(hits === undefined);
      }
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, run, retry]);
  if (failed)
    return <div className="command-empty"><p>Could not load course results.</p><button className="link" onClick={() => { setFailed(false); setRetry((n) => n + 1); }}>Retry search</button></div>;
  if (!results)
    return <p className="command-empty" role="status">Searching course content…</p>;
  if (!results.length)
    return <p className="command-empty" role="status">{hasPages ? "No matching lessons or cards." : "No matches. Try a topic, page, or keyword."}</p>;
  return (
    <>
      <p className="command-group-label">Course results · {results.length}</p>
      {results.map((r) => (
        <Link
          key={r.kind + r.id}
          href={
            profile.subjects.includes(r.subject_id)
              ? r.topic_id
                ? route(r.topic_id)
                : "/learn?subject=" +
                  r.subject_id +
                  (r.kind === "Module" ? "&module=" + r.id : "")
              : "/settings"
          }
          onClick={close}
        >
          {r.title} ·{" "}
          {profile.subjects.includes(r.subject_id)
            ? r.kind
            : "Enroll in settings"}
        </Link>
      ))}
    </>
  );
}
export function Exams() {
  const { profile } = useStudent();
  const today = new Date().toLocaleDateString("sv-SE");
  const dates = profile.exams.filter((d) => d >= today).sort();
  return (
    <>
      <h3><StudyGlyph name="exam" size={23} /> Upcoming exams</h3>
      {dates.length ? (
        dates.map((d) => (
          <p key={d}>
            {new Date(d + "T12:00:00").toLocaleDateString(undefined, {
              dateStyle: "long",
            })}
          </p>
        ))
      ) : (
        <p>No upcoming exams.</p>
      )}
      <Link href="/settings">Manage dates →</Link>
    </>
  );
}
export { SettingsPage } from "./settings-page";

const FOCUS_SECONDS = 25 * 60;
function FocusTimer({ owner }: { owner: string }) {
  const key = "cortex.focus.timer." + owner;
  const [seconds, setSeconds] = useState(FOCUS_SECONDS);
  const [end, setEnd] = useState<number | null>(null);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "null");
      if (saved && typeof saved.seconds === "number") {
        queueMicrotask(() => {
          const running = typeof saved.end === "number" && saved.end > Date.now();
          setEnd(running ? saved.end : null);
          setSeconds(running ? Math.min(FOCUS_SECONDS, Math.ceil((saved.end - Date.now()) / 1000)) : saved.end ? 0 : Math.max(0, Math.min(FOCUS_SECONDS, saved.seconds)));
        });
      }
    } catch {}
  }, [key]);
  useEffect(() => {
    if (!end) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) {
        setEnd(null);
        try { localStorage.setItem(key, JSON.stringify({ seconds: 0, end: null })); } catch {}
      }
    };
    const timer = setInterval(tick, 200);
    const onVisible = () => tick();
    document.addEventListener("visibilitychange", onVisible);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [end, key]);
  const save = (remaining: number, deadline: number | null) => {
    setSeconds(remaining);
    setEnd(deadline);
    try { localStorage.setItem(key, JSON.stringify({ seconds: remaining, end: deadline })); } catch {}
  };
  const format = (n: number) => String(n).padStart(2, "0");
  return <section className="work-timer" aria-label="Focus timer">
    <h2>Focus timer</h2>
    <div className="work-clock" role="timer" aria-label="Time remaining">{format(Math.floor(seconds / 60))}:{format(seconds % 60)}</div>
    <button className="btn work-primary" type="button" onClick={() => {
      if (end) save(Math.max(0, Math.ceil((end - Date.now()) / 1000)), null);
      else { const remaining = seconds || FOCUS_SECONDS; save(remaining, Date.now() + remaining * 1000); }
    }}>{end ? "Pause focusing" : seconds === 0 ? "Start again" : seconds === FOCUS_SECONDS ? "Start focusing" : "Resume focusing"}</button>
    <button className="work-reset" type="button" onClick={() => save(FOCUS_SECONDS, null)}>Reset</button>
  </section>;
}

function Missions({ owner, day, topic }: { owner: string; day: string; topic?: {id:string; title:string} }) {
  const key = "cortex.missions." + owner + "." + day + "." + (topic?.id ?? "none");
  const [done, setDone] = useState<string[]>([]);
  const tasks = [
    ...(topic ? [{id:"lesson", label:"Read " + topic.title, href:route(topic.id)}, {id:"recall", label:"Try its recall card", href:route(topic.id)}] : [{id:"lesson", label:"Choose your first lesson", href:"/learn"}]),
    {id:"exam", label:"Rank your exam questions", href:"/exam#last-day"}
  ];
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(saved)) queueMicrotask(() => setDone(saved.filter((x): x is string => typeof x === "string")));
    } catch {}
  }, [key]);
  return <section className="work-missions" aria-label="Today's missions">
    <h2>Today’s missions</h2>
    <ul>{tasks.map(task=><li key={task.id}>
      <input type="checkbox" aria-label={task.label} checked={done.includes(task.id)} onChange={()=>{
        const next=done.includes(task.id) ? done.filter(item=>item!==task.id) : [...done, task.id];
        setDone(next);
        try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
      }}/>
      <Link href={task.href}>{task.label}</Link>
    </li>)}</ul>
    <strong aria-live="polite">{tasks.filter(task=>done.includes(task.id)).length} of {tasks.length} done</strong>
  </section>;
}

function AskCortex() {
  const { run } = useStudent();
  const [question, setQuestion] = useState("");
  const [availability, setAvailability] = useState<Models["Availability"] | null>();
  useEffect(() => {
    let active = true;
    void run<Models["Availability"]>("/ai/status").then(value=> { if (active) setAvailability(value ?? null); });
    return ()=>{ active=false; };
  }, [run]);
  return <section className="work-ask" aria-label="Draft a question">
    <h2>Stuck on something?</h2>
    <textarea aria-label="Ask about your course material" placeholder="Ask about your course material" value={question} maxLength={2000} onChange={event=>setQuestion(event.target.value)}/>
    {question.trim() ? <GuideAssistantLink text={question} label="Ask CORTEX" className="btn work-primary" onTransfer={()=>setQuestion("")}/> : <button className="btn work-primary" type="button" disabled>Ask CORTEX</button>}
    <p>{availability?.general_ai_ready ? "Course + general AI ready. Review and send in Study assistant." : "Course sources available. Review and send in Study assistant."}</p>
  </section>;
}

export function Dashboard() {
  const { profile: p, catalog, dashboard: d, nodes, states, title, account } = useCourse();
  const { t } = useLanguage();
  const next = nodes.find((n) => !states.get(n.id)?.completed);
  const current = nodes.find((n) => n.id === d.last_topic) ?? next ?? nodes[0];
  const resume = Boolean(current && current.id === d.last_topic);
  const recent = d.progress.filter((s) => s.accessed_at).sort((a,b) => Date.parse(b.accessed_at!) - Date.parse(a.accessed_at!)).slice(0,4);
  const revisions = d.progress.filter(s=>s.revision).sort((a,b)=>Number(b.difficult)-Number(a.difficult));
  const resources = catalog.resources.filter(r=>d.bookmarks.includes(r.id));
  const subjects = catalog.subjects.filter(s=>p.subjects.includes(s.id));
  const subjectName = subjects.find(s=>s.id===current?.subject_id)?.title ?? "Course desk";
  const day = new Date().toLocaleDateString("sv-SE");
  const upcoming = p.exams.filter(date=>date>=day).sort();
  const examToday = upcoming.includes(day);
  const examDate = upcoming[0];
  const examLabel = examDate ? new Date(examDate+"T12:00:00").toLocaleDateString("en-US",{month:"long",day:"numeric"}) : "";
  const instruments = [
    {title:"Exam planner",detail:"Rank questions for your test",href:"/exam"},
    {title:"AI laboratory",detail:"Experiment with algorithms",href:"/lab"},
    {title:"Knowledge map",detail:"See how topics connect",href:"/knowledge"},
    {title:"Live studio",detail:"Study documents aloud",href:"/live"},
    {title:"Study rooms",detail:"Solve questions with peers",href:"/rooms"},
    {title:"Study assistant",detail:"Answers from your courses",href:"/assistant"},
  ];
  return <div className="content dashboard workspace-dashboard">
    <div className="work-intro">
      <p>{p.branch}, Semester {p.semester}</p>
      <h1>{d.last_topic ? t.welcome : "Welcome"}, {p.name}</h1>
    </div>
    {examDate && <section className="work-exam-banner" aria-label={examToday ? "Exam today" : "Upcoming exam"}>
      <div><strong>{examToday ? `Exam today, ${examLabel}. All the best!` : `Next exam, ${examLabel}.`}</strong><span>{examToday ? "Revise the key points first." : "Plan your revision."}</span></div>
      <Link className="btn work-primary" href="/exam#last-day">Open last-day prep</Link>
    </section>}
    <div className="work-grid">
      <section className="work-focus" aria-label="Your study session">
        <strong>{current ? `${resume ? "Continue" : "Start"} ${subjectName}` : "Your study session"}</strong>
        <h2>{current?.title ?? "Choose your first lesson"}</h2>
        <p>{d.summary.completed} of {d.summary.total} topics complete.{current ? " Your notes and recall card are waiting." : ""}</p>
        <progress value={d.summary.completed} max={d.summary.total || 1} aria-label="Course completion"/>
        <Link className="btn work-primary" href={current ? route(current.id) : "/learn"}>{resume ? "Resume lesson" : "Start lesson"}</Link>
      </section>
      <FocusTimer key={account.id} owner={account.id}/>
      <Missions key={account.id+day+(current?.id??"")} owner={account.id} day={day} topic={current}/>
      <AskCortex/>
    </div>
    <section className="work-library" aria-label="Study tools">
      <h2>Your toolkit</h2>
      <div className="work-tool-grid">{instruments.map(({title,detail,href})=><Link key={href} href={href} className="work-tool"><strong>{title}</strong><span>{detail}</span></Link>)}</div>
    </section>
    <details className="work-details">
      <summary>Your study records</summary>
      <div className="work-record-grid">
        <section><h2>Enrolled subjects</h2>{subjects.length ? subjects.map(s=>{const topics=nodes.filter(n=>n.subject_id===s.id); const done=topics.filter(n=>states.get(n.id)?.completed).length; return <Link key={s.id} href={"/learn?subject="+encodeURIComponent(s.id)}>{s.title} · {done} / {topics.length} topics completed</Link>}) : <Link href="/settings">Choose subjects</Link>}<Link href="/settings">Edit daily goal ({p.minutes} min)</Link></section>
        <section><h2>Revision queue</h2>{revisions.length ? revisions.map(s=><Link key={s.topic_id} href={route(s.topic_id)}>{title(s.topic_id)}{s.difficult ? " · Difficult" : ""}</Link>) : <p>No topics queued.</p>}<Link href="/exam">Plan revision</Link></section>
        <section><h2>Upcoming exams</h2>{upcoming.length ? upcoming.map(date=><p key={date}>{new Date(date+"T12:00:00").toLocaleDateString(undefined,{dateStyle:"long"})}</p>) : <p>No upcoming exams.</p>}<Link href="/settings">Manage dates</Link></section>
        <section><h2>Recently studied</h2>{recent.length ? recent.map(s=><Link key={s.topic_id} href={route(s.topic_id)}>{title(s.topic_id)}</Link>) : <p>Open a lesson to start your history.</p>}</section>
        <section><h2>Bookmarks</h2>{resources.length ? resources.map(r=><Link key={r.id} href={route(r.topic_id)}>{r.title}</Link>) : <p>Save a recall card from a lesson.</p>}</section>
        {p.show_activity && <section><h2>Activity timeline</h2>{d.activity.length ? <ul>{d.activity.map((a,i)=><li key={i}>{a.kind} · {title(a.topic_id)}{a.correct===null ? "" : a.correct ? " · Correct" : " · Try again"} <time dateTime={a.created_at}>{new Date(a.created_at).toLocaleString()}</time></li>)}</ul> : <p>No activity yet.</p>}</section>}
      </div>
    </details>
  </div>;
}
