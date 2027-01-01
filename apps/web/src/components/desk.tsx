"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight, CalendarDays, Clock3, CircleCheck } from "lucide-react";
import { StudyGlyph, type StudyGlyphName } from "./study-glyph";
import { useStudent } from "./student";
import { PaymentTrial } from "./payment-trial";
import { Launcher } from "./assistant";
import { useLanguage, languages } from "./language";
import { api, message, Models } from "@/lib/api";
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
export function SettingsPage() {
  const { profile: p, account, logout, edit } = useStudent();
  return (
    <div className="content">
      <div className="eyebrow">{account.role} account</div>
      <h1>{p.name}</h1>
      <p>{account.email}</p>
      <article>
        <h3>{p.university}</h3>
        <p>
          {p.degree} · {p.branch} · Semester {p.semester}
        </p>
        <p>
          {p.subjects.join(", ")} · {p.minutes} min daily
        </p>
        <p>
          Interface · {languages[p.locale]} / Learning · {languages[p.language]}
        </p>
        <p>
          {p.goal} · {p.style}
        </p>
        <div className="flex gap-3 flex-wrap mt-6">
          <button className="btn" onClick={edit}>
            Edit preferences
          </button>
          <button className="btn secondary" onClick={logout}>
            Sign out
          </button>
        </div>
      </article>
      <article>
        <h3>Privacy & recovery</h3>
        <p>
          Notes belong to this account. Remove them inside a lesson. Your
          activity timeline is {p.show_activity ? "visible" : "hidden"} on your
          dashboard. Hiding it keeps the records. Use your recovery code from
          the sign-in screen to reset your password.
        </p>
        <EmailRecoverySettings account={account} />
      </article>
      {account.role === "admin" && <PaymentTrial accountId={account.id} />}
    </div>
  );
}
function EmailRecoverySettings({ account }: { account: Models["Account"] }) {
  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void api<Models["AuthOptions"]>("/auth/options")
      .then(value => setEnabled(Boolean(value.email_reset)))
      .catch(() => {});
  }, []);
  if (!enabled) return null;
  if (account.email_verified) return <p>Email ownership verified. Password accounts can request a reset link at sign-in.</p>;
  return (
    <>
      <p>Verify your email now to allow secure password recovery later. This is optional and does not block study tools.</p>
      <button className="btn secondary" disabled={busy} onClick={async () => {
        setBusy(true);
        setStatus("");
        try {
          const result = await api<Models["VerificationDelivery"]>("/auth/email/resend", "POST", undefined, account.id);
          setStatus(result.status === "sent" ? "Verification link sent. Check your inbox."
            : result.status === "verified" ? "Email verified. Refresh to see the updated status."
            : result.status === "pending" ? "Please wait before requesting another link."
            : "Email service unavailable; try again later.");
        } catch (e) { setStatus(message(e)); }
        finally { setBusy(false); }
      }}>Verify email for recovery</button>
      {status && <p role="status">{status}</p>}
    </>
  );
}

export function Dashboard() {
  const { profile: p, catalog, dashboard: d, nodes, states, title } = useCourse();
  const { t } = useLanguage();
  const next = nodes.find((n) => !states.get(n.id)?.completed);
  const current = nodes.find((n) => n.id === d.last_topic) ?? next ?? nodes[0];
  const resume = Boolean(current && current.id === d.last_topic);
  const recent = d.progress
    .filter((s) => s.accessed_at)
    .sort((a, b) => Date.parse(b.accessed_at!) - Date.parse(a.accessed_at!))
    .slice(0, 4);
  const revisions = d.progress.filter((s) => s.revision).sort((a,b)=>Number(b.difficult)-Number(a.difficult));
  const resources = catalog.resources.filter((r) => d.bookmarks.includes(r.id));
  const completion = Math.min(100, Math.max(0, d.summary.percentage));
  const subjects = catalog.subjects.filter(s=>p.subjects.includes(s.id));
  const subjectName = (id?: string)=>subjects.find(s=>s.id===id)?.title ?? id ?? "Course desk";
  const upcoming = p.exams.filter(date=>date>=new Date().toLocaleDateString("sv-SE")).sort();
  const instruments: { title:string; detail:string; href:string; glyph:StudyGlyphName }[] = [
    {title:"Exam planner",detail:"Prioritise questions and prepare for a test.",href:"/exam",glyph:"exam"},
    {title:"AI laboratory",detail:"Experiment with algorithms and traces.",href:"/lab",glyph:"lab"},
    {title:"Knowledge map",detail:"Explore prerequisites and connected topics.",href:"/knowledge",glyph:"knowledge"},
    {title:"Live studio",detail:"Work with documents and study aloud.",href:"/live",glyph:"live"},
    {title:"Study rooms",detail:"Work through questions with peers.",href:"/rooms",glyph:"rooms"},
    {title:"Study assistant",detail:"Get answers grounded in your courses.",href:"/assistant",glyph:"assistant"},
  ];
  return (
    <div className="content dashboard workspace-dashboard">
      <div className="work-mast">
        <span className="work-kicker"><i aria-hidden="true"/> STUDY DESK</span>
        <span>{p.branch} · Semester {p.semester}</span>
      </div>
      <div className="work-intro">
        <div>
          <h1>{d.last_topic ? t.welcome : "Welcome"}, {p.name}</h1>
          <p>{d.last_topic ? "Pick up where you left off, or choose what needs attention." : "Start with one lesson. Build your study routine as you go."}</p>
        </div>
        <Link href="/settings" className="work-date"><CalendarDays size={18} aria-hidden="true"/><span><small>Your study plan</small><strong>{p.minutes} min / day</strong></span><ArrowUpRight size={14} aria-hidden="true"/></Link>
      </div>
      <div className="work-grid">
          <section className="work-focus" aria-label="Your study session">
            <div className="work-focus-copy">
              <span className="work-focus-tag"><span aria-hidden="true">01</span> {resume ? "RESUME STUDYING" : "NEXT STUDY SESSION"}</span>
              <div>
                <span className="work-focus-course">{subjectName(current?.subject_id)}</span>
                <h2>{current?.title ?? "Choose your first lesson"}</h2>
                <p>{resume ? "Your notes, progress and recall cards are right where you left them." : "Open the lesson, read the explanation and test your understanding."}</p>
              </div>
              <Link className="btn work-primary" href={current ? route(current.id) : "/learn"}>{resume ? "Resume lesson" : "Start lesson"}<ArrowRight size={18} aria-hidden="true"/></Link>
            </div>
            <div className="work-focus-progress">
              <div className="work-ring" style={{background:`conic-gradient(#d9edaf ${completion}%, #466351 0)`}} aria-hidden="true"><div><strong>{completion}%</strong><small>COMPLETE</small></div></div>
              <span className="work-focus-progress-copy">{d.summary.completed} of {d.summary.total} topics complete</span>
            </div>
          </section>
          <section className="work-panel work-plan" aria-label="Today's objectives">
            <div className="work-panel-head"><div><span className="work-kicker">FOCUS LIST</span><h2>Today’s objectives</h2></div><StudyGlyph name="target" size={24}/></div>
            <div className="work-goal"><span><Clock3 size={16}/> Daily target</span><strong>{p.minutes}<small> min</small></strong><Link href="/settings">Edit goal <ArrowUpRight size={13}/></Link></div>
            <p className="work-goal-text">{p.goal || "Set a learning goal in your settings."}</p>
            <div className="work-action-list">
              {next ? <Link href={route(next.id)} className="work-action-row"><StudyGlyph name="learn" size={23}/><span><small>Next incomplete lesson</small><strong>{next.title}</strong></span><ArrowRight size={16}/></Link> : <div className="work-action-row"><CircleCheck size={22}/><span><strong>{nodes.length ? "All topics complete." : "Choose a subject to begin."}</strong></span></div>}
              <Link href="/exam" className="work-action-row"><StudyGlyph name="revision" size={23}/><span><small>Prepare for your test</small><strong>Exam planner</strong></span><ArrowRight size={16}/></Link>
            </div>
          </section>
          <section className="work-panel work-subjects" aria-label="Enrolled subjects">
            <div className="work-panel-head"><div><span className="work-kicker">YOUR COURSES</span><h2>Enrolled subjects</h2></div><Link href="/learn" className="work-small-link">All lessons <ArrowUpRight size={15}/></Link></div>
            {subjects.length ? <div className="work-subject-list">
              {subjects.map(s=>{
                const topics=nodes.filter(n=>n.subject_id===s.id);
                const done=topics.filter(n=>states.get(n.id)?.completed).length;
                const pct=topics.length ? Math.round(done/topics.length*100):0;
                return <Link key={s.id} href={"/learn?subject="+encodeURIComponent(s.id)} className="work-subject-row">
                  <span className="work-subject-icon"><StudyGlyph name="learn" size={24}/></span>
                  <span className="work-subject-title"><strong>{s.title}</strong><small>{done} / {topics.length} topics completed</small><span className="work-track" aria-hidden="true"><i style={{width:pct+"%"}}/></span></span>
                  <span className="work-subject-pct">{pct}%</span><ArrowUpRight size={16} aria-hidden="true"/>
                </Link>;
              })}
            </div> : <div className="work-empty"><StudyGlyph name="learn" size={25}/><p>Choose a subject in settings to begin.</p><Link href="/settings">Choose subjects <ArrowUpRight size={14}/></Link></div>}
            <div className="work-subject-total">
              <p>{d.summary.completed} of {d.summary.total} topics complete · {d.summary.percentage}%</p>
              <progress value={d.summary.completed} max={d.summary.total || 1} aria-label="Course completion"/>
            </div>
          </section>
          <section className="work-panel work-revision" aria-label="Revision queue">
            <div className="work-panel-head"><div><span className="work-kicker">REVISIT</span><h2>Revision queue</h2></div><span className="work-count">{revisions.length}</span></div>
            {revisions.length ? <ul className="work-link-list">{revisions.map(s=><li key={s.topic_id}><Link href={route(s.topic_id)}><span>{title(s.topic_id)}{s.difficult ? " · Difficult" : ""}</span><ArrowUpRight size={15} aria-hidden="true"/></Link></li>)}</ul> : <div className="work-empty"><StudyGlyph name="revision" size={23}/><p>No topics queued.</p></div>}
            <Link href="/exam" className="work-small-link work-full-link" aria-label={`Plan revision, ${revisions.length} topics in queue`}>Plan revision <ArrowUpRight size={15}/></Link>
          </section>
          <section className="work-panel work-library" aria-label="Study tools">
            <div className="work-panel-head"><div><span className="work-kicker">WORKSPACE TOOLS</span><h2>What do you need?</h2></div></div>
            <div className="work-tool-grid">
              {instruments.map(({title,detail,href,glyph})=><Link key={href} href={href} className="work-tool"><span className="work-tool-glyph"><StudyGlyph name={glyph} size={25}/></span><span><strong>{title}</strong><small>{detail}</small></span><ArrowUpRight size={15} aria-hidden="true"/></Link>)}
            </div>
          </section>
          <section className="work-panel work-exams" aria-label="Upcoming exams">
            <div className="work-panel-head"><div><span className="work-kicker">UP NEXT</span><h2>Upcoming exams</h2></div><CalendarDays size={23} aria-hidden="true"/></div>
            {upcoming.length ? <ul className="work-exam-list">{upcoming.map(date=>{const exam=new Date(date+"T12:00:00");return <li key={date}><div className="work-calendar-date"><strong>{exam.getDate()}</strong><small>{exam.toLocaleDateString(undefined,{month:"short"})}</small></div><time dateTime={date}>{exam.toLocaleDateString(undefined,{dateStyle:"long"})}</time></li>;})}</ul> : <div className="work-empty"><p>No upcoming exams.</p></div>}
            <Link href="/settings" className="work-small-link work-full-link">Manage dates <ArrowUpRight size={15}/></Link>
          </section>
          <section className="work-panel work-ask" aria-label="Draft a question">
            <div className="work-panel-head"><span className="work-kicker">ASSISTANT</span><StudyGlyph name="assistant" size={26}/></div>
            <h2>Stuck on something?</h2><p>Draft a question and have CORTEX search your course material.</p>
            <Launcher />
          </section>
      </div>
      <section className="work-notebook" aria-label="Learning notebook">
        <div className="work-notebook-head"><div><span className="work-kicker">YOUR NOTEBOOK</span><h2>Pick up the thread</h2></div><span>Saved and recent study material</span></div>
        <div className="work-notebook-grid">
          <section className="work-panel"><div className="work-panel-head"><h3><StudyGlyph name="history" size={21}/> Recently studied</h3></div>{recent.length ? <ul className="work-link-list">{recent.map(s=><li key={s.topic_id}><Link href={route(s.topic_id)}><span>{title(s.topic_id)}</span><ArrowUpRight size={15}/></Link></li>)}</ul>:<p className="work-empty">Open a lesson to start your history.</p>}</section>
          <section className="work-panel"><div className="work-panel-head"><h3><StudyGlyph name="bookmark" size={21}/> Bookmarks</h3></div>{resources.length ? <ul className="work-link-list">{resources.map(r=><li key={r.id}><Link href={route(r.topic_id)}><span>{r.title}</span><ArrowUpRight size={15}/></Link></li>)}</ul>:<p className="work-empty">Save a recall card from a lesson.</p>}</section>
        </div>
        {p.show_activity && <section className="work-panel work-activity"><div className="work-panel-head"><h3><StudyGlyph name="history" size={21}/> Activity timeline</h3></div>{d.activity.length ? <ol>{d.activity.map((a,i)=><li key={i}><span>{a.kind} · {title(a.topic_id)}{a.correct===null ? "" : a.correct ? " · Correct" : " · Try again"}</span><time dateTime={a.created_at}>{new Date(a.created_at).toLocaleString()}</time></li>)}</ol>:<p className="work-empty">No activity yet.</p>}</section>}
      </section>
    </div>
  );
}
