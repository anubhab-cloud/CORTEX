"use client";
import { useState } from "react";
import { ArrowRight, RotateCcw } from "lucide-react";
import Link from "next/link";

const vertices = [
  { id: "A", x: 34, y: 70 },
  { id: "B", x: 136, y: 70 },
  { id: "C", x: 244, y: 26 },
  { id: "D", x: 244, y: 114 },
] as const;
const edges = [["A", "B"], ["B", "C"], ["B", "D"], ["C", "D"]] as const;
const frames = [
  { visited: [], queue: ["A"], message: "Start at A. The frontier contains only A." },
  { visited: ["A"], queue: ["B"], message: "Visit A, then enqueue its neighbour B." },
  { visited: ["A", "B"], queue: ["C", "D"], message: "Visit B. C and D enter the queue in that order." },
  { visited: ["A", "B", "C"], queue: ["D"], message: "Visit C. D is already in the queue, so do not enqueue it again." },
  { visited: ["A", "B", "C", "D"], queue: [], message: "Found D. The shortest path by edge count is A → B → D (2 edges)." },
];

export function LandingLab() {
  const [step, setStep] = useState(0);
  const frame = frames[step], done = step === frames.length - 1;
  return (
    <div className="lab-mini">
      <div className="lab-mini-top"><span>Breadth-first search</span><span>Step {step + 1} / {frames.length}</span></div>
      <svg viewBox="0 0 280 140" role="img" aria-label="Graph: A linked to B, B linked to C and D, C linked to D">
        {edges.map(([from,to]) => {
          const a=vertices.find(v=>v.id===from)!, b=vertices.find(v=>v.id===to)!;
          return <line key={from+to} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={done && (from+to==="AB" || from+to==="BD") ? "solved" : ""}/>;
        })}
        {vertices.map(v=>{
          const state = frame.visited.includes(v.id) ? "visited" : frame.queue.includes(v.id) ? "queued" : "waiting";
          return <g key={v.id} className={state}><circle cx={v.x} cy={v.y} r={17}/><text x={v.x} y={v.y+4} textAnchor="middle">{v.id}</text></g>;
        })}
      </svg>
      <div className="lab-mini-legend" aria-label="Graph legend"><span><i className="queued" aria-hidden="true"/> Queued</span><span><i className="visited" aria-hidden="true"/> Visited</span><span><i className="waiting" aria-hidden="true"/> Unvisited</span></div>
      <div className="lab-mini-queue"><span>FIFO queue</span><div>{frame.queue.length ? frame.queue.map(id=><span key={id}>{id}</span>) : <span>Empty</span>}</div></div>
      <p className="lab-mini-message" aria-live="polite">{frame.message}</p>
      <div className="lab-mini-actions">
        <button type="button" className="lab-mini-step" disabled={done} onClick={()=>setStep(s=>Math.min(s+1,frames.length-1))}>Next step <ArrowRight size={15}/></button>
        <button type="button" aria-label="Reset search example" onClick={()=>setStep(0)}><RotateCcw size={15}/> Reset</button>
        <Link href="/lab">Open full lab <ArrowRight size={13}/></Link>
      </div>
    </div>
  );
}
