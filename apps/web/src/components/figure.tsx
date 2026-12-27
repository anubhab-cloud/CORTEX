"use client";
import { useState } from "react";
import { BookOpen, Sparkles, Network, ListChecks } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";

const items = [
  [BookOpen, "Learning", "Read a lesson on graph search."],
  [Sparkles, "AI assistant", "Draft a question about paths."],
  [Network, "Knowledge", "Link notes on nodes and edges."],
  [ListChecks, "Assessment", "Practice comparing two routes."],
] as const;
const paths = [
  "M105 120Q300 8 495 120T495 350Q300 462 105 350T105 120Z",
  "M95 245C95 88 505 88 505 245S95 402 95 245Z",
  "M300 30C451 30 451 440 300 440S149 30 300 30Z",
];
const nodes = [[124,165],[468,156],[104,323],[487,326],[300,69],[300,405]] as const;
export function Figure() {
  const [selected, set] = useState(0);
  const reduced = useReducedMotion();
  return (
    <figure>
      <div className="model">
        <div className="model-label"><span><i /> CORTEX / Learn network</span><span>0{selected + 1} / 04</span></div>
        <svg viewBox="0 0 600 470" aria-hidden="true">
          <defs>
            <linearGradient id="cortex-orbit" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#9e8af9"/><stop offset=".54" stopColor="#7d93ef"/><stop offset="1" stopColor="#79e3d1"/></linearGradient>
            <radialGradient id="cortex-core"><stop stopColor="#6f8cf5" stopOpacity=".9"/><stop offset=".72" stopColor="#6551c4" stopOpacity=".62"/><stop offset="1" stopColor="#383b80" stopOpacity=".15"/></radialGradient>
          </defs>
          <circle cx="300" cy="235" r="184" fill="none" stroke="#7182b8" strokeOpacity=".26" strokeDasharray="2 7"/>
          <circle cx="300" cy="235" r="146" fill="none" stroke="#96a3e4" strokeOpacity=".24"/>
          <motion.g
            animate={{ rotate: [0, 14, -13, 22][selected] }}
            transition={{ duration: reduced ? 0 : .5, ease: "easeOut" }}
            style={{ transformOrigin: "300px 235px" }}
          >
            {paths.map((d,i)=><path key={d} d={d} fill="none" stroke="url(#cortex-orbit)" strokeWidth={i===0?2:1.3} strokeOpacity={i===0?.85:.52} transform={i===0?"rotate(-25 300 235)":i===1?"rotate(25 300 235)":"rotate(-40 300 235)"}/>)}
            {nodes.map(([x,y],i)=><g key={i}><circle cx={x} cy={y} r={8} fill="#1b2545" stroke="#ad9fff" strokeWidth="1.5"/><circle cx={x} cy={y} r="3" fill={i%2?"#87e5d5":"#d2c3ff"}/></g>)}
          </motion.g>
          <circle cx="300" cy="235" r="88" fill="url(#cortex-core)" stroke="#bab0ff" strokeWidth="1.5"/>
          <circle cx="300" cy="235" r="70" fill="#1c2855" fillOpacity=".66" stroke="#b1c1ff" strokeOpacity=".65"/>
          <g stroke="#f1eaff" fill="none" strokeWidth="5" strokeLinecap="round">
            <path d="M334 198a48 48 0 1 0 0 73M320 212a29 29 0 1 0 0 46M307 227a12 12 0 1 0 0 16"/>
          </g>
          <circle cx="337" cy="235" r="7" fill="#a3ecdd"/>
          <text textAnchor="middle" x="300" y="351" fill="#b9c7e9" fontSize="9" letterSpacing="2.5">KNOWLEDGE CORE</text>
        </svg>
        {items.map(([Icon, label], i) => (
          <button key={label} className={"pin p" + i} aria-pressed={selected === i} onClick={() => set(i)}>
            <Icon size={17} />{label}
          </button>
        ))}
      </div>
      <figcaption aria-live="polite">
        <span>Illustration</span>
        <motion.div key={selected} initial={{ y: 4, opacity:.6 }} animate={{ y: 0, opacity:1 }} transition={{duration:reduced?0:.22}}>{items[selected][2]}</motion.div>
      </figcaption>
    </figure>
  );
}
