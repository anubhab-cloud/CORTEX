"use client";
import { Check, CircleAlert, CirclePause, CornerDownRight, LibraryBig, ListTree, Search, SquareTerminal } from "lucide-react";
import type { Models } from "@/lib/api";

type Event = Models["PublicEvent"];
type Stage = { key: string; label: string; detail?: string; icon: typeof Check };
const noun = (n: string | number, one: string, plural = one + "s") => `${n} ${Number(n) === 1 ? one : plural}`;
const duration = (ms: string | number | undefined) =>
  typeof ms === "number" && Number.isFinite(ms) && ms >= 0
    ? ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${ms} ms`
    : undefined;

// This is a view of observable server events, never a prediction of model steps.
export function runStages(events: Event[]): Stage[] {
  const stages = new Map<string, Stage>();
  for (const { kind, summary, payload } of events) {
    const add = (key: string, label: string, icon: typeof Check, detail?: string) =>
      stages.set(key, { key, label, icon, detail });
    if (kind === "run.started") add("request", "Received", CornerDownRight);
    if (kind === "retrieval.started") add("sources", "Searching lessons", Search);
    if (kind === "retrieval.completed")
      add("sources", "Course search", Search, payload.count === undefined ? undefined : noun(payload.count, "match", "matches"));
    if (kind === "tool.started" || kind === "tool.completed")
      add("tool", kind === "tool.started" ? "Using tool" : "Workspace tool", SquareTerminal, summary.replace(/^(Checking|Loaded) /, "").replaceAll("_", " "));
    if (kind === "generation.started") add("model", "Writing answer", ListTree);
    if (kind === "citation.validated")
      add("citations", "References checked", LibraryBig, payload.count === undefined ? undefined : noun(payload.count, "source"));
    if (kind === "run.completed") add("result", "Saved", Check, duration(payload.duration_ms));
    if (kind === "run.failed") add("result", "Failed", CircleAlert);
    if (kind === "run.cancelled") add("result", "Stopped", CirclePause);
  }
  return [...stages.values()];
}

export function RunTrail({ events, live = false }: { events: Event[]; live?: boolean }) {
  if (!events.length) return live ? <p role="status" className="run-connecting">Connecting to your workspace…</p> : null;
  const stages = runStages(events);
  const latest = events.at(-1)!;
  // The answer already presents the streamed text; show operation events here,
  // rather than one identical log row for every token batch.
  const operations = events.filter(e => e.kind !== "answer.delta");
  const batches = events.length - operations.length;
  return (
    <section className="run-trail" aria-label="Run activity">
      <div className="run-trail-label">Run activity <span>{live && latest.status === "running" ? "Live" : "Recorded"}</span></div>
      {!!stages.length && <ol aria-label="Observed steps" className="run-stages">
        {stages.map(({ key, label, detail, icon: Icon }, i) =>
          <li key={key} aria-current={live && latest.status === "running" && i === stages.length - 1 ? "step" : undefined}>
            <Icon size={14} aria-hidden="true"/><span>{label}{detail && <small>{detail}</small>}</span>
          </li>
        )}
      </ol>}
      <details className="run-log">
        <summary>Execution events · {latest.status}</summary>
        {batches > 0 && <p className="run-chunk-count">{noun(batches, "answer update")} received.</p>}
        <ol>{operations.map(e =>
          <li key={e.seq}><span className="run-seq" aria-hidden="true">{String(e.seq).padStart(2, "0")}</span><span>{e.summary}</span>{e.payload.duration_ms !== undefined && <small>{duration(e.payload.duration_ms)}</small>}</li>
        )}</ol>
      </details>
    </section>
  );
}
