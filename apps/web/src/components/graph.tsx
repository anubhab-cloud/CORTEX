"use client";
import { Network as HeadingIcon } from "lucide-react";
import { WorkspaceHeading } from "./workspace-heading";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useRef, useState, useLayoutEffect } from "react";
import { route, useCourse } from "./desk";
import "./graph.css";

export function Graph() {
  const { nodes, catalog, states } = useCourse();
  const requested = useSearchParams().get("topic");
  const router = useRouter();
  const pick = (id: string) => router.replace("/knowledge?topic=" + encodeURIComponent(id), {scroll:false});
  const [zoom, scale] = useState(1);
  const [list, toggle] = useState(false);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const selected = nodes.find((n) => n.id === requested) ?? nodes[0];
  const map = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const view = map.current;
    const node = view?.querySelector(".node[aria-pressed=true]");
    if (view && node) {
      const box = view.getBoundingClientRect(),
        target = node.getBoundingClientRect();
      view.scrollBy(
        target.left - box.left + (target.width - box.width) / 2,
        target.top - box.top + (target.height - box.height) / 2,
      );
    }
  }, [selected?.id, zoom, list]);
  if (!selected) return <div className="academic knowledge-board"><WorkspaceHeading icon={HeadingIcon} section="Study / Synthetic prerequisites" title="Knowledge map" description="No enrolled topics are available yet."/><Link className="btn" href="/settings">Choose subjects</Link></div>;
  const edges = catalog.graph.edges.filter(
    (e) => states.has(e.source) && states.has(e.target),
  );
  const previous = nodes.filter((n) =>
    edges.some((e) => e.source === n.id && e.target === selected.id),
  );
  const next = nodes.filter((n) =>
    edges.some((e) => e.target === n.id && e.source === selected.id),
  );
  // Increasing curriculum IDs are a topological ordering guaranteed by the edge constraint.
  const depths = new Map<string, number>();
  for (const n of [...nodes].sort((a, b) => a.id.localeCompare(b.id))) {
    depths.set(
      n.id,
      Math.max(
        0,
        ...edges
          .filter((e) => e.target === n.id)
          .map((e) => 1 + (depths.get(e.source) ?? 0)),
      ),
    );
  }
  const levels = Array.from(new Set(depths.values())).map((d) =>
    nodes.filter((n) => depths.get(n.id) === d),
  );
  const width = Math.max(640, Math.max(...levels.map((l) => l.length)) * 202),
    height = levels.length * 107 + 22;
  const points = new Map(
    levels.flatMap((row, i) =>
      row.map(
        (n, j) =>
          [
            n.id,
            {
              x: width / 2 + 202 * (j - (row.length - 1) / 2),
              y: 46 + 107 * i,
            },
          ] as const,
      ),
    ),
  );
  const finished = (key: string) => states.get(key)?.completed;
  return (
    <div className="academic knowledge-board">
      <WorkspaceHeading icon={HeadingIcon} section="Study / Synthetic prerequisites" title="Knowledge map" description="Explore relationships across your enrolled topics."/>
      <div className="row mb-4">
        <p>
          Follow the arrows from a prerequisite to its next topic. A check marks
          completion.
        </p>
        <div className="flex flex-wrap gap-2">
          {!list && (
            <>
              <button
                className="btn secondary"
                aria-label="Zoom out"
                disabled={zoom <= 0.5}
                onClick={() => scale(zoom - 0.25)}
              >
                −
              </button>
              <button title="Reset zoom" className="link" onClick={() => scale(1)}>
                {Math.round(zoom * 100)}%
              </button>
              <button
                className="btn secondary"
                aria-label="Zoom in"
                disabled={zoom >= 2}
                onClick={() => scale(zoom + 0.25)}
              >
                +
              </button>
            </>
          )}
          <button className="btn" onClick={() => toggle(!list)}>
            {list ? "Map view" : "List view"}
          </button>
        </div>
      </div>
      <div className="mapGrid">
        {list ? (
          <div className="nodeList">
            {nodes.map((n) => (
              <button
                key={n.id}
                aria-pressed={n.id === selected.id}
                onClick={() => pick(n.id)}
              >
                {n.title} · {states.get(n.id)?.status}
              </button>
            ))}
          </div>
        ) : (
          <div
            className="map"
            ref={map}
            role="region"
            aria-label="Scroll or drag to pan the topic map"
            tabIndex={0}
            onPointerDown={(e) => {
              if (
                e.pointerType !== "mouse" || e.button !== 0 || !e.isPrimary ||
                (e.target as Element).closest("button")
              )
                return;
              const el = e.currentTarget;
              el.setPointerCapture(e.pointerId);
              drag.current = {
                x: e.clientX + el.scrollLeft,
                y: e.clientY + el.scrollTop,
              };
            }}
            onLostPointerCapture={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
            onPointerUp={() => (drag.current = null)}
            onPointerMove={(e) => {
              if (drag.current)
                e.currentTarget.scrollTo(
                  drag.current.x - e.clientX,
                  drag.current.y - e.clientY,
                );
            }}
          >
            <div
              style={{
                width: width * zoom,
                height: height * zoom,
                overflow: "hidden",
                margin: "auto",
              }}
            >
              <div
                style={{
                  position: "relative",
                  width,
                  height,
                  transform: "scale(" + zoom + ")",
                  transformOrigin: "top left",
                }}
              >
                <svg width={width} height={height} aria-hidden>
                  <defs>
                    <marker
                      id="arrow"
                      markerWidth="6"
                      markerHeight="6"
                      refX="5"
                      refY="3"
                      orient="auto"
                    >
                      <path d="M0 0L6 3L0 6Z" fill="var(--graph-edge)" />
                    </marker>
                  </defs>
                  {edges.map((e) => {
                    const a = points.get(e.source)!,
                      b = points.get(e.target)!;
                    return (
                      <path
                        key={e.source + e.target}
                        d={`M${a.x} ${a.y + 28} C${a.x} ${a.y + 58} ${b.x} ${b.y - 58} ${b.x} ${b.y - 30}`}
                        fill="none"
                        stroke={
                          e.source === selected.id || e.target === selected.id
                            ? "var(--graph-edge)"
                            : "var(--graph-edge-muted)"
                        }
                        strokeWidth="2"
                        markerEnd="url(#arrow)"
                      />
                    );
                  })}
                </svg>
                {nodes.map((n) => {
                  const p = points.get(n.id)!;
                  return (
                    <button
                      className="node"
                      key={n.id}
                      style={{ top: p.y - 28, left: p.x - 90 }}
                      aria-pressed={selected.id === n.id}
                      onClick={() => pick(n.id)}
                    >
                      {finished(n.id) ? "✓ " : ""}
                      {n.title}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
        <aside className="panel" aria-live="polite">
          <div className="eyebrow">{states.get(selected.id)?.status}</div>
          <h2>{selected.title}</h2>
          <Link className="btn" href={route(selected.id)}>
            Open lesson →
          </Link>
          {[previous, next].map((group, i) => (
            <section key={i}>
              <h3>{i ? "Leads to" : "Prerequisites"}</h3>
              {group.length ? (
                group.map((n) => (
                  <button
                    className="link"
                    key={n.id}
                    onClick={() => pick(n.id)}
                  >
                    {n.title}
                  </button>
                ))
              ) : (
                <p>None</p>
              )}
            </section>
          ))}
        </aside>
      </div>
    </div>
  );
}
