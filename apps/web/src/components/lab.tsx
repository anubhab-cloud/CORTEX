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
  const { account, catalog } = useStudent();
  const [examples, list] = useState<Exp[]>([]),
    [e, set] = useState<Exp>(),
    [result, show] = useState<Snap>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [past, undo] = useState<Exp[]>([]),
    [future, redo] = useState<Exp[]>([]);
  const [entries, items] = useState<Models["Entry"][]>([]),
    [offset, page] = useState(0);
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
    access<Exp[]>("examples")
      .then((data) => {
        if (!live) return;
        list(data);
        const params = new URLSearchParams(location.search);
        const run = params.get("trace");
        if (run) {
          api<Models["LabCard"]>(
            "/lab/chat/" + encodeURIComponent(run),
            "GET",
            undefined,
            account.id,
          )
            .then((c) => load(c.snapshot))
            .catch(() => fail("Trace unavailable."));
          return;
        }
        set({
          ...data[0],
          mode: (view === "inference"
            ? "forward"
            : view === "history"
              ? "search"
              : view) as Exp["mode"],
        });
      })
      .catch((v) => fail(message(v)));
    return () => {
      live = false;
    };
  }, [access, view, account.id, load]);
  useEffect(() => {
    access<Models["Entry"][]>("projects?offset=" + offset)
      .then(items)
      .catch((v) => fail(message(v)));
  }, [offset, access, busy]);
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
      else load(r);
    });
  }
  const graph = e?.graph;
  const mode = e?.mode;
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
      {view === "history" && (
        <section className="labpanel">
          <h3>Saved experiments</h3>
          {!entries.length && <p>No saved experiments here.</p>}
          {entries.map((v) => (
            <div key={v.id} className="labrow">
              <button
                onClick={() =>
                  act(async () => load(await access<Snap>("projects/" + v.id)))
                }
              >
                {v.name} · {v.mode}
              </button>
              {["Rename", "Duplicate", "Delete"].map((op) => (
                <button
                  key={op}
                  onClick={() =>
                    act(async () => {
                      const url = "projects/" + v.id;
                      if (op === "Delete") {
                        if (confirm("Delete saved run?")) {
                          await access(url, "DELETE");
                          show(undefined);
                        }
                        return;
                      }
                      const name = prompt("Name", v.name);
                      if (name)
                        await access(
                          url + (op === "Duplicate" ? "/copy" : ""),
                          op === "Duplicate" ? "POST" : "PUT",
                          { name },
                        );
                    })
                  }
                >
                  {op}
                </button>
              ))}
            </div>
          ))}
          <div className="labrow">
            <button disabled={!offset} onClick={() => page(offset - 20)}>
              Newer
            </button>
            <button
              disabled={entries.length < 20}
              onClick={() => page(offset + 20)}
            >
              Older
            </button>
          </div>
        </section>
      )}
      {e && graph && (view !== "history" || result) && (
        <div className="labgrid">
          <details open className="labpanel">
            <summary>Configure · {mode}</summary>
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
                  onClick={() => {
                    const nodes = catalog.graph.nodes.map((v, i) => ({
                      id: v.id,
                      x: 40 + (i % 5) * 125,
                      y: 50 + Math.floor(i / 5) * 95,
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
                        goal: "0204",
                        edges: catalog.graph.edges.map((v) => ({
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
                  <input
                    type="number"
                    value={e.world.size}
                    onChange={(v) =>
                      change({
                        ...e,
                        world: { ...e.world, size: +v.target.value },
                      })
                    }
                  />
                </label>
                <p>Click a cell to cycle dirt, wall, robot and open.</p>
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
                <button onClick={() => show(undefined)}>Edit inputs</button>
              )}
            </div>
            {result ? (
              <Replay key={result.id} r={result} />
            ) : mode === "search" || mode === "compare" ? (
              <Canvas g={graph} change={(g) => change({ ...e, graph: g })} />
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
                        onClick={() =>
                          change({
                            ...e,
                            world: {
                              ...w,
                              start: b ? i : c ? 0 : w.start,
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
