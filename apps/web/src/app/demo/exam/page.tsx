"use client";

import Link from "next/link";
import { ThemeToggle } from "@/components/theme";
import { useState } from "react";

export default function ExamDemo() {
  const [stage, setStage] = useState(0);
  const [answer, setAnswer] = useState("");
  const [correct, setCorrect] = useState(false);
  return (
    <main className="mx-auto max-w-3xl space-y-6 px-5 py-12">
      <div className="flex items-center justify-between">
        <Link className="link" href="/">
          ← CORTEX
        </Link>
        <ThemeToggle />
      </div>
      <h1>Try last-day exam prep</h1>
      <p>
        Sample material written for this demo. Your answers stay on this page.
      </p>
      <section className="space-y-3">
        <h2>Study a topic</h2>
        <p>
          Breadth-first search visits nodes one level at a time. It keeps the
          next nodes in a first-in, first-out queue.
        </p>
        {stage === 0 && (
          <button className="btn" onClick={() => setStage(1)}>
            Show sample paper question
          </button>
        )}
      </section>
      {stage >= 1 && (
        <section className="space-y-3">
          <h2>Sample paper</h2>
          <p>
            Which data structure does breadth-first search use? Explain how it
            orders nodes.
          </p>
          <p>Example paper · page 1 · 4 marks</p>
          {stage === 1 && (
            <button className="btn" onClick={() => setStage(2)}>
              Try recall practice
            </button>
          )}
        </section>
      )}
      {stage >= 2 && (
        <section className="space-y-3">
          <h2>Recall practice</h2>
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault();
              setCorrect(/^((a|fifo)\s+)?queue$/i.test(answer.trim()));
              setStage(3);
            }}
          >
            <label className="block">
              BFS stores nodes to visit in a FIFO{" "}
              <input
                className="field"
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                required
                maxLength={80}
              />
            </label>
            <button className="btn">Check answer</button>
          </form>
        </section>
      )}
      {stage === 3 && (
        <section role="status" className="space-y-2">
          <h2>Your revision sheet</h2>
          <p>
            {correct
              ? "Correct. Next, contrast BFS with DFS."
              : "Review BFS. The missing term is queue. Trace a small graph and write the queue after each step."}
          </p>
          <p>Untested in this session · depth-first search.</p>
          <Link className="link" href="/exam">
            Open the full exam workspace →
          </Link>
        </section>
      )}
    </main>
  );
}
