"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, message, Models } from "@/lib/api";
import { CramWorkspace } from "./cram";
import { Exams } from "./desk";
import { useStudent } from "./student";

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
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  const call = useCallback(
    <T,>(path: string, body?: unknown) =>
      api<T>(path, body === undefined ? "GET" : "POST", body, account.id),
    [account.id],
  );
  const refresh = useCallback(async () => {
    const [p, g, metrics] = await Promise.all([
      call<Plan[]>("/plans"),
      call<Grade[]>("/quizzes/attempts"),
      call<Models["TopicEvidence"][]>("/analytics/learning"),
    ]);
    setPlans(p);
    setHistory(g);
    setEvidence(metrics);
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
        }
      })
      .catch((e) => {
        if (active) fail(message(e));
      });
    return () => {
      active = false;
    };
  }, [call]);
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
      <h1>Exam preparation</h1>
      <CramWorkspace />
      <section>
        <Exams />
      </section>
      {error && <p role="alert">{error}</p>}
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
        {!plans.length && <p>No saved plans.</p>}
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
          Use the selected topics to start a quiz. Missed answers go to your
          revision queue.
        </p>
        <button
          className="btn"
          disabled={busy || !topics.length}
          onClick={() =>
            act(async () => {
              const q = await call<Quiz>("/quizzes", { topics });
              setQuiz(q);
              answer({});
              result(undefined);
            })
          }
        >
          Start quiz
        </button>
        {quiz && !grade && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void act(async () => {
                result(
                  await call<Grade>("/quizzes/" + quiz.id + "/attempts", {
                    choices: quiz.questions.map((_, i) => answers[i]),
                  }),
                );
                await refresh();
              });
            }}
          >
            {quiz.questions.map((q, i) => (
              <fieldset className="my-4" key={q.topic}>
                <legend>{q.prompt}</legend>
                {q.choices.map((c, j) => (
                  <label key={j}>
                    <input
                      type="radio"
                      name={"question-" + i}
                      checked={answers[i] === j}
                      onChange={() => answer({ ...answers, [i]: j })}
                    />
                    {c}
                  </label>
                ))}
              </fieldset>
            ))}
            <button
              className="btn"
              disabled={
                busy || Object.keys(answers).length !== quiz.questions.length
              }
            >
              Submit answers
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
        {evidence.length === 0 && (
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
        {!history.length && <p>No submitted quizzes.</p>}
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
