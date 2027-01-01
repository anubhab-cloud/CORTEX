"use client";

import { useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  Check,
  Circle,
  LockKeyhole,
  X,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { StudyGlyph } from "@/components/public-study-glyphs";

const items = [
  ["lesson", "Learning", "Read a lesson on graph search.", "/learn"],
  ["assistant", "AI assistant", "Draft a question about paths.", "/assistant"],
  ["knowledge", "Knowledge", "Link notes on nodes and edges.", "/knowledge"],
  ["assessment", "Assessment", "Practice comparing two routes.", "/demo/exam"],
] as const;

function GraphDemo() {
  return (
    <div
      className="preview-graph"
      aria-label="Illustrative graph showing selected course prerequisites"
    >
      <svg
        viewBox="0 0 320 190"
        role="img"
        aria-label="Agent architecture leads to BFS, which leads to uniform cost search, which leads to A star"
      >
        <g fill="none" stroke="var(--graph-edge-muted)" strokeWidth="1.8">
          <path d="M160 42V72H84V90M132 108H188M236 127V144H160V155" />
        </g>
        <g fill="var(--surface)" stroke="var(--graph-edge-muted)">
          <rect x="84" y="10" width="152" height="33" rx="5" />
          <rect x="36" y="89" width="96" height="38" rx="5" />
          <rect x="188" y="89" width="96" height="38" rx="5" />
          <rect
            x="112"
            y="154"
            width="96"
            height="29"
            rx="5"
            fill="var(--accent-soft)"
            stroke="var(--graph-edge)"
          />
        </g>
        <g
          fill="var(--ink)"
          fontSize="12"
          fontFamily="DM Sans Variable, sans-serif"
          fontWeight="650"
          textAnchor="middle"
        >
          <text x="160" y="31">
            Agent architecture
          </text>
          <text x="84" y="112">
            BFS
          </text>
          <text x="236" y="112">
            UCS
          </text>
          <text x="160" y="173">
            A* search
          </text>
        </g>
      </svg>
    </div>
  );
}

export function Figure({ onTrace }: { onTrace: () => void }) {
  const [selected, set] = useState(0);
  const reduced = useReducedMotion();
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  return (
    <figure className="study-preview">
      <div className="preview-window">
        <div className="preview-browser">
          <div className="window-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
          <span>
            <span className="preview-live-dot" /> CORTEX / guided preview
          </span>
          <span className="preview-index">0{selected + 1} / 04</span>
        </div>
        <div className="preview-layout">
          <div className="preview-rail" role="group" aria-label="Explore product preview">
            {items.map(([glyph, label], i) => (
              <button
                key={label}
                type="button"
                aria-pressed={selected === i}
                onClick={() => set(i)}
              >
                <StudyGlyph name={glyph} size={21}/>
                <span>{label}</span>
              </button>
            ))}
            <span className="preview-rail-end">
              SAMPLE COURSE
              <br />
              AI 101
            </span>
          </div>
          <motion.div
            key={selected}
            className="preview-content"
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduced ? 0 : 0.22 }}
          >
            <div className="preview-kicker">
              <span>Sample workspace</span>
              <ArrowDownRight size={15} />
            </div>
            {selected === 0 && (
              <>
                <div className="preview-content-heading">
                  <span className="preview-chip">MODULE 02</span>
                  <h3>Breadth-first search</h3>
                </div>
                <div className="preview-lesson">
                  <div>
                    <StudyGlyph name="document" size={23}/>
                    <b>Lesson notes</b>
                  </div>
                  <p>
                    Explore the graph one layer at a time. With equal edge
                    costs, the first shallowest goal has minimum cost.
                  </p>
                  <span>FIFO queue · Definition</span>
                </div>
                <a className="lesson-trace" href="#lab" onClick={onTrace}>
                  <svg viewBox="0 0 180 64" role="img" aria-label="Search visits A, then B, then C and D">
                    <path d="M18 32H78L150 13V51L78 32" fill="none" stroke="currentColor" opacity=".45" strokeWidth="2" />
                    {[[18,32],[78,32],[150,13],[150,51]].map(([x,y],i) => (
                      <g key={i} transform={`translate(${x} ${y})`}>
                        <circle r="12" style={{animationDelay: i * 0.42 + "s"}} />
                        <text y="4" textAnchor="middle">{String.fromCharCode(65+i)}</text>
                      </g>
                    ))}
                  </svg>
                  <span>Trace the search <ArrowUpRight size={15} /></span>
                </a>
              </>
            )}
            {selected === 1 && (
              <>
                <div className="preview-content-heading">
                  <span className="preview-chip">COURSE-GROUNDED</span>
                  <h3>Compare two algorithms</h3>
                </div>
                <p className="preview-user">How is BFS different from DFS?</p>
                <div className="preview-answer">
                  <StudyGlyph name="assistant" size={23}/>
                  <p>
                    One explores levels first; the other follows a branch and
                    backtracks. Compare definitions from the course.
                  </p>
                </div>
                <div className="preview-check">
                  <StudyGlyph name="lesson" size={19}/> Two source passages · illustrative
                </div>
              </>
            )}
            {selected === 2 && (
              <>
                <div className="preview-content-heading">
                  <span className="preview-chip">KNOWLEDGE MAP</span>
                  <h3>Search prerequisites</h3>
                </div>
                <GraphDemo />
              </>
            )}
            {selected === 3 && (
              <>
                <div className="preview-content-heading">
                  <span className="preview-chip">QUICK PRACTICE</span>
                  <h3>Which uses a FIFO queue?</h3>
                </div>
                <div className="preview-quiz" role="group" aria-label="Choose a queue algorithm">
                  {["Breadth-first search", "Depth-first search"].map(
                    (label, i) => (
                      <button
                        type="button"
                        aria-pressed={quizChoice === i}
                        key={label}
                        onClick={() => setQuizChoice(i)}
                      >
                        {quizChoice === i ? (
                          i === 0 ? <Check size={16} aria-hidden="true"/> : <X size={16} aria-hidden="true"/>
                        ) : (
                          <Circle size={16} />
                        )}{" "}
                        {label}
                      </button>
                    ),
                  )}
                </div>
                {quizChoice !== null && (
                  <p aria-live="polite" className={`preview-feedback ${quizChoice === 1 ? "incorrect" : ""}`}>
                    {quizChoice === 0
                      ? "Correct — BFS expands the oldest frontier first."
                      : "Not quite — DFS typically uses a stack."}
                  </p>
                )}
              </>
            )}
            <Link href={items[selected][3]} className="preview-open">
              <span>Open {items[selected][1]}</span><span className="preview-link-note">{selected === 3 ? "Public demo" : <><LockKeyhole size={12} aria-hidden="true"/> Sign in</>} <ArrowUpRight size={15} aria-hidden="true"/></span>
            </Link>
          </motion.div>
        </div>
      </div>
      <figcaption aria-live="polite">
        <span>0{selected + 1} / 04</span>
        {items[selected][2]}
      </figcaption>
    </figure>
  );
}
