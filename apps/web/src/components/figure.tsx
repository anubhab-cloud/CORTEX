"use client";
import { useEffect, useRef, useState } from "react";
import { BookOpen, Sparkles, Network, ListChecks } from "lucide-react";
import { motion } from "motion/react";

// Project a tubular trefoil onto the page. Paint back faces first for hidden lines.
function draw(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { sin, cos, PI, hypot } = Math;
  function point(i: number, j: number) {
    const u = (i * 2 * PI) / 224,
      v = (j * 2 * PI) / 44;
    const x = sin(u) + 2 * sin(2 * u),
      y = cos(u) - 2 * cos(2 * u),
      z = -sin(3 * u);
    const dx = cos(u) + 4 * cos(2 * u),
      dy = -sin(u) + 4 * sin(2 * u),
      dz = -3 * cos(3 * u);
    const d = hypot(dx, dy),
      l = hypot(d, dz);
    const a = 0.72 * cos(v),
      b = 0.72 * sin(v);
    return [
      300 + 62 * (x + (a * dy) / d + (b * dx * dz) / d / l),
      238 + 59 * (y - (a * dx) / d + (b * dy * dz) / d / l),
      z - (b * d) / l,
    ];
  }
  const faces = [];
  for (let i = 0; i < 224; i++)
    for (let j = 0; j < 44; j++) {
      const corners = [
        point(i, j),
        point(i + 1, j),
        point(i + 1, j + 1),
        point(i, j + 1),
      ];
      faces.push({ corners, z: corners.reduce((s, p) => s + p[2], 0) / 4 });
    }
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  ctx.clearRect(0, 0, 600, 470);
  for (const { corners, z } of faces.sort((a, b) => a.z - b.z)) {
    ctx.beginPath();
    for (const [x, y] of corners) ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = "hsl(166 31% " + (77 + z * 11) + "%)";
    ctx.fill();
    ctx.strokeStyle = "#115f5b";
    ctx.lineWidth = 0.64;
    ctx.stroke();
  }
}
const items = [
  [BookOpen, "Learning", "Read a lesson on graph search."],
  [Sparkles, "AI assistant", "Draft a question about paths."],
  [Network, "Knowledge", "Link notes on nodes and edges."],
  [ListChecks, "Assessment", "Practice comparing two routes."],
] as const;
export function Figure() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (ref.current) draw(ref.current);
  }, []);
  const [selected, set] = useState(0);
  return (
    <figure>
      <div className="model">
        <svg viewBox="0 0 600 470" aria-hidden="true">
          <g fill="none" stroke="#9bb6af" strokeWidth=".85">
            <circle cx="300" cy="234" r="225" strokeDasharray="3 5" />
            <ellipse
              cx="300"
              cy="235"
              rx="294"
              ry="141"
              transform="rotate(-25 300 235)"
            />
            <path d="M300 0V470M0 235H600" strokeDasharray="2 6" />
          </g>
          {[
            [82, 222],
            [416, 41],
            [498, 340],
            [205, 438],
          ].map(([x, y], i) => (
            <circle
              key={x}
              cx={x}
              cy={y}
              r="5"
              fill={i % 2 ? "#c58b38" : "#126b68"}
            />
          ))}
        </svg>
        <motion.canvas
          ref={ref}
          aria-hidden
          width="1200"
          height="940"
          animate={{ rotate: [0, 12, -10, 20][selected] }}
          transition={{ duration: 0.55 }}
        />
        {items.map(([Icon, label], i) => (
          <button
            key={label}
            className={"pin p" + i}
            aria-pressed={selected === i}
            onClick={() => set(i)}
          >
            <Icon size={17} />
            {label}
          </button>
        ))}
      </div>
      <figcaption aria-live="polite">
        <span>Illustration</span>
        <motion.div key={selected} initial={{ y: 4 }} animate={{ y: 0 }}>
          {items[selected][2]}
        </motion.div>
      </figcaption>
    </figure>
  );
}
