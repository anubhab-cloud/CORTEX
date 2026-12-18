"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, message, Models } from "@/lib/api";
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
    const [p, g] = await Promise.all([
      call<Plan[]>("/plans"),
      call<Grade[]>("/quizzes/attempts"),
    ]);
    setPlans(p);
    setHistory(g);
  }, [call]);
  useEffect(() => {
    let active = true;
    void Promise.all([
      call<Plan[]>("/plans"),
      call<Grade[]>("/quizzes/attempts"),
    ])
      .then(([saved, attempts]) => {
        if (active) {
          setPlans(saved);
          setHistory(attempts);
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
    <div className="content">
      <h1>Exam preparation</h1>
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
                await call<Plan>("/plans/preview", {
                  topics,
                  deadline,
                  weekday_minutes: week,
                  weekend_minutes: weekend,
                }),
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
          <button className="btn" disabled={busy || !topics.length}>
            Preview plan
          </button>
        </form>
        {draft && (
          <article className="my-4" aria-label="Plan preview">
            {showPlan(draft)}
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
    </div>
  );
}
