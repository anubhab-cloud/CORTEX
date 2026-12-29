"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, CalendarDays, BookOpenCheck, Timer, Bookmark, ListTodo, Sparkles, TrendingUp, History, GraduationCap, ArrowUpRight, ChevronRight, CalendarClock, AudioLines, Library, FlaskConical } from "lucide-react";
import { useStudent } from "./student";
import { Launcher } from "./assistant";
import { useLanguage, languages } from "./language";
import { Models } from "@/lib/api";
import "./academic.css";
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
}: {
  query: string;
  close: () => void;
}) {
  const { run, profile } = useStudent();
  const [results, set] = useState<Models["Hit"][]>([]);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      const hits = await run<Models["Hit"][]>(
        "/search?q=" + encodeURIComponent(query.trim()),
      );
      if (active) set(hits ?? []);
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, run]);
  return (
    <>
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
      <h3><CalendarDays size={18} /> Upcoming exams</h3>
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
      </article>
    </div>
  );
}
export function Dashboard() {
  const {
    profile: p,
    catalog,
    dashboard: d,
    nodes,
    states,
    title,
    stats,
  } = useCourse();
  const { t } = useLanguage();
  const next = nodes.find((n) => !states.get(n.id)?.completed);
  const current = nodes.find((n) => n.id === d.last_topic) ?? next ?? nodes[0];
  const recent = d.progress
    .filter((s) => s.accessed_at)
    .sort((a, b) => Date.parse(b.accessed_at!) - Date.parse(a.accessed_at!))
    .slice(0, 4);
  const revisions = d.progress.filter((s) => s.revision);
  const resources = catalog.resources.filter((r) => d.bookmarks.includes(r.id));
  const completion = Math.min(100, Math.max(0, d.summary.percentage));
  return (
    <div className="content dashboard">
      <div className="eyebrow">
        {p.branch} · Semester {p.semester} · Synthetic courses
      </div>
      <div className="dashboard-heading">
        <h1>{d.last_topic ? t.welcome : "Welcome"}, {p.name}</h1>
        <span className="dashboard-badge"><GraduationCap size={16} /> Study overview</span>
      </div>
      <div className="dashboard-stat-grid" aria-label="Study summary">
        <div className="dashboard-stat"><BookOpenCheck size={20}/><strong>{d.summary.completed}<span className="stat-total"> / {d.summary.total}</span></strong><span>Topics completed</span><div className="stat-rail" aria-hidden="true"><i style={{width: `${completion}%`}} /></div></div>
        <div className="dashboard-stat"><Timer size={20}/><strong>{p.minutes}<span className="stat-total"> min</span></strong><span>Daily study goal</span><Link href="/settings" className="stat-link">Edit goal <ChevronRight size={13}/></Link></div>
        <div className="dashboard-stat"><ListTodo size={20}/><strong>{revisions.length}</strong><span>Revision queue</span><Link href="/exam" className="stat-link">Plan revision <ChevronRight size={13}/></Link></div>
      </div>
      {current && (
        <div className="study">
          <div>
            <small>
              {d.last_topic ? "CONTINUE LEARNING" : "START LEARNING"} ·{" "}
              {current.subject_id}
            </small>
            <h2>{current.title}</h2>
            <Link className="btn" href={route(current.id)}>
              {d.last_topic ? "Resume lesson" : "Start lesson"}{" "}
              <ArrowRight size={16} />
            </Link>
          </div>
          <div className="study-progress-card"><span>COURSE PROGRESS</span><strong>{completion}%</strong><div className="study-progress-track" aria-hidden="true"><i style={{width: `${completion}%`}}/></div><small>{d.summary.completed} of {d.summary.total} topics complete</small></div>
        </div>
      )}
      <section className="dashboard-actions" aria-label="Study tools">
        <div className="dashboard-section-title"><h2>Choose your focus</h2><span>Jump into a study tool</span></div>
        <div className="dashboard-shortcuts">
          <Link href="/live" className="dashboard-shortcut"><AudioLines size={24}/><div><strong>Live studio</strong><span>Visual and document tools</span></div><ArrowUpRight size={17}/></Link>
          <Link href="/knowledge" className="dashboard-shortcut"><Library size={24}/><div><strong>Knowledge map</strong><span>Explore prerequisites</span></div><ArrowUpRight size={17}/></Link>
          <Link href="/lab" className="dashboard-shortcut"><FlaskConical size={24}/><div><strong>AI laboratory</strong><span>Run algorithm experiments</span></div><ArrowUpRight size={17}/></Link>
          <Link href="/exam" className="dashboard-shortcut"><CalendarClock size={24}/><div><strong>Exam planner</strong><span>Prepare and practise</span></div><ArrowUpRight size={17}/></Link>
        </div>
      </section>
      <div className="dashboard-section-title dashboard-detail-title"><h2>Your learning desk</h2><span>Progress, priorities and saved work</span></div>
      <div className="columns">
        <article>
          <h3><ListTodo size={18} /> Today’s objectives</h3>
          <p>
            {p.minutes} minutes · {p.goal}
          </p>
          {next ? (
            <Link href={route(next.id)}>Next incomplete · {next.title} →</Link>
          ) : (
            <p>All topics complete.</p>
          )}
        </article>
        <article>
          <Exams />
        </article>
        <article>
          <h3><GraduationCap size={18} /> Enrolled subjects</h3>
          {catalog.subjects
            .filter((s) => p.subjects.includes(s.id))
            .map((s) => (
              <div className="line" key={s.id}>
                <Link href={"/learn?subject=" + s.id}>{s.title}</Link>
                <span>
                  {stats(
                    nodes.filter((n) => n.subject_id === s.id).map((n) => n.id),
                  )}
                </span>
              </div>
            ))}
        </article>
        <article>
          <h3><TrendingUp size={18} /> Learning progress</h3>
          <p>
            {d.summary.completed} of {d.summary.total} topics complete ·{" "}
            {d.summary.percentage}%
          </p>
          <progress
            value={d.summary.completed}
            max={d.summary.total || 1}
            aria-label="Course completion"
          />
        </article>
        <article>
          <h3><History size={18} /> Recently studied</h3>
          {recent.length ? (
            recent.map((s) => (
              <div key={s.topic_id}>
                <Link href={route(s.topic_id)}>{title(s.topic_id)}</Link>
              </div>
            ))
          ) : (
            <p>Open a lesson to start your history.</p>
          )}
        </article>
        <article>
          <h3><ListTodo size={18} /> Revision queue</h3>
          {revisions.length ? (
            revisions.map((s) => (
              <div key={s.topic_id}>
                <Link href={route(s.topic_id)}>
                  {title(s.topic_id)}
                  {s.difficult ? " · Difficult" : ""}
                </Link>
              </div>
            ))
          ) : (
            <p>No topics queued.</p>
          )}
        </article>
        <article>
          <h3><Bookmark size={18} /> Bookmarks</h3>
          {resources.length ? (
            resources.map((r) => (
              <div key={r.id}>
                <Link href={route(r.topic_id)}>{r.title}</Link>
              </div>
            ))
          ) : (
            <p>Save a recall card from a lesson.</p>
          )}
        </article>
        <article>
          <h3><Sparkles size={18} /> Draft a question</h3>
          <Launcher />
        </article>
        {p.show_activity && (
          <article className="col-span-full">
            <h3><History size={18} /> Activity timeline</h3>
            {d.activity.length ? (
              d.activity.map((a, i) => (
                <div key={i} className="line">
                  <span>
                    {a.kind} · {title(a.topic_id)}
                    {a.correct === null
                      ? ""
                      : a.correct
                        ? " · Correct"
                        : " · Try again"}
                  </span>
                  <time>{new Date(a.created_at).toLocaleString()}</time>
                </div>
              ))
            ) : (
              <p>No activity yet.</p>
            )}
          </article>
        )}
      </div>
    </div>
  );
}
