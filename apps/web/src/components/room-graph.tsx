"use client";

import { useId, useState } from "react";
import type { Models } from "@/lib/api";

type Graph = Models["Graph-Input"];
type SavedGraph = Models["GraphCard-Output"]["graph"];
type GraphCard = Models["GraphCard-Input"];
const nodeName = /^[A-Za-z0-9_-]{1,18}$/;
const validCost = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 1_000_000;

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function validate(value: unknown): Graph {
  if (!object(value))
    throw new Error("Use a graph object, not a list or plain text.");
  if (
    Object.keys(value).some(
      (k) =>
        ![
          "id",
          "version",
          "nodes",
          "edges",
          "start",
          "goal",
          "directed",
          "heuristic",
        ].includes(k),
    )
  )
    throw new Error(
      "Unknown graph property. Use only the fields exported by AI Lab.",
    );
  if (value.version !== undefined && value.version !== 1)
    throw new Error("Graph version must be 1.");
  if (
    value.id !== undefined &&
    (typeof value.id !== "string" || !nodeName.test(value.id))
  )
    throw new Error("Invalid graph ID.");
  if (typeof value.directed !== "boolean")
    throw new Error("Choose a directed or undirected graph.");
  if (
    value.heuristic !== undefined &&
    (typeof value.heuristic !== "string" ||
      !["manual", "zero", "distance"].includes(value.heuristic))
  )
    throw new Error("Invalid heuristic.");
  if (
    !Array.isArray(value.nodes) ||
    value.nodes.length < 1 ||
    value.nodes.length > 50
  )
    throw new Error("A graph needs 1–50 nodes.");
  const ids = new Set<string>();
  for (const node of value.nodes) {
    if (
      !object(node) ||
      Object.keys(node).some((k) => !["id", "x", "y", "h"].includes(k)) ||
      typeof node.id !== "string" ||
      !nodeName.test(node.id)
    )
      throw new Error(
        "Use unique node names with 1–18 letters, numbers, underscores or hyphens.",
      );
    if (ids.has(node.id)) throw new Error(`Node ${node.id} is listed twice.`);
    ids.add(node.id);
    if (
      typeof node.x !== "number" ||
      !Number.isFinite(node.x) ||
      node.x < 0 ||
      node.x > 600 ||
      typeof node.y !== "number" ||
      !Number.isFinite(node.y) ||
      node.y < 0 ||
      node.y > 400
    )
      throw new Error(
        `Node ${node.id} must have x between 0–600 and y between 0–400.`,
      );
    if (node.h !== undefined && !validCost(node.h))
      throw new Error(`Node ${node.id} has an invalid heuristic cost.`);
  }
  if (
    typeof value.start !== "string" ||
    typeof value.goal !== "string" ||
    !ids.has(value.start) ||
    !ids.has(value.goal)
  )
    throw new Error("Start and goal must be names from your node list.");
  if (!Array.isArray(value.edges) || value.edges.length > 150)
    throw new Error("Choose up to 150 edges.");
  const seen = new Set<string>();
  for (const edge of value.edges) {
    if (
      !object(edge) ||
      Object.keys(edge).some((k) => !["a", "b", "w"].includes(k)) ||
      typeof edge.a !== "string" ||
      typeof edge.b !== "string" ||
      !ids.has(edge.a) ||
      !ids.has(edge.b)
    )
      throw new Error("Every edge must connect two existing nodes.");
    const key = (
      value.directed ? [edge.a, edge.b] : [edge.a, edge.b].sort()
    ).join(":");
    if (seen.has(key))
      throw new Error(`Duplicate edge: ${edge.a} to ${edge.b}.`);
    seen.add(key);
    if (edge.w !== undefined && !validCost(edge.w))
      throw new Error(
        `Edge ${edge.a} to ${edge.b}: use a whole cost from 0–1,000,000.`,
      );
  }
  return value as unknown as Graph;
}

const sampleNodes = "A, B, C, D";
const sampleEdges = "A B 1\nA C 4\nB D 2\nC D 1";
function guidedGraph(
  nodes: string,
  edges: string,
  start: string,
  goal: string,
  directed: boolean,
  heuristic: "zero" | "distance",
): Graph {
  const names = nodes
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean);
  // Cap before laying out or parsing thousands of input tokens.
  if (names.length > 50) throw new Error("Use at most 50 nodes.");
  const lines = edges
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length > 150) throw new Error("Use at most 150 edges.");
  const columns = Math.min(
    8,
    Math.max(1, Math.ceil(Math.sqrt(names.length * 1.5))),
  );
  const rows = Math.max(1, Math.ceil(names.length / columns));
  const result = {
    nodes: names.map((id, i) => ({
      id,
      x: columns === 1 ? 300 : 40 + (520 * (i % columns)) / (columns - 1),
      y: rows === 1 ? 200 : 40 + (320 * Math.floor(i / columns)) / (rows - 1),
    })),
    edges: lines.map((line, i) => {
      const parts = line.split(/[\s,]+/);
      if (
        parts.length < 2 ||
        parts.length > 3 ||
        (parts[2] !== undefined && !/^\d+$/.test(parts[2]))
      )
        throw new Error(
          `Edge line ${i + 1}: enter two node names and an optional whole-number cost, e.g. A B 2.`,
        );
      return {
        a: parts[0],
        b: parts[1],
        w: parts[2] === undefined ? 1 : Number(parts[2]),
      };
    }),
    start: start.trim(),
    goal: goal.trim(),
    directed,
    heuristic,
  };
  return validate(result);
}

export function RoomGraphForm({
  pending,
  add,
}: {
  pending: boolean;
  add: (card: GraphCard) => Promise<boolean>;
}) {
  const [title, setTitle] = useState("Search example");
  const [nodes, setNodes] = useState(sampleNodes);
  const [edges, setEdges] = useState(sampleEdges);
  const [start, setStart] = useState("A"),
    [goal, setGoal] = useState("D");
  const [directed, setDirected] = useState(false);
  const [heuristic, setHeuristic] = useState<"zero" | "distance">("zero");
  const [advanced, setAdvanced] = useState(false);
  const [raw, setRaw] = useState("");
  const [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  function changed() {
    setError("");
    setNotice("");
  }
  return (
    <details>
      <summary>Add a graph card</summary>
      <form
        className="grid gap-2 mt-3"
        onSubmit={async (e) => {
          e.preventDefault();
          if (pending) return;
          changed();
          try {
            if (!title.trim()) throw new Error("Give your graph a title.");
            let graph: Graph;
            if (advanced) {
              let parsed: unknown;
              try {
                parsed = JSON.parse(raw);
              } catch {
                throw new Error(
                  "This is not valid JSON. Paste an AI Lab graph, or turn off JSON import to use the simple editor.",
                );
              }
              graph = validate(parsed);
            } else
              graph = guidedGraph(
                nodes,
                edges,
                start,
                goal,
                directed,
                heuristic,
              );
            if (await add({ type: "graph", title: title.trim(), graph }))
              setNotice(
                "Graph shared with your study room. You can edit this draft for another card.",
              );
            else
              setError(
                "The graph was not saved. Your draft is still here; check the room connection and retry.",
              );
          } catch (e) {
            setError(
              e instanceof Error
                ? e.message
                : "Could not prepare the graph. Check your inputs.",
            );
          }
        }}
      >
        <label>
          Graph title
          <input
            className="field"
            maxLength={70}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              changed();
            }}
          />
        </label>
        <p className="room-board-caption">
          Start with a working example. Change the nodes and connections to
          explore BFS or A* together.
        </p>
        <label className="flex gap-2 items-center">
          <input
            type="checkbox"
            checked={advanced}
            onChange={(e) => {
              setAdvanced(e.target.checked);
              changed();
              if (e.target.checked && !raw) {
                try {
                  setRaw(
                    JSON.stringify(
                      guidedGraph(
                        nodes,
                        edges,
                        start,
                        goal,
                        directed,
                        heuristic,
                      ),
                      null,
                      2,
                    ),
                  );
                } catch {
                  setRaw("");
                }
              }
            }}
          />{" "}
          Import AI Lab JSON (optional)
        </label>
        {advanced ? (
          <label>
            Graph definition
            <textarea
              className="field font-mono"
              rows={8}
              maxLength={24000}
              value={raw}
              onChange={(e) => {
                setRaw(e.target.value);
                changed();
              }}
              placeholder="Paste an AI Lab graph JSON object"
            />
          </label>
        ) : (
          <>
            <label>
              Node names
              <input
                className="field"
                maxLength={1000}
                value={nodes}
                onChange={(e) => {
                  setNodes(e.target.value);
                  changed();
                }}
              />
            </label>
            <small>Separate node names with commas, e.g. A, B, C.</small>
            <label>
              Connections and costs
              <textarea
                className="field font-mono"
                rows={4}
                maxLength={7200}
                value={edges}
                onChange={(e) => {
                  setEdges(e.target.value);
                  changed();
                }}
              />
            </label>
            <small>
              One edge per line: A B 2 connects A and B with cost 2. Omit the
              cost for 1.
            </small>
            <div className="grid gap-2 grid-cols-2">
              <label>
                Start node
                <input
                  className="field"
                  maxLength={18}
                  value={start}
                  onChange={(e) => {
                    setStart(e.target.value);
                    changed();
                  }}
                />
              </label>
              <label>
                Goal node
                <input
                  className="field"
                  maxLength={18}
                  value={goal}
                  onChange={(e) => {
                    setGoal(e.target.value);
                    changed();
                  }}
                />
              </label>
            </div>
            <label className="flex gap-2 items-center">
              <input
                type="checkbox"
                checked={directed}
                onChange={(e) => {
                  setDirected(e.target.checked);
                  changed();
                }}
              />{" "}
              Directed connections
            </label>
            <label>
              A* heuristic
              <select
                className="field"
                value={heuristic}
                onChange={(e) => {
                  setHeuristic(e.target.value as "zero" | "distance");
                  changed();
                }}
              >
                <option value="zero">Zero (safe default)</option>
                <option value="distance">
                  Distance (scaled by edge costs)
                </option>
              </select>
            </label>
          </>
        )}
        {error && (
          <p className="rooms-alert" role="alert">
            {error}
          </p>
        )}
        {notice && (
          <p className="room-board-caption" role="status">
            {notice}
          </p>
        )}
        <button className="btn" disabled={pending}>
          Add graph
        </button>
      </form>
    </details>
  );
}

export function RoomGraphPreview({ graph }: { graph: SavedGraph }) {
  const marker = useId().replaceAll(":", "");
  return (
    <svg
      viewBox="-45 -45 690 490"
      role="img"
      aria-label={`Graph from ${graph.start} to ${graph.goal}`}
      style={{ width: "100%", display: "block" }}
    >
      <defs>
        <marker
          id={marker}
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="5"
          markerHeight="5"
          orient="auto-start-reverse"
        >
          <path d="M0 0L10 5L0 10Z" fill="currentColor" />
        </marker>
      </defs>
      {graph.edges.map((edge, i) => {
        const a = graph.nodes.find((n) => n.id === edge.a),
          b = graph.nodes.find((n) => n.id === edge.b);
        if (!a || !b) return null;
        if (edge.a === edge.b)
          return (
            <g key={i}>
              <path
                d={`M ${a.x + 12} ${a.y - 12} C ${a.x + 47} ${a.y - 42}, ${a.x + 47} ${a.y + 42}, ${a.x + 12} ${a.y + 12}`}
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                markerEnd={graph.directed ? `url(#${marker})` : undefined}
              />
              <text x={a.x + 32} y={a.y - 24} fontSize="16" fill="currentColor">
                {edge.w}
              </text>
            </g>
          );
        const dx = b.x - a.x,
          dy = b.y - a.y,
          len = Math.hypot(dx, dy) || 1;
        return (
          <g key={i}>
            <line
              x1={a.x}
              y1={a.y}
              x2={b.x - (dx * 18) / len}
              y2={b.y - (dy * 18) / len}
              stroke="currentColor"
              strokeWidth="3"
              markerEnd={graph.directed ? `url(#${marker})` : undefined}
            />
            <text
              x={(a.x + b.x) / 2}
              y={(a.y + b.y) / 2 - 8}
              fontSize="18"
              textAnchor="middle"
              fill="currentColor"
            >
              {edge.w}
            </text>
          </g>
        );
      })}
      {graph.nodes.map((n) => (
        <g key={n.id} transform={`translate(${n.x} ${n.y})`}>
          <circle
            r="16"
            fill={
              n.id === graph.start || n.id === graph.goal
                ? "#e6bc59"
                : "#fbf5dd"
            }
            stroke="#31584b"
            strokeWidth="3"
          />
          <text
            y="5"
            fontSize={n.id.length > 3 ? 11 : 16}
            fontWeight="600"
            textLength={n.id.length > 4 ? 27 : undefined}
            lengthAdjust="spacingAndGlyphs"
            fill="#15372c"
            textAnchor="middle"
          >
            {n.id}
          </text>
          {(n.id === graph.start || n.id === graph.goal) && (
            <text y="-22" fontSize="16" textAnchor="middle" fill="currentColor">
              {n.id === graph.start ? "Start" : ""}
              {n.id === graph.start && n.id === graph.goal ? " / " : ""}
              {n.id === graph.goal ? "Goal" : ""}
            </text>
          )}
        </g>
      ))}
    </svg>
  );
}
