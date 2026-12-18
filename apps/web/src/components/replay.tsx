"use client";
import { Fragment, useState, useEffect, useRef } from "react";
import { Models } from "@/lib/api";
import { Canvas } from "./labGraph";
import "./lab.css";
export type Snap = Models["Snapshot"];
export function download(data: unknown) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  a.download = "cortex-lab.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export function Replay({ r }: { r: Snap }) {
  const [k, pick] = useState(0),
    [i, jump] = useState(0),
    [play, start] = useState(false),
    [speed, rate] = useState(1),
    [scale, zoom] = useState(1);
  const host = useRef<HTMLDivElement>(null);
  const { searches, trials, proof, table, experiment: e } = r;
  const a = searches[k],
    s = a?.steps[i],
    t = trials[k],
    move = t?.moves[i],
    world = e.world!,
    step = proof?.steps[i];
  const max = Math.max(
    0,
    (a?.steps.length ??
      t?.moves.length ??
      proof?.steps.length ??
      table?.rows.length ??
      1) - 1,
  );
  function go(n: number) {
    start(false);
    jump(Math.min(max, Math.max(0, n)));
  }
  useEffect(() => {
    if (!play) return;
    const id = setTimeout(() => {
      if (i >= max) start(false);
      else jump(i + 1);
    }, 900 / speed);
    return () => clearTimeout(id);
  }, [i, max, speed, play]);
  function tree(key: string, depth = 0): React.ReactNode {
    const rule = proof?.steps.find(
      (v) => v.conclusion === key && v.rule.startsWith("R"),
    );
    const parts = table?.tree[key]?.slice(1) ?? rule?.premises;
    if (!parts?.length) return <li>{key}</li>;
    if (depth >= 3)
      return <li>{key} · further derivation in the execution log</li>;
    return (
      <li>
        <details open={depth < 3}>
          <summary>
            {key} {rule?.rule} {rule && JSON.stringify(rule.bindings)}
          </summary>
          <ul>
            {parts.map((x, n) => (
              <Fragment key={n}>{tree(x, depth + 1)}</Fragment>
            ))}
          </ul>
        </details>
      </li>
    );
  }
  const pseudo = [
    "start",
    "expand",
    "discover",
    "reject",
    "reopen",
    "backtrack",
    "finish",
  ];
  return (
    <div className="lab replay" ref={host}>
      <div className="labrow">
        <strong>
          Trace · {i + 1} / {max + 1}
        </strong>
        <button
          onClick={() =>
            document.fullscreenElement
              ? document.exitFullscreen()
              : host.current?.requestFullscreen()
          }
        >
          Full screen
        </button>
      </div>
      {searches.length > 1 && (
        <div className="scroll">
          <table>
            <thead>
              <tr>
                {"Method Path Edges Cost Expanded Discovered Peak ms"
                  .split(" ")
                  .map((h) => (
                    <th key={h}>{h}</th>
                  ))}
              </tr>
            </thead>
            <tbody>
              {searches.map((v, n) => (
                <tr key={n} className={n === k ? "hot" : ""}>
                  <td>
                    <button
                      onClick={() => {
                        pick(n);
                        go(0);
                      }}
                    >
                      {v.algorithm}
                    </button>
                  </td>
                  <td>{v.path.join("→") || v.reason}</td>
                  <td>{v.path.length ? v.path.length - 1 : "—"}</td>
                  <td>{v.cost ?? "—"}</td>
                  <td>{v.order.length}</td>
                  <td>{Object.keys(v.steps.at(-1)!.g).length}</td>
                  <td>{v.peak}</td>
                  <td>{(v.ns / 1e6).toFixed(3)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <small>
            One measured run including trace capture. Timing varies.
          </small>
        </div>
      )}
      {a && (
        <>
          <Canvas g={e.graph!} r={a} index={i} />
          <p className="hot">
            {a.algorithm} · {a.path.join(" → ") || a.reason} · cost{" "}
            {a.cost ?? "—"} · {(a.ns / 1e6).toFixed(3)} ms
          </p>
        </>
      )}
      {table && (
        <>
          <h3>{table.classification}</h3>
          <p>
            Equivalent · {String(table.equivalent)} / First entails second ·{" "}
            {String(table.entails)}
          </p>
          <div className="labrow">
            {table.variables.map((v, n) => (
              <label key={v}>
                <input
                  type="checkbox"
                  checked={table.rows[i][v]}
                  onChange={() =>
                    go(i ^ (1 << (table.variables.length - n - 1)))
                  }
                />{" "}
                {v}
              </label>
            ))}
            <button onClick={() => download(table)}>Export table</button>
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {Object.keys(table.rows[0]).map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.map((row, n) => (
                  <tr className={i === n ? "hot" : ""} key={n}>
                    {Object.values(row).map((v, j) => (
                      <td key={j}>{v ? "T" : "F"}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {proof && (
        <>
          <h3>{proof.status}</h3>
          <p>{proof.answers.join(", ")}</p>
          {step && (
            <div className="hot">
              {step.rule} · {step.conclusion}
              <p>{step.premises.join(" ∧ ")}</p>
              {JSON.stringify(step.bindings)}
            </div>
          )}
        </>
      )}
      {(proof || table) && (
        <>
          <div className="labrow">
            <button onClick={() => zoom(Math.max(0.7, scale - 0.1))}>−</button>
            Dependencies
            <button onClick={() => zoom(Math.min(2, scale + 0.1))}>+</button>
          </div>
          <div className="scroll">
            <ul style={{ fontSize: scale + "em", minWidth: "max-content" }}>
              {(table?.roots ?? proof?.answers ?? []).map((v, n) => (
                <Fragment key={n}>{tree(v)}</Fragment>
              ))}
            </ul>
          </div>
        </>
      )}
      {t && (
        <>
          <div className="labrow">
            {trials.map((v, n) => (
              <button
                key={n}
                onClick={() => {
                  pick(n);
                  go(0);
                }}
              >
                {v.policy} · {v.reason} · {v.moves.length} actions · cost{" "}
                {v.cost}
              </button>
            ))}
          </div>
          <div
            className="grid gap-1 mx-auto max-w-md"
            style={{ gridTemplateColumns: "repeat(" + world.size + ",1fr)" }}
          >
            {Array.from({ length: world.size ** 2 }, (_, n) => (
              <div
                key={n}
                className={
                  "aspect-square grid place-content-center " +
                  (move.after === n ? "hot" : "bg-stone-100")
                }
              >
                {n}{" "}
                {world.walls.includes(n)
                  ? "■"
                  : move.after === n
                    ? "◎"
                    : move.dirt.includes(n)
                      ? "✦"
                      : "·"}
              </div>
            ))}
          </div>
          <p>{move.percept}</p>
          <b>
            {move.action} → {move.after}
          </b>
        </>
      )}
      <div className="controls">
        <input
          aria-label="Execution timeline"
          type="range"
          max={max}
          value={i}
          onChange={(v) => go(+v.target.value)}
        />
        <div className="labrow">
          <button onClick={() => go(0)}>Reset</button>
          <button onClick={() => go(i - 1)}>Back</button>
          <button
            className="primary"
            onClick={() => {
              if (i === max) jump(0);
              start(!play);
            }}
          >
            {play ? "Pause" : "Play"}
          </button>
          <button onClick={() => go(i + 1)}>Next</button>
          <button onClick={() => go(max)}>End</button>
          <select
            aria-label="Speed"
            value={speed}
            onChange={(v) => rate(+v.target.value)}
          >
            {[0.5, 1, 2, 4].map((v) => (
              <option key={v} value={v}>
                {v}×
              </option>
            ))}
          </select>
        </div>
      </div>
      {s && (
        <>
          <p aria-live="polite">{s.explanation}</p>
          <p>Frontier · {s.frontier.join(", ") || "empty"}</p>
          <p>Visited · {s.visited.join(", ") || "none"}</p>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Node</th>
                  <th>Parent</th>
                  <th>g</th>
                  <th>h</th>
                  <th>g+h</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(s.g).map(([n, g]) => (
                  <tr key={n}>
                    <td>{n}</td>
                    <td>{s.parent[n] ?? "—"}</td>
                    <td>{g}</td>
                    <td>{a.h[n]}</td>
                    <td>{+(g + a.h[n]).toFixed(6)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {a.algorithm === "A*" && (
            <p>
              Admissible · {String(a.admissible)} / Consistent ·{" "}
              {String(a.consistent)}.{" "}
              {!a.admissible && "Optimality uncertain. Try zero."}
            </p>
          )}
          <ol>
            {pseudo.map((v, n) => (
              <li key={v} className={s.kind === v ? "hot" : ""}>
                {n + 1}. {v} ·{" "}
                {
                  [
                    "seed frontier",
                    "select next node",
                    "record parent and cost",
                    "skip redundant edge",
                    "replace higher cost",
                    "pop exhausted branch",
                    "report result",
                  ][n]
                }
              </li>
            ))}
          </ol>
        </>
      )}
      <details>
        <summary>Execution log</summary>
        {(
          a?.steps.map((v) => v.explanation) ??
          proof?.steps.map((v) => v.rule + " · " + v.conclusion) ??
          t?.moves.map((v) => v.action + " → " + v.after) ??
          []
        ).map((v, n) => (
          <button key={n} onClick={() => go(n)}>
            {n + 1}. {v}
          </button>
        ))}
      </details>
    </div>
  );
}
