"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { StudyGlyph, type StudyGlyphName } from "./study-glyph";
import { useStudent } from "./student";
import { PaymentTrial } from "./payment-trial";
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
      </article>
      {account.role === "admin" && <PaymentTrial accountId={account.id} />}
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
  const recommendedRevision = revisions.find((item) => item.difficult) ?? revisions[0];
  const focusTitle = current?.title ?? "Choose your first lesson";
  const focusLink = current ? route(current.id) : "/learn";
  const resume = Boolean(current && current.id === d.last_topic);
  const instruments: { title:string; detail:string; href:string; glyph:StudyGlyphName; action:string }[] = [
    { title: "AI laboratory", detail: "Run and replay a search, proof or agent simulation.", href: "/lab", glyph: "lab", action:"Experiment" },
    { title: "Exam planner", detail: "Build a revision plan or sit a timed quiz.", href: "/exam", glyph: "exam", action:"Practise" },
    { title: "Knowledge map", detail: "See prerequisites before choosing a topic.", href: "/knowledge", glyph: "knowledge", action:"Explore" },
    { title: "Live studio", detail: "Review documents and dictate a study question.", href: "/live", glyph: "live", action:"Open studio" },
  ];
  return (
    <div className="content dashboard desk-edition">
      <div className="desk-mastline"><span><i aria-hidden="true" /> Study workspace</span><span>{p.branch} · Semester {p.semester}</span></div>
      <div className="desk-intro">
        <h1>{d.last_topic ? t.welcome : "Welcome"}, {p.name}</h1>
        <p>{d.last_topic ? "Continue your last lesson or pick a tool for this session." : "Open your first lesson, then use the tools below to practise."}</p>
      </div>
      <section className="session-sheet" aria-label="Your study session">
        <div className="session-feature">
          <div className="session-tag"><span className="session-index">01</span><span>{resume ? "Resume your session" : "Your next session"}</span></div>
          <div className="session-lesson"><span>{current?.subject_id ?? "Course desk"}</span><h2>{focusTitle}</h2></div>
          <Link className="btn desk-start" href={focusLink}>{resume ? "Resume lesson" : "Start lesson"} <ArrowRight size={16} /></Link>
        </div>
        <div className="session-plan">
          <span className="session-tag"><StudyGlyph name="target" size={20} /> Session notes</span>
          <div className="session-note"><span>Daily target</span><strong>{p.minutes} <small>min</small></strong><Link href="/settings">Edit goal <ArrowUpRight size={13}/></Link></div>
          <div className="session-note"><span>Focus</span><strong className="session-goal">{p.goal || "Set a learning goal"}</strong></div>
          <div className="session-note"><span>Revisit</span>{recommendedRevision ? <Link href={route(recommendedRevision.topic_id)}>{title(recommendedRevision.topic_id)} <ArrowUpRight size={13}/></Link> : <strong className="session-goal">Nothing queued</strong>}</div>
        </div>
      </section>
      <div className="desk-ledger" aria-label="Study summary">
        <div><span>Course completion</span><strong>{completion}<small>%</small></strong><span className="ledger-track" aria-hidden="true"><i style={{width: completion + "%"}} /></span></div>
        <div><span>Topics completed</span><strong>{d.summary.completed}<small> / {d.summary.total}</small></strong><span className="ledger-caption">{Math.max(0,d.summary.total-d.summary.completed)} remaining</span></div>
        <div><span>Revision queue</span><Link href="/exam" aria-label={`Plan revision, ${revisions.length} topics in queue`}>{revisions.length} <ArrowUpRight size={18}/></Link><span className="ledger-caption">{revisions.length ? "Ready to practise" : "Queue is clear"}</span></div>
      </div>
      <section className="desk-tools" aria-label="Study tools">
        <div className="desk-chapter"><span>01 / Tools</span><h2>Find the right tool</h2></div>
        <div className="desk-instruments">
          {instruments.map(({ title, detail, href, glyph, action }) => (
            <Link key={href} href={href}><span className="instrument-icon"><StudyGlyph name={glyph} size={30}/></span><span><strong>{title}</strong><small>{detail}</small></span><span className="instrument-action" aria-hidden="true">{action}<ArrowUpRight size={16}/></span></Link>
          ))}
        </div>
      </section>
      <div className="desk-chapter desk-records-heading"><span>02 / Notebook</span><h2>Your learning desk</h2></div>
      <div className="columns">
        <article>
          <h3><StudyGlyph name="target" size={23}/> Today’s objectives</h3>
          <p>
            {p.minutes} minutes · {p.goal}
          </p>
          {next ? (
            <Link href={route(next.id)}>Next incomplete · {next.title} →</Link>
          ) : (
            <p>{nodes.length ? "All topics complete." : "Choose a subject in settings to begin."}</p>
          )}
        </article>
        <article>
          <Exams />
        </article>
        <article>
          <h3><StudyGlyph name="learn" size={23}/> Enrolled subjects</h3>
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
          <h3><StudyGlyph name="progress" size={23}/> Learning progress</h3>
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
          <h3><StudyGlyph name="history" size={23}/> Recently studied</h3>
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
          <h3><StudyGlyph name="revision" size={23}/> Revision queue</h3>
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
          <h3><StudyGlyph name="bookmark" size={23}/> Bookmarks</h3>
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
          <h3><StudyGlyph name="assistant" size={23}/> Draft a question</h3>
          <Launcher />
        </article>
        {p.show_activity && (
          <article className="col-span-full">
            <h3><StudyGlyph name="history" size={23}/> Activity timeline</h3>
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
