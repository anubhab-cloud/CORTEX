"use client";

import Link from "next/link";
import { ThemeToggle } from "@/components/theme";
import { Brand } from "@/components/brand";
import { ArrowRight, Check, LockKeyhole, RotateCcw } from "lucide-react";
import { useRef, useState } from "react";
import { StudyGlyph } from "@/components/public-study-glyphs";
import "../public-demos.css";

const questions = [
  {
    title: "Traversal order",
    prompt: "A has neighbours B and C; B has an undiscovered neighbour D. B was enqueued before C. Which node is visited immediately after B?",
    choices: ["D", "C", "A"],
    answer: 1,
    correction: "C was already in the FIFO queue. D joins its end.",
    review: "Trace BFS on a graph and write the queue after each step.",
  },
  {
    title: "When BFS gives a shortest path",
    prompt: "When is BFS guaranteed to find a path with minimum total cost?",
    choices: ["When all edges have equal positive cost", "Whenever edges have arbitrary costs", "Only when the graph has no cycles"],
    answer: 0,
    correction: "BFS minimizes the number of edges. Equal positive edge costs make that path cheapest.",
    review: "Compare BFS with uniform-cost search on a weighted graph.",
  },
] as const;

function acceptsQueue(value: string) {
  // Accept the relevant short-answer variants; do not pretend to grade prose.
  return /^(?:(?:a|an|the)\s+)?(?:(?:fifo|first[ -]+in[ -]+first[ -]+out)\s+)?queue[.!]?$/i.test(value.trim()) ||
    /^queue\s*\(\s*fifo\s*\)[.!]?$/i.test(value.trim());
}

export default function ExamDemo() {
  const [stage, setStage] = useState(0);
  const [answer, setAnswer] = useState("");
  const [queueResult, setQueueResult] = useState<boolean | null>(null);
  const [choices, setChoices] = useState<(number | null)[]>([null, null]);
  const paper = useRef<HTMLHeadingElement>(null);
  const recall = useRef<HTMLHeadingElement>(null);
  const top = useRef<HTMLHeadingElement>(null);
  const results = [queueResult, ...choices.map((choice, index) => choice === null ? null : choice === questions[index].answer)];
  const checked = results.filter(value => value !== null).length;
  const score = results.filter(value => value === true).length;

  function reveal(next: number) {
    setStage(next);
    requestAnimationFrame(() => (next === 1 ? paper : recall).current?.focus());
  }

  function reset() {
    setStage(0);
    setAnswer("");
    setQueueResult(null);
    setChoices([null, null]);
    requestAnimationFrame(() => top.current?.focus());
  }

  return (
    <main className="public-demo public-exam mx-auto max-w-4xl px-5 pt-6 pb-24 md:px-10 md:pt-12">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-4">
        <Brand />
        <div className="flex items-center gap-4">
          <Link className="text-sm font-semibold text-[var(--accent-strong)] underline-offset-4 hover:underline" href="/">Back to home</Link>
          <ThemeToggle />
        </div>
      </header>
      <div className="my-8 space-y-3">
        <p className="public-demo-kicker">Public study sample · AI 101</p>
        <h1 ref={top} tabIndex={-1}>Try last-day exam prep</h1>
        <p className="max-w-2xl">Read a topic, inspect a sample paper and practise three short recall checks. This uses fixed reference answers, not AI grading. Your answers stay on this page and are cleared when you leave.</p>
        <ol className="grid grid-cols-3 gap-2 pt-2" aria-label="Demo progress">
          {["Study", "Sample paper", "Recall"].map((label, index) => (
            <li key={label} aria-current={stage === index ? "step" : undefined} className={`min-w-0 border-t-2 pt-2 text-xs sm:text-sm ${index === stage ? "border-[var(--accent-strong)] font-bold text-[var(--accent-strong)]" : "border-[var(--line)] text-[var(--muted)]"}`}>
              {index < stage ? <Check size={14} className="inline mr-1" aria-hidden="true"/> : <span className="mr-1">0{index+1}</span>}{label}
            </li>
          ))}
        </ol>
      </div>

      <section className="space-y-4 border border-[var(--line)] bg-[var(--surface)] rounded-xl p-5 md:p-7" aria-labelledby="study-topic">
        <h2 id="study-topic" className="demo-section-heading text-2xl"><StudyGlyph name="lesson" size={30}/> Study a topic</h2>
        <p>Breadth-first search visits nodes one level at a time. It keeps the next nodes in a first-in, first-out queue. When all edge costs are equal and positive, its shortest path by number of edges also has the lowest cost.</p>
        <p className="text-sm font-semibold text-[var(--accent-strong)]">Memory cue: oldest entry first; new entries join the back.</p>
        {stage === 0 && <button className="btn w-full sm:w-auto" type="button" onClick={() => reveal(1)}>Show sample paper question <ArrowRight size={16} aria-hidden="true"/></button>}
      </section>

      {stage >= 1 && (
        <section className="space-y-4 my-4 border border-[var(--line)] bg-[var(--surface)] rounded-xl p-5 md:p-7" aria-labelledby="sample-paper">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="sample-paper" ref={paper} tabIndex={-1} className="demo-section-heading text-2xl"><StudyGlyph name="document" size={30}/> Sample paper</h2>
            <span className="text-xs text-[var(--muted)]">Illustrative question · 4 marks</span>
          </div>
          <p>Which data structure does breadth-first search use? Explain how it orders nodes, and when it returns a minimum-cost path.</p>
          <p className="text-sm">Practise the individual concepts below. These recall checks are not a formal four-mark exam grade.</p>
          {stage === 1 && <button className="btn w-full sm:w-auto" type="button" onClick={() => reveal(2)}>Try recall practice <ArrowRight size={16} aria-hidden="true"/></button>}
        </section>
      )}

      {stage >= 2 && (
        <section className="space-y-5 my-4 border border-[var(--line)] bg-[var(--surface)] rounded-xl p-5 md:p-7" aria-labelledby="recall-practice">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="recall-practice" ref={recall} tabIndex={-1} className="demo-section-heading text-2xl"><StudyGlyph name="assessment" size={30}/> Recall practice</h2>
            <span className="text-sm font-semibold text-[var(--muted)]">{checked}/3 checked</span>
          </div>
          <form className="space-y-3" onSubmit={(event) => {
            event.preventDefault();
            if (answer.trim()) setQueueResult(acceptsQueue(answer));
          }}>
            <h3 className="text-base">01 / Definition</h3>
            <label className="block font-medium" htmlFor="queue-answer">BFS stores nodes to visit in a FIFO…</label>
            <input id="queue-answer" className="field w-full min-h-12 rounded-md border border-[var(--line)] bg-[var(--paper)] px-3" value={answer} onChange={(event) => {setAnswer(event.target.value);setQueueResult(null);}} required maxLength={80} autoComplete="off" placeholder="Enter the missing term" />
            <button className="btn" type="submit" disabled={!answer.trim()}>Check answer</button>
          </form>
          {questions.map((question, index) => (
            <fieldset key={question.title} className="space-y-3 border-t border-[var(--line)] pt-5">
              <legend className="sr-only">{question.title}</legend>
              <h3 className="text-base">0{index+2} / {question.title}</h3>
              <p>{question.prompt}</p>
              <div className="grid gap-2">
                {question.choices.map((choice, choiceIndex) => (
                  <button key={choice} type="button" aria-pressed={choices[index] === choiceIndex}
                    onClick={() => setChoices(old => old.map((value, position) => position === index ? choiceIndex : value))}
                    className={`flex min-h-12 items-center gap-3 text-left p-3 rounded-md border text-sm ${choices[index] === choiceIndex ? "bg-[var(--accent-soft)] border-[var(--accent-strong)] font-semibold text-[var(--ink)]" : "border-[var(--line)] hover:bg-[var(--surface-soft)]"}`}>
                    <span className="shrink-0 rounded border border-current w-6 h-6 grid place-items-center" aria-hidden="true">{String.fromCharCode(65+choiceIndex)}</span>{choice}
                  </button>
                ))}
              </div>
            </fieldset>
          ))}
          <section aria-labelledby="revision-sheet" className="space-y-3 rounded-lg bg-[var(--surface-soft)] p-4 md:p-5">
            <h3 id="revision-sheet" className="demo-section-heading text-xl"><StudyGlyph name="planning" size={26}/> Your revision sheet</h3>
            <div role="status" aria-atomic="true" className="space-y-2">
              <p className="font-semibold text-[var(--ink)]">{checked === 0 ? "Complete a check to receive feedback." : `${score} correct out of ${checked} checked.${checked === 3 ? " All three checked." : ` ${3-checked} remaining.`}`}</p>
              {queueResult !== null && <p>{queueResult ? "Correct. BFS uses a FIFO queue." : "Review BFS. The missing term is queue. Trace a small graph and write the queue after each step."}</p>}
              {questions.map((question, index) => choices[index] === null ? null : <p key={question.title}><b>{question.title}:</b> {results[index+1] ? "Correct. " : "Review. "}{question.correction} {!results[index+1] && question.review}</p>)}
              {checked === 3 && score === 3 && <p className="font-semibold text-[var(--accent-strong)]">Next, contrast BFS with DFS and try a weighted search example.</p>}
            </div>
          </section>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" className="btn secondary" onClick={reset}><RotateCcw size={16} aria-hidden="true"/> Restart demo</button>
            <Link className="btn" href="/exam"><LockKeyhole size={16} aria-hidden="true"/> Open the full exam workspace</Link>
          </div>
          <p className="text-sm">Sign in to use your own revision materials and save progress in the full workspace.</p>
        </section>
      )}
      <footer className="flex flex-wrap gap-4 border-t border-[var(--line)] pt-4 mt-8 text-sm">
        <Link className="font-semibold text-[var(--accent-strong)] hover:underline" href="/#lab">Try the interactive search graph →</Link>
        <Link className="font-semibold text-[var(--accent-strong)] hover:underline" href="/demo">Faculty walkthrough →</Link>
      </footer>
    </main>
  );
}
