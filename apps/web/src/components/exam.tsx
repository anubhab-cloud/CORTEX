"use client";
import { CalendarCheck as HeadingIcon } from "lucide-react";
import { WorkspaceHeading } from "./workspace-heading";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, message, Models } from "@/lib/api";
import { CramWorkspace } from "./cram";
import { Exams } from "./desk";
import { useStudent } from "./student";
import "./exam-live-board.css";

type Plan = Models["Plan"];
type Grade = Models["Grade"];
type Quiz = Models["Quiz"];

export function ExamWorkspace() {
  const { account, profile, catalog } = useStudent();
  const [topics, setTopics] = useState<string[]>([]);
  const [deadline, setDeadline] = useState(
    profile.exams.find((d) => d > new Date().toLocaleDateString("sv-SE")) ?? "",
  );
  const [week, setWeek] = useState(profile.minutes),
    [weekend, setWeekend] = useState(profile.minutes);
  const [draft, preview] = useState<Plan>(),
    [key, confirmKey] = useState("");
  const [reserved, setReserved] = useState(0);
  const [durations, setDurations] = useState<Record<string, number>>({});
  const [evidence, setEvidence] = useState<Models["TopicEvidence"][]>([]);
  const [viva, setViva] = useState<Models["Viva"]>();
  const [spoken, setSpoken] = useState("");
  const [plans, setPlans] = useState<Plan[]>([]),
    [history, setHistory] = useState<Grade[]>([]);
  const [quiz, setQuiz] = useState<Quiz>(),
    [answers, answer] = useState<Record<number, number>>({}),
    [grade, result] = useState<Grade>();
  const [duration, setDuration] = useState(0);
  const [savingAnswer, setSavingAnswer] = useState(false);
  const [endAt, setEndAt] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [loadedQuiz, quizLoaded] = useState(false);
  const [activeQuizError, failActiveQuiz] = useState("");
  const [activeQuizRetry, retryActiveQuiz] = useState(0);
  const [recordsLoaded, markRecordsLoaded] = useState(false);
  const [recordsError, failRecords] = useState("");
  const [recordsRetry, retryRecords] = useState(0);
  const timed = quiz?.expires_at != null;
  const savedCount =
    quiz?.draft_choices?.filter((choice) => choice !== null).length ?? 0;
  const acceptQuiz = useCallback((q: Quiz) => {
    setQuiz(q);
    const saved = Object.fromEntries(
      (q.draft_choices ?? []).flatMap((choice, i) =>
        choice == null ? [] : [[i, choice]],
      ),
    );
    answer(saved);
    result(undefined);
    const remaining = q.remaining_seconds ?? 0;
    setSecondsLeft(remaining);
    setEndAt(q.expires_at ? performance.now() + remaining * 1000 : null);
  }, []);
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  const call = useCallback(
    <T,>(path: string, body?: unknown) =>
      api<T>(path, body === undefined ? "GET" : "POST", body, account.id),
    [account.id],
  );
  useEffect(() => {
    let active = true;
    void call<Quiz | null>("/quizzes/active")
      .then((pending) => {
        if (active) {
          if (pending) acceptQuiz(pending);
          quizLoaded(true);
          failActiveQuiz("");
        }
      })
      .catch((e) => {
        if (active) failActiveQuiz(message(e));
      });
    return () => {
      active = false;
    };
  }, [call, acceptQuiz, activeQuizRetry]);
  useEffect(() => {
    if (endAt == null || grade) return;
    const timer = window.setInterval(() => {
      setSecondsLeft(
        Math.max(0, Math.ceil((endAt - performance.now()) / 1000)),
      );
    }, 250);
    return () => window.clearInterval(timer);
  }, [endAt, grade]);
  const refresh = useCallback(async () => {
    const [p, g, metrics] = await Promise.all([
      call<Plan[]>("/plans"),
      call<Grade[]>("/quizzes/attempts"),
      call<Models["TopicEvidence"][]>("/analytics/learning"),
    ]);
    setPlans(p);
    setHistory(g);
    setEvidence(metrics);
    markRecordsLoaded(true);
    failRecords("");
  }, [call]);
  useEffect(() => {
    let active = true;
    void Promise.all([
      call<Plan[]>("/plans"),
      call<Grade[]>("/quizzes/attempts"),
      call<Models["TopicEvidence"][]>("/analytics/learning"),
    ])
      .then(([saved, attempts, metrics]) => {
        if (active) {
          setPlans(saved);
          setHistory(attempts);
          setEvidence(metrics);
          markRecordsLoaded(true);
          failRecords("");
        }
      })
      .catch((e) => {
        if (active) failRecords(message(e));
      });
    return () => {
      active = false;
    };
  }, [call, recordsRetry]);
  async function act(job: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await job();
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  function saveTimedChoice(i: number, choice: number | null) {
    if (!quiz || busy || secondsLeft === 0) return;
    const previous = answers;
    const next = { ...previous };
    if (choice === null) delete next[i];
    else next[i] = choice;
    setSavingAnswer(true);
    answer(next);
    void act(async () => {
      try {
        acceptQuiz(
          await api<Quiz>(
            "/quizzes/" + quiz.id + "/answers",
            "PUT",
            { question: i, choice },
            account.id,
          ),
        );
      } catch (e) {
        answer(previous);
        throw e;
      } finally {
        setSavingAnswer(false);
      }
    });
  }
  const allowed = catalog.graph.nodes.filter((n) =>
    profile.subjects.includes(n.subject_id),
  );
  const title = (id: string) => allowed.find((n) => n.id === id)?.title ?? id;
  const reset = () => preview(undefined);
  const latest = plans[0];
  const changed = draft?.schedule.slots.filter(
    (slot) =>
      !latest?.schedule.slots.some(
        (prior) =>
          prior.topic === slot.topic &&
          prior.day === slot.day &&
          prior.minutes === slot.minutes,
      ),
  );
  const showPlan = (plan: Plan) => (
    <>
      <p>{plan.schedule.reason}</p>
      <p>
        Deadline {plan.deadline} · {plan.schedule.explored} search states
      </p>
      <ol className="space-y-2 py-3">
        {plan.schedule.slots.map((s) => (
          <li key={s.topic}>
            <time>{s.day}</time> ·{" "}
            <Link className="link" href={"/learn?topic=" + s.topic}>
              {title(s.topic)}
            </Link>{" "}
            · {s.minutes} min
          </li>
        ))}
      </ol>
    </>
  );
  return (
    <div className="content exam-center">
      <WorkspaceHeading icon={HeadingIcon} section="Study / Exams" title="Exam preparation" description="Organise your revision, work through paper questions, and practise against the clock."/>
      <CramWorkspace />
      <section>
        <Exams />
      </section>
      {error && <p role="alert">{error}</p>}
      {recordsError && <div><p role="alert">Could not load saved exam records: {recordsError}</p><button className="link" onClick={() => { failRecords(""); retryRecords((n) => n + 1); }}>Retry saved records</button></div>}
      <section className="my-6">
        <h2>Study topics</h2>
        <p>
          Select the topics you want to review. Each study block takes 25
          minutes.
        </p>
        <fieldset className="my-3 grid gap-2">
          <legend className="sr-only">Topics to review</legend>
          {allowed.map((n) => (
            <label key={n.id}>
              <input
                disabled={busy}
                type="checkbox"
                checked={topics.includes(n.id)}
                onChange={(e) => {
                  setTopics(
                    e.target.checked
                      ? [...topics, n.id]
                      : topics.filter((t) => t !== n.id),
                  );
                  reset();
                }}
              />
              {n.title}
            </label>
          ))}
        </fieldset>
      </section>
      <section className="my-6">
        <h2>Study plan</h2>
        <form
          className="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            void act(async () => {
              reset();
              preview(
                await call<Plan>(
                  latest?.id
                    ? "/plans/" + latest.id + "/recalculate"
                    : "/plans/preview",
                  {
                    topics,
                    deadline,
                    weekday_minutes: week,
                    weekend_minutes: weekend,
                    reserved_minutes: reserved,
                    durations: Object.fromEntries(
                      Object.entries(durations).filter(([id]) =>
                        topics.includes(id),
                      ),
                    ),
                  },
                ),
              );
              confirmKey(crypto.randomUUID());
            });
          }}
        >
          <label>
            Exam deadline{" "}
            <input
              className="field"
              type="date"
              required
              value={deadline}
              disabled={busy}
              onChange={(e) => {
                setDeadline(e.target.value);
                reset();
              }}
            />
          </label>
          <label>
            Minutes per weekday{" "}
            <input
              className="field"
              type="number"
              min="0"
              max="600"
              required
              value={week}
              disabled={busy}
              onChange={(e) => {
                setWeek(+e.target.value);
                reset();
              }}
            />
          </label>
          <label>
            Minutes per weekend day{" "}
            <input
              className="field"
              type="number"
              min="0"
              max="600"
              required
              value={weekend}
              disabled={busy}
              onChange={(e) => {
                setWeekend(+e.target.value);
                reset();
              }}
            />
          </label>
          <label>
            Reserved minutes per day{" "}
            <input
              className="field"
              type="number"
              min={0}
              max={600}
              value={reserved}
              disabled={busy}
              onChange={(e) => {
                setReserved(+e.target.value);
                reset();
              }}
            />
          </label>
          {topics.map((t) => (
            <label key={t}>
              {title(t)} block minutes{" "}
              <input
                className="field"
                type="number"
                min={5}
                max={240}
                value={durations[t] ?? 25}
                disabled={busy}
                onChange={(e) => {
                  setDurations({ ...durations, [t]: +e.target.value });
                  reset();
                }}
              />
            </label>
          ))}
          <button className="btn" disabled={busy || !topics.length}>
            Preview plan
          </button>
        </form>
        {draft && (
          <article className="my-4" aria-label="Plan preview">
            {showPlan(draft)}
            {latest && changed && draft.schedule.status === "feasible" && (
              <p>
                {changed.length} new or moved blocks compared with the latest
                saved plan.
              </p>
            )}
            {draft.id && draft.schedule.status === "feasible" && (
              <button
                className="btn"
                disabled={busy}
                onClick={() =>
                  act(async () => {
                    await call("/plans/" + draft.id + "/confirm", { key });
                    reset();
                    await refresh();
                  })
                }
              >
                Confirm and save
              </button>
            )}
          </article>
        )}
        <h3>Saved plans</h3>
        {!recordsLoaded && !recordsError && <p role="status">Loading saved plans…</p>}
        {recordsLoaded && !plans.length && <p>No saved plans.</p>}
        {plans.map((p) => (
          <details key={p.id} className="my-2">
            <summary>
              Exam on {p.deadline} · {p.schedule.slots.length} blocks
            </summary>
            {showPlan(p)}
          </details>
        ))}
      </section>
      <section>
        <h2>Practice quiz</h2>
        <p>
          Practice at your own pace or simulate a timed exam using the selected
          topics. Missed answers go to your revision queue.
        </p>
        {!loadedQuiz && (activeQuizError ? <div><p role="alert">Could not check unfinished exams: {activeQuizError}</p><button className="btn secondary" onClick={() => { failActiveQuiz(""); retryActiveQuiz((n) => n + 1); }}>Retry exam check</button></div> : <p role="status">Checking for an unfinished exam…</p>)}
        {(!timed || grade) && (
          <div className="flex flex-wrap items-end gap-3">
            <label>
              Quiz format
              <select
                value={duration}
                disabled={busy || (timed && !grade)}
                onChange={(e) => setDuration(Number(e.target.value))}
              >
                <option value={0}>Untimed practice</option>
                <option value={5}>5-minute mock exam</option>
                <option value={10}>10-minute mock exam</option>
                <option value={15}>15-minute mock exam</option>
                <option value={30}>30-minute mock exam</option>
              </select>
            </label>
            <button
              className="btn"
              disabled={
                busy || !topics.length || !loadedQuiz || (timed && !grade)
              }
              onClick={() =>
                act(async () => {
                  acceptQuiz(
                    await call<Quiz>("/quizzes", {
                      topics,
                      duration_minutes: duration || null,
                    }),
                  );
                })
              }
            >
              {duration ? "Start mock exam" : "Start quiz"}
            </button>
            {!quiz && (
              <button
                type="button"
                className="btn"
                disabled={busy || !loadedQuiz}
                onClick={() =>
                  act(async () => {
                    const pending = await call<Quiz | null>("/quizzes/active");
                    if (pending) acceptQuiz(pending);
                    else fail("There is no active timed exam to resume.");
                  })
                }
              >
                Resume timed exam
              </button>
            )}
          </div>
        )}
        {quiz && !grade && timed && (
          <div className="my-3 space-y-2">
            {quiz.can_resume === false && (
              <p role="status">
                This exam includes a subject you are no longer enrolled in.
                Re-enroll to resume or discard this unfinished attempt.
              </p>
            )}
            <button
              className="link"
              type="button"
              disabled={busy}
              onClick={() => {
                if (
                  !window.confirm(
                    "Discard this unfinished exam and its saved answers?",
                  )
                )
                  return;
                void act(async () => {
                  await api<void>(
                    "/quizzes/" + quiz.id,
                    "DELETE",
                    undefined,
                    account.id,
                  );
                  setQuiz(undefined);
                  setEndAt(null);
                  answer({});
                });
              }}
            >
              Discard unfinished exam
            </button>
          </div>
        )}
        {quiz && !grade && quiz.can_resume !== false && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act(async () => {
                if (timed) {
                  result(
                    await call<Grade>("/quizzes/" + quiz.id + "/finish", {}),
                  );
                } else {
                  result(
                    await call<Grade>("/quizzes/" + quiz.id + "/attempts", {
                      choices: quiz.questions.map((_, i) => answers[i]),
                    }),
                  );
                }
                await refresh();
              });
            }}
          >
            {timed && (
              <div
                className="rounded-2xl border p-5 my-5 space-y-3"
                style={{
                  background: "var(--accent-soft)",
                  borderColor: "var(--line)",
                }}
              >
                <div className="flex justify-between items-center gap-3 flex-wrap">
                  <div>
                    <p
                      className="text-xs uppercase tracking-wider font-semibold"
                      style={{ color: "var(--accent-strong)" }}
                    >
                      Assessment in progress
                    </p>
                    <strong>Timed mock exam</strong>
                  </div>
                  <span
                    role="timer"
                    aria-label="Time remaining"
                    className="font-mono tabular-nums text-xl font-semibold rounded-xl px-3 py-2"
                    style={{
                      background: "var(--surface)",
                      color:
                        secondsLeft < 60 ? "var(--error-text)" : "var(--accent-strong)",
                    }}
                  >
                    {Math.floor(secondsLeft / 60)}:
                    {String(secondsLeft % 60).padStart(2, "0")}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label="Saved answers"
                  aria-valuemin={0}
                  aria-valuemax={quiz.questions.length}
                  aria-valuenow={savedCount}
                  className="w-full h-2.5 rounded-full overflow-hidden"
                  style={{ background: "var(--surface)" }}
                >
                  <div
                    aria-hidden="true"
                    className="h-full rounded-full"
                    style={{
                      width: (100 * savedCount) / quiz.questions.length + "%",
                      background: "var(--accent)",
                    }}
                  />
                </div>
                <p role="status" className="text-sm leading-relaxed">
                  {savingAnswer
                    ? "Saving answer…"
                    : secondsLeft === 0
                      ? "Time is up. Review your saved answers."
                      : savedCount +
                        " of " +
                        quiz.questions.length +
                        " answers saved. You can safely leave and resume this exam; the timer keeps running."}
                </p>
              </div>
            )}
            {quiz.questions.map((q, i) => (
              <fieldset
                className="my-4"
                key={q.topic}
                disabled={busy || (timed && secondsLeft === 0)}
              >
                <legend>{q.prompt}</legend>
                {q.choices.map((c, j) => (
                  <label key={j}>
                    <input
                      type="radio"
                      name={"question-" + i}
                      checked={answers[i] === j}
                      onChange={() => {
                        if (timed) saveTimedChoice(i, j);
                        else answer({ ...answers, [i]: j });
                      }}
                    />
                    {c}
                  </label>
                ))}
                {timed && answers[i] !== undefined && (
                  <button
                    className="link"
                    type="button"
                    onClick={() => saveTimedChoice(i, null)}
                  >
                    Clear answer
                  </button>
                )}
              </fieldset>
            ))}
            <button
              className="btn"
              disabled={
                busy ||
                (!timed &&
                  Object.keys(answers).length !== quiz.questions.length)
              }
            >
              {timed
                ? secondsLeft === 0
                  ? "Review exam"
                  : "Finish exam"
                : "Submit answers"}
            </button>
          </form>
        )}
        {grade && (
          <article aria-label="Quiz feedback">
            <h3>
              Score {grade.score} of {grade.total}
            </h3>
            {grade.feedback.map((f) => (
              <p key={f.topic}>
                <Link className="link" href={"/learn?topic=" + f.topic}>
                  {title(f.topic)}
                </Link>{" "}
                · {f.correct ? "Correct" : "Review"} · {f.answer}.{" "}
                {f.explanation}
              </p>
            ))}
          </article>
        )}
        <h3>Learning evidence</h3>
        {recordsLoaded && evidence.length === 0 && (
          <p>Submit an answer to see topic recommendations.</p>
        )}
        <ul>
          {evidence.map((a) => (
            <li key={a.topic}>
              {title(a.topic)} · {a.correct}/{a.attempts} recent correct ·{" "}
              {a.recommendation}
            </li>
          ))}
        </ul>
        <h3>Recent quiz attempts</h3>
        {recordsLoaded && !history.length && <p>No submitted quizzes.</p>}
        {history.map((g) => (
          <details key={g.id}>
            <summary>
              {g.score} of {g.total} correct
            </summary>
            {g.feedback.map((f) => (
              <p key={f.topic}>
                {title(f.topic)} · {f.answer}. {f.explanation}
              </p>
            ))}
          </details>
        ))}
      </section>
      <section className="my-8 space-y-3">
        <h2>Text viva</h2>
        <p>
          Compare your explanation with the course reference. Cue checks guide
          follow-up questions and do not award grades.
        </p>
        <button
          className="btn"
          disabled={busy || !topics.length}
          onClick={() =>
            act(async () => {
              setViva(await call<Models["Viva"]>("/viva/sessions", { topics }));
              setSpoken("");
            })
          }
        >
          Start text viva
        </button>
        {viva?.next_prompt && (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void act(async () => {
                setViva(
                  await call<Models["Viva"]>("/viva/" + viva.id + "/answer", {
                    index: viva.index,
                    answer: spoken,
                  }),
                );
                setSpoken("");
              });
            }}
          >
            <label className="grid gap-2">
              {viva.next_prompt.prompt}
              <textarea
                className="field"
                maxLength={2000}
                required
                value={spoken}
                onChange={(e) => setSpoken(e.target.value)}
              />
            </label>
            <button className="btn" disabled={busy || !spoken.trim()}>
              Review response
            </button>
          </form>
        )}
        {viva && !viva.next_prompt && (
          <p>Viva complete · {viva.turns.length} responses reviewed.</p>
        )}
        {viva?.turns.map((turn, i) => (
          <details key={i} open={i === viva.turns.length - 1}>
            <summary>
              {title(turn.topic)} · response {i + 1}
            </summary>
            <p>Your response: {turn.answer}</p>
            <p>
              {turn.cue_mentioned
                ? "Reference cue present"
                : "Compare your wording with this reference cue"}{" "}
              · {turn.cue}
            </p>
            <p>{turn.reference}</p>
            <p>{turn.next_step}</p>
          </details>
        ))}
      </section>
    </div>
  );
}
