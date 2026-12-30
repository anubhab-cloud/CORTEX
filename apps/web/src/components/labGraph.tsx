"use client";
import { useState, useId, useRef } from "react";
import { Models } from "@/lib/api";
export type Exp = Required<Models["Experiment-Output"]>;
type G = Exp["graph"];
type R = Models["Snapshot"]["searches"][number];
export function Canvas({
  g: graph,
  change,
  r,
  index = 0,
}: {
  g: G;
  change?: (g: G) => void;
  r?: R;
  index?: number;
}) {
  const marker = useId().replaceAll(":", "");
  const [zoom, z] = useState(1),
    [pan, p] = useState([0, 0]),
    [preview, setPreview] = useState<G>();
  const drag = useRef<{ id: string; x: number; y: number; preview?: G } | undefined>(undefined);
  const g = preview ?? graph;
  function endDrag(commit: boolean) {
    const last = drag.current?.preview;
    drag.current = undefined;
    setPreview(undefined);
    if (commit && last && change) change(last);
  }
  const s = r?.steps[index],
    path = s?.kind === "finish" ? (r?.path ?? []) : [];
  const point = (id: string) => g.nodes.find((n) => n.id === id)!;
  return (
    <>
      <svg
        role="img"
        aria-label="Search graph. Node list below."
        style={{ touchAction: "none", width: "100%" }}
        viewBox={`${-40 + pan[0]} ${-40 + pan[1]} ${680 / zoom} ${480 / zoom}`}
        onPointerDown={(e) => {
          if (!e.isPrimary || e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = {id: (e.target as SVGElement).closest("g[data-id]")?.getAttribute("data-id") ?? "", x:e.clientX, y:e.clientY};
        }}
        onPointerMove={(e) => {
          const current = drag.current;
          if (!e.isPrimary || !current) return;
          const mat = e.currentTarget.getScreenCTM();
          if (!mat) return;
          if (!current.id || !change) {
            const dx = (e.clientX-current.x)/mat.a, dy = (e.clientY-current.y)/mat.d;
            p((old) => [old[0]-dx, old[1]-dy]);
            current.x=e.clientX;
            current.y=e.clientY;
          } else {
            const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(mat.inverse());
            const next = {
              ...graph,
              nodes: graph.nodes.map((n) => n.id !== current.id ? n : {
                ...n,
                x: Math.min(600, Math.max(0, q.x)),
                y: Math.min(400, Math.max(0, q.y)),
              }),
            };
            current.preview = next;
            setPreview(next);
          }
        }}
        onPointerUp={(e) => { if (e.isPrimary) endDrag(true); }}
        onPointerCancel={() => endDrag(false)}
        onLostPointerCapture={() => endDrag(false)}
      >
        <defs>
          <marker
            id={marker}
            markerWidth="7"
            markerHeight="7"
            refX="6"
            refY="3"
            orient="auto"
          >
            <path d="M0 0L6 3L0 6Z" fill="#476862" />
          </marker>
        </defs>
        {g.edges.map(({ a, b, w }, i) => {
          const u = point(a),
            v = point(b),
            dx = v.x - u.x,
            dy = v.y - u.y,
            l = Math.hypot(dx, dy) || 1;
          const match = (x: string, y: string) =>
            (a === x && b === y) || (!g.directed && a === y && b === x);
          const hot =
            match(s?.edge[0] ?? "", s?.edge[1] ?? "") ||
            path.some((x, k) => match(x, path[k + 1]));
          return (
            <g key={i}>
              <line
                x1={u.x}
                y1={u.y}
                x2={v.x - (29 * dx) / l}
                y2={v.y - (29 * dy) / l}
                stroke={hot ? "#c86521" : "#78908b"}
                strokeWidth={hot ? 6 : 3}
                strokeDasharray={hot && s?.kind === "reject" ? "6 5" : ""}
                markerEnd={g.directed ? "url(#" + marker + ")" : undefined}
              />
              <text
                x={u.x + dx / 2}
                y={u.y + dy / 2 - 7}
                stroke="white"
                strokeWidth="6"
                paintOrder="stroke"
                textAnchor="middle"
                fontSize="20"
              >
                {w}
              </text>
            </g>
          );
        })}
        {g.nodes.map((n) => {
          const i = n.id,
            f = s?.frontier.includes(i),
            v = s?.visited.includes(i),
            active = s?.node === i;
          return (
            <g
              key={i}
              data-id={i}
              transform={`translate(${n.x} ${n.y})`}
              style={{ cursor: change ? "grab" : "move" }}
            >
              <circle
                r={active ? 28 : 24}
                strokeDasharray={f ? "6 3" : ""}
                fill={v ? "#135e55" : f ? "#ffe3c6" : "white"}
                stroke={active || path.includes(i) ? "#cb6523" : "#16564e"}
                strokeWidth={active ? 6 : 3}
              />
              <text
                textAnchor="middle"
                y="6"
                fill={v ? "white" : "#133c38"}
                fontSize={i.length > 3 ? 12 : 19}
              >
                {i}
              </text>
              <text textAnchor="middle" y="-32" fontSize="15">
                {i === g.start ? "Start " : ""}
                {i === g.goal ? "Goal " : ""}
                {active ? "▼" : f ? "Q" : v ? "✓" : ""}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="labrow">
        <button aria-label="Zoom graph out" disabled={zoom <= .5} onClick={() => z(Math.max(0.5, zoom - 0.2))}>−</button>
        <button
          onClick={() => {
            z(1);
            p([0, 0]);
          }}
        >
          Fit
        </button>
        <button aria-label="Zoom graph in" disabled={zoom >= 3} onClick={() => z(Math.min(3, zoom + 0.2))}>+</button>
        <small>Drag to pan · Q frontier · ✓ visited</small>
      </div>
      <details>
        <summary>Graph list</summary>
        {g.nodes.map((n) => (
          <p key={n.id}>
            {n.id} · h {n.h} ·{" "}
            {g.edges
              .filter((e) => e.a === n.id || (!g.directed && e.b === n.id))
              .map((e) => (e.a === n.id ? e.b : e.a) + " (" + e.w + ")")
              .join(", ")}
          </p>
        ))}
      </details>
    </>
  );
}
export function Editor({ g, set }: { g: G; set: (g: G) => void }) {
  const [name, input] = useState(""),
    [a, from] = useState(""),
    [b, to] = useState("");
  const ids = g.nodes.map((n) => n.id),
    options = ids.map((i) => <option key={i}>{i}</option>);
  const reverseEdges = g.directed && g.edges.some((e, i) => g.edges.some((t, j) => i !== j && e.a === t.b && e.b === t.a));
  const x = ids.includes(a) ? a : g.start,
    y = ids.includes(b) ? b : g.goal;
  function rename(old: string, id: string) {
    if (!/^[\w-]{1,18}$/.test(id) || ids.includes(id)) return;
    const swap = (s: string) => (s === old ? id : s);
    set({
      ...g,
      start: swap(g.start),
      goal: swap(g.goal),
      nodes: g.nodes.map((n) => ({ ...n, id: swap(n.id) })),
      edges: g.edges.map((e) => ({ ...e, a: swap(e.a), b: swap(e.b) })),
    });
  }
  return (
    <>
      <div className="labrow">
        {(["start", "goal"] as const).map((k) => (
          <label key={k}>
            {k}
            <select
              value={g[k]}
              onChange={(e) => set({ ...g, [k]: e.target.value })}
            >
              {options}
            </select>
          </label>
        ))}
      </div>
      <label>
        <input
          type="checkbox"
          checked={g.directed}
          disabled={reverseEdges}
          onChange={() => set({ ...g, directed: !g.directed })}
        />{" "}
        Directed
      </label>
      {reverseEdges && <small>Remove one edge from each opposite-direction pair to make this graph undirected.</small>}
      <label>
        Heuristic
        <select
          value={g.heuristic}
          onChange={(e) =>
            set({ ...g, heuristic: e.target.value as G["heuristic"] })
          }
        >
          <option>manual</option>
          <option>zero</option>
          <option>distance</option>
        </select>
      </label>
      <div className="labrow">
        <input
          aria-label="Node ID"
          placeholder="Node ID"
          value={name}
          onChange={(e) => input(e.target.value)}
        />
        <button
          disabled={ids.length >= 50 || !/^[\w-]{1,18}$/.test(name) || ids.includes(name)}
          onClick={() => {
            const spots = Array.from({length:54}, (_, i) => ({x:46 + (i%9)*63, y:45 + Math.floor(i/9)*62}));
            const position = spots.find((p) => g.nodes.every((n) => Math.hypot(n.x-p.x, n.y-p.y) > 45)) ?? {x:300,y:200};
            set({
              ...g,
              nodes: [...g.nodes, { id: name, ...position, h: 0 }],
            });
            input("");
          }}
        >
          Add node
        </button>
      </div>
      <details>
        <summary>Nodes & heuristics · {ids.length}</summary>
        {g.nodes.map((n) => (
          <div className="labrow" key={n.id}>
            <button onClick={() => rename(n.id, prompt("Rename", n.id) ?? "")}>
              {n.id}
            </button>{" "}
            h
            <input
              type="number"
              min={0} max={1000000} step={1}
              aria-label={"h " + n.id}
              value={n.h}
              onChange={(e) =>
                set({
                  ...g,
                  nodes: g.nodes.map((v) =>
                    v === n ? { ...v, h: Math.min(1000000, Math.max(0, Math.trunc(Number(e.target.value) || 0))) } : v,
                  ),
                })
              }
            />
            <button
              disabled={[g.start, g.goal].includes(n.id)}
              onClick={() =>
                set({
                  ...g,
                  nodes: g.nodes.filter((v) => v !== n),
                  edges: g.edges.filter((e) => ![e.a, e.b].includes(n.id)),
                })
              }
            >
              ×
            </button>
          </div>
        ))}
      </details>
      <div className="labrow">
        <select
          aria-label="From"
          value={x}
          onChange={(e) => from(e.target.value)}
        >
          {options}
        </select>
        <select aria-label="To" value={y} onChange={(e) => to(e.target.value)}>
          {options}
        </select>
        <button
          disabled={
            g.edges.length >= 150 || x === y ||
            g.edges.some(
              (e) =>
                (e.a === x && e.b === y) ||
                (!g.directed && e.a === y && e.b === x),
            )
          }
          onClick={() =>
            set({ ...g, edges: [...g.edges, { a: x, b: y, w: 1 }] })
          }
        >
          Add edge
        </button>
      </div>
      <details open>
        <summary>Weights · {g.edges.length}</summary>
        {g.edges.map((e, k) => (
          <div className="labrow" key={k}>
            {e.a} {g.directed ? "→" : "—"} {e.b}
            <input
              type="number"
              min={0} max={1000000} step={1}
              aria-label={"Weight " + e.a + e.b}
              value={e.w}
              onChange={(v) =>
                set({
                  ...g,
                  edges: g.edges.map((t) =>
                    t === e ? { ...t, w: Math.min(1000000, Math.max(0, Math.trunc(Number(v.target.value) || 0))) } : t,
                  ),
                })
              }
            />
            <button
              onClick={() =>
                set({ ...g, edges: g.edges.filter((t) => t !== e) })
              }
            >
              ×
            </button>
          </div>
        ))}
      </details>
    </>
  );
}
