"use client";
import { FlaskConical as HeadingIcon } from "lucide-react";
import { WorkspaceHeading } from "./workspace-heading";
import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Models, api, message } from "@/lib/api";
import { Canvas, Editor, Exp } from "./labGraph";
import { Replay, Snap, download } from "./replay";
import "./lab.css";
export const activeLab: { current?: Exp } = {};
const views = ["search", "compare", "logic", "inference", "agents", "history"];
export function Lab() {
  const view = usePathname().split("/")[2] || "search";
  const { account, catalog, profile } = useStudent();
  const [examples, list] = useState<Exp[]>([]),
    [e, set] = useState<Exp>(),
    [result, show] = useState<Snap>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [past, undo] = useState<Exp[]>([]),
    [future, redo] = useState<Exp[]>([]);
  const [entries, items] = useState<Models["Entry"][] | undefined>(),
    [offset, page] = useState(0);
  const [historyError, failHistory] = useState("");
  const [historyRefresh, refreshHistory] = useState(0);
  const [openedProject, openProject] = useState<string>();
  const [examplesLoading, waitExamples] = useState(true);
  const [examplesFailure, failExamples] = useState("");
  const [examplesRetry, retryExamples] = useState(0);
  const access = useCallback(
    <T,>(url: string, method = "GET", body?: unknown) =>
      api<T>("/lab/" + url, method, body, account.id),
    [account.id],
  );
  const load = useCallback((r: Snap) => {
    show(r);
    set(r.experiment as Exp);
    undo([]);
    redo([]);
  }, []);
  useEffect(() => {
    activeLab.current = e;
    return () => {
      activeLab.current = undefined;
    };
  }, [e]);
  useEffect(() => {
    let live = true;
    async function openExamples() {
      try {
        const data = await access<Exp[]>("examples");
        if (!live) return;
        list(data);
        if (!data.length) throw Error("No laboratory examples are available.");
        const trace = new URLSearchParams(location.search).get("trace");
        if (trace) {
          const card = await api<Models["LabCard"]>(
            "/lab/chat/" + encodeURIComponent(trace), "GET", undefined, account.id,
          );
          if (live) load(card.snapshot);
          return;
        }
        if (view !== "history") {
          set({
            ...data[0],
            mode: (view === "inference" ? "forward" : view) as Exp["mode"],
          });
        }
      } catch (v) {
        if (live) failExamples(message(v));
      } finally {
        if (live) waitExamples(false);
      }
    }
    void openExamples();
    return () => { live = false; };
  }, [access, view, account.id, load, examplesRetry]);
  useEffect(() => {
    if (view !== "history") return;
    let live = true;
    access<Models["Entry"][]>("projects?offset=" + offset)
      .then((data) => {
        if (!live) return;
        if (!data.length && offset > 0) page(Math.max(0, offset - 20));
        else items(data);
      })
      .catch((v) => { if (live) failHistory(message(v)); });
    return () => { live = false; };
  }, [view, offset, access, historyRefresh]);
  function change(next: Exp) {
    if (e) undo([...past.slice(-49), e]);
    redo([]);
    set(next);
    show(undefined);
    fail("");
  }
  async function act(fn: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await fn();
    } catch (v) {
      fail(
        message(v) +
          " Check endpoints, duplicate edges and nonnegative integer weights.",
      );
    } finally {
      wait(false);
    }
  }
  function execute(save = false, input = e, exp = false) {
    void act(async () => {
      const r = await access<Snap>(save ? "projects" : "run", "POST", input);
      if (r.error) {
        fail(r.error);
        return;
      }
      if (exp) download(r.experiment);
      else {
        load(r);
        if (save && view === "history") {
          openProject(r.id);
          refreshHistory((n) => n + 1);
        }
      }
    });
  }
  const graph = e?.graph;
  const mode = e?.mode;
  const enrolledNodes = catalog.graph.nodes.filter((n) => profile.subjects.includes(n.subject_id));
  function resizeWorld(size: number) {
    if (!e) return;
    const w = e.world, cells = size ** 2;
    // Remap old row/column coordinates so shrinking cannot strand the robot.
    const remap = (i: number) => {
      const row = Math.floor(i / w.size), col = i % w.size;
      return row < size && col < size ? row * size + col : -1;
    };
    const walls = w.walls.map(remap).filter((i) => i >= 0 && i < cells);
    const dirt = w.dirt.map(remap).filter((i) => i >= 0 && i < cells && !walls.includes(i));
    const open = Array.from({length: cells}, (_, i) => i).filter((i) => !walls.includes(i));
    // A fully walled crop needs one open cell to hold the robot.
    const start = open.includes(remap(w.start)) ? remap(w.start) : open[0] ?? 0;
    change({...e, world:{...w, size, start, walls:walls.filter((i) => i !== start), dirt}});
  }
  const topic =
    mode === "agents"
      ? "0102"
      : mode === "logic"
        ? "0301"
        : mode === "forward" || mode === "backward" || mode === "unify"
          ? "0403"
          : e
            ? { BFS: "0201", DFS: "0202", UCS: "0203", "A*": "0204" }[
                e.algorithm
              ]
            : "0201";
  return (
    <div className="lab labpage">
      <WorkspaceHeading icon={HeadingIcon} section="Tools / Interactive study" title="AI Laboratory" description="Run real deterministic experiments and inspect every step."/>
      <div className="labrow">
        {views.map((v) => (
          <Link
            aria-current={view === v ? "page" : undefined}
            className={view === v ? "active" : ""}
            key={v}
            href={"/lab/" + v}
          >
            {v[0].toUpperCase() + v.slice(1)}
          </Link>
        ))}
      </div>
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">Working…</p>}
      {examplesLoading && <p role="status">Loading laboratory examples…</p>}
      {examplesFailure && <div className="labpanel"><p role="alert">{examplesFailure}</p><button onClick={() => { failExamples(""); waitExamples(true); retryExamples((n) => n + 1); }}>Retry examples</button></div>}
      {view === "history" && (
        <section className="labpanel">
          <h3>Saved experiments</h3>
          {historyError ? <div><p role="alert">{historyError}</p><button onClick={() => { failHistory(""); items(undefined); refreshHistory((n) => n + 1); }}>Retry history</button></div> : !entries ? <p role="status">Loading saved experiments…</p> : !entries.length && <p>No saved experiments here.</p>}
          {entries?.map((v) => (
            <div key={v.id} className="labrow">
              <button
                disabled={busy}
                onClick={() => act(async () => {
                  const saved = await access<Snap>("projects/" + v.id);
                  load({...saved, experiment:{...saved.experiment, name:v.name}});
                  openProject(v.id);
                })}
              >
                {v.name} · {v.mode}
              </button>
              {["Rename", "Duplicate", "Delete"].map((op) => (
                <button
                  key={op}
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      const url = "projects/" + v.id;
                      if (op === "Delete") {
                        if (confirm("Delete saved run?")) {
                          await access(url, "DELETE");
                          if (openedProject === v.id) {
                            show(undefined);
                            set(undefined);
                            openProject(undefined);
                          }
                          refreshHistory((n) => n + 1);
                        }
                        return;
                      }
                      const name = prompt("Name", v.name);
                      if (name?.trim()) {
                        await access(
                          url + (op === "Duplicate" ? "/copy" : ""),
                          op === "Duplicate" ? "POST" : "PUT",
                          { name:name.trim() },
                        );
                        if (op === "Rename" && openedProject === v.id) set((previous) => previous ? {...previous, name:name.trim()} : previous);
                        refreshHistory((n) => n + 1);
                      }
                    })
                  }
                >
                  {op}
                </button>
              ))}
            </div>
          ))}
          <div className="labrow">
            <button disabled={busy || !offset || !entries} onClick={() => { items(undefined); failHistory(""); page(offset - 20); }}>
              Newer
            </button>
            <button
              disabled={busy || !entries || entries.length < 20}
              onClick={() => { items(undefined); failHistory(""); page(offset + 20); }}
            >
              Older
            </button>
          </div>
        </section>
      )}
      {e && graph && (view !== "history" || openedProject || result) && (
        <div className="labgrid">
          <details open className="labpanel">
            <summary>Configure · {mode}</summary>
            <fieldset disabled={busy}>
            <label>
              Project
              <input
                value={e.name}
                onChange={(v) => change({ ...e, name: v.target.value })}
              />
            </label>
            {mode === "search" || mode === "compare" ? (
              <>
                <label>
                  Example
                  <select
                    value=""
                    onChange={(v) => {
                      const sample = examples[+v.target.value];
                      change({ ...e, graph: sample.graph, name: sample.name });
                    }}
                  >
                    <option disabled value="">
                      Load or reset…
                    </option>
                    {examples.map((v, i) => (
                      <option value={i} key={i}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  disabled={!enrolledNodes.length || enrolledNodes.length > 50}
                  onClick={() => {
                    const nodes = enrolledNodes.map((v, i) => ({
                      id: v.id,
                      x: 40 + (i % 5) * 125,
                      y: 35 + Math.floor(i / 5) * Math.min(86, 330 / Math.max(1, Math.ceil(enrolledNodes.length / 5) - 1)),
                      h: 0,
                    }));
                    change({
                      ...e,
                      name: "Curriculum copy",
                      graph: {
                        ...graph,
                        nodes,
                        directed: true,
                        start: nodes[0].id,
                        goal: nodes.some((v) => v.id === "0204") ? "0204" : nodes.at(-1)!.id,
                        edges: catalog.graph.edges.filter((v) => nodes.some((n) => n.id === v.source) && nodes.some((n) => n.id === v.target)).map((v) => ({
                          a: v.source,
                          b: v.target,
                          w: 1,
                        })),
                      },
                    });
                  }}
                >
                  Copy prerequisites
                </button>
                {mode === "search" && (
                  <label>
                    Algorithm
                    <select
                      value={e.algorithm}
                      onChange={(v) =>
                        change({
                          ...e,
                          algorithm: v.target.value as Exp["algorithm"],
                        })
                      }
                    >
                      {["BFS", "DFS", "UCS", "A*"].map((k) => (
                        <option key={k}>{k}</option>
                      ))}
                    </select>
                  </label>
                )}
                <Editor g={graph} set={(g) => change({ ...e, graph: g })} />
              </>
            ) : mode === "agents" ? (
              <>
                <label>
                  Grid size
                  <select value={e.world.size} onChange={(v) => resizeWorld(Number(v.target.value))}>
                    {[2,3,4,5,6].map((size) => <option key={size} value={size}>{size} × {size}</option>)}
                  </select>
                </label>
                <p>Click an open cell to add dirt, then a wall, then move the robot there. Click the robot to move it to another open cell.</p>
              </>
            ) : (
              <>
                {mode !== "logic" && (
                  <label>
                    Method
                    <select
                      value={mode}
                      onChange={(v) =>
                        change({ ...e, mode: v.target.value as Exp["mode"] })
                      }
                    >
                      <option value="forward">Forward chaining</option>
                      <option value="backward">Backward chaining</option>
                      <option value="unify">Unify</option>
                    </select>
                  </label>
                )}
                {(mode === "logic"
                  ? (["expression", "other"] as const)
                  : mode === "unify"
                    ? (["left", "right"] as const)
                    : (["facts", "rules", "query"] as const)
                ).map((key) => (
                  <label key={key}>
                    {key}
                    <textarea
                      rows={key === "facts" || key === "rules" ? 5 : 2}
                      value={e[key]}
                      onChange={(v) => change({ ...e, [key]: v.target.value })}
                    />
                  </label>
                ))}
              </>
            )}
            <div className="labrow">
              <button
                disabled={!past.length}
                onClick={() => {
                  set(past.at(-1));
                  undo(past.slice(0, -1));
                  redo([...future, e]);
                  show(undefined);
                }}
              >
                Undo
              </button>
              <button
                disabled={!future.length}
                onClick={() => {
                  set(future.at(-1));
                  redo(future.slice(0, -1));
                  undo([...past, e]);
                  show(undefined);
                }}
              >
                Redo
              </button>
            </div>
            <button onClick={() => execute(false, e, true)}>Export JSON</button>
            <label>
              Import JSON
              <input
                type="file"
                accept=".json"
                onChange={async (v) => {
                  const f = v.target.files?.[0];
                  v.currentTarget.value = "";
                  if (!f) return;
                  if (f.size > 64000) return fail("Maximum 64 KB");
                  try {
                    execute(false, JSON.parse(await f.text()));
                  } catch {
                    fail("Invalid JSON");
                  }
                }}
              />
            </label>
            </fieldset>
          </details>
          <section className="labpanel">
            <div className="labrow">
              <button
                className="primary"
                disabled={busy}
                onClick={() => execute()}
              >
                Run {mode === "search" ? e.algorithm : mode}
              </button>
              <button disabled={busy} onClick={() => execute(true)}>
                Run & save
              </button>
              {result && (
                <button disabled={busy} onClick={() => show(undefined)}>Edit inputs</button>
              )}
            </div>
            {result ? (
              <Replay key={result.id} r={result} />
            ) : mode === "search" || mode === "compare" ? (
              <Canvas g={graph} change={busy ? undefined : (g) => change({ ...e, graph: g })} />
            ) : mode === "agents" ? (
              <div
                className="grid"
                style={{
                  gridTemplateColumns:
                    "repeat(" +
                    Math.min(6, Math.max(2, e.world.size)) +
                    ",1fr)",
                }}
              >
                {Array.from(
                  { length: Math.min(36, e.world.size ** 2) },
                  (_, i) => {
                    const w = e.world,
                      a = w.dirt.includes(i),
                      b = w.walls.includes(i),
                      c = w.start === i;
                    return (
                      <button
                        className="aspect-square"
                        key={i}
                        disabled={busy || (c && !Array.from({length:w.size ** 2}, (_, j) => j).some((j) => j !== i && !w.walls.includes(j)))}
                        aria-label={"Cell " + i + ": " + (c ? "robot" : a ? "dirt" : b ? "wall" : "open")}
                        onClick={() =>
                          change({
                            ...e,
                            world: {
                              ...w,
                              start: b ? i : c ? (Array.from({length:w.size ** 2}, (_, j) => j).find((j) => j !== i && !w.walls.includes(j)) ?? i) : w.start,
                              dirt:
                                !a && !b && !c
                                  ? [...w.dirt, i]
                                  : w.dirt.filter((j) => j !== i),
                              walls: a
                                ? [...w.walls, i]
                                : w.walls.filter((j) => j !== i),
                            },
                          })
                        }
                      >
                        {i} {a ? "✦" : b ? "■" : c ? "◎" : "·"}
                      </button>
                    );
                  },
                )}
              </div>
            ) : (
              <>
                <h3>
                  {mode === "logic"
                    ? "Compare expressions"
                    : "Fictional knowledge base"}
                </h3>
                <p className="hot whitespace-pre-wrap">
                  {mode === "logic"
                    ? e.expression + " versus " + e.other
                    : mode === "unify"
                      ? e.left + " ↔ " + e.right
                      : [e.facts, e.rules, e.query].join("\n")}
                </p>
                <p>Run the example to inspect each step.</p>
              </>
            )}
          </section>
          <aside className="labpanel">
            <div className="eyebrow">Study guide</div>
            <h3>{mode === "search" ? e.algorithm : mode}</h3>
            <p>
              {mode === "agents"
                ? "PEAS · Clean every dirty cell with few moves. Walls block movement. Move, clean or stop. Reflex senses local dirt and open neighbors, choosing the lowest index. Goal uses the full map and BFS."
                : mode === "logic"
                  ? "Each row gives one assignment. All true means tautology. Entailment excludes a true premise with a false conclusion. 2ⁿ rows."
                  : mode === "forward" ||
                      mode === "backward" ||
                      mode === "unify"
                    ? "Uppercase constants name entities. Lowercase variables bind consistently. Rules hold for all substitutions. A variable query asks for witnesses. Use & for conjunction and ! for explicit negation. Unknown is not false."
                    : "FIFO breadth-first search minimizes hops. Stack DFS explores a branch first. Both take O(V+E) traversal time. UCS selects minimum g. A* ranks g+h. An admissible h never exceeds remaining cost. Consistency requires h(u) ≤ w + h(v). Try zero to match UCS."}
            </p>
            <Link className="link" href={"/learn?topic=" + topic}>
              Lesson & practice →
            </Link>
            <p>
              Use lesson controls for revision or completion. Experiments never
              change progress.
            </p>
          </aside>
        </div>
      )}
    </div>
  );
}
import { useStudent } from "./student";
