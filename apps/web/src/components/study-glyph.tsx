import type { ReactNode } from "react";
import type { Id } from "@/lib/sections";
import "./study-glyph.css";

export type StudyGlyphName = Id | "assistant" | "target" | "progress" | "history" | "bookmark" | "revision";

/**
 * Optical 24px technical-drawing set for Cortex. Every glyph shares an
 * 18–20px silhouette, rounded 1.7px pen, and a single purposeful detail.
 * Interactive marks decorate their real parent control, not agent activity.
 */
const marks: Record<StudyGlyphName, ReactNode> = {
  workspace: <>
    <rect x="3" y="3.5" width="18" height="17" rx="2"/>
    <path d="M3 8h18M9 8v12.5"/>
    <path d="M6 5.75h1.25M9.4 5.75h1.25" strokeWidth="1.1"/>
    <rect className="glyph-signal glyph-part" x="12.2" y="11.1" width="5.7" height="6.3" rx="1.15"/>
  </>,
  learn: <>
    <path d="M12 6.2C9.6 4.5 6.7 4 3 5.1v14.6c3.8-.9 6.8-.5 9 1.2 2.2-1.7 5.2-2.1 9-1.2V5.1c-1.4-.4-2.8-.6-4.1-.5M12 6.2v14.7M12 6.2c1.1-.8 2.5-1.4 4-1.5"/>
    <path d="m6.1 10.1 3 .6M6.1 14.1l3 .6" opacity=".8"/>
    <path className="glyph-signal glyph-part" d="M16 4.7v6.7l1.6-1.3 1.6 1.3V4.8z"/>
  </>,
  knowledge: <>
    <path d="M12 8.3v3.9M5.7 15.5v-3.3h12.6v3.3"/>
    <rect x="9.3" y="3.1" width="5.4" height="5.2" rx="1.15"/>
    <rect x="3" y="15.5" width="5.4" height="5.4" rx="1.15"/>
    <rect className="glyph-signal glyph-part" x="15.6" y="15.5" width="5.4" height="5.4" rx="1.15"/>
  </>,
  exam: <>
    <path d="M7 3h9l3.5 3.5V20a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM16 3v4h3.5M9 10h7M9 13h4.3"/>
    <path className="glyph-trace" pathLength="1" d="m10 17 2 1.8 4-4.1"/>
  </>,
  lab: <>
    <path d="M5.1 11h5.3l5-6.1M10.4 11l5.7 6.1h3"/>
    <circle cx="4.6" cy="11" r="2"/>
    <circle cx="19.1" cy="17.1" r="2"/>
    <path className="glyph-trace" pathLength="1" d="M11.1 10.2 15.8 5"/>
    <path className="glyph-signal glyph-part" d="m17.2 2.7 3.1 3.1-3.1 3.1-3.1-3.1z"/>
    <circle className="glyph-signal" cx="10.4" cy="11" r="1.7"/>
  </>,
  live: <>
    <rect x="2.9" y="4.7" width="18.2" height="14.6" rx="2"/>
    <path d="M3 8.3h18M6.1 6.5h1.2M9 6.5h1.2" strokeWidth="1.3"/>
    <path className="glyph-wave glyph-trace" pathLength="1" d="M6 13.8h2.6l1.7-3.3 2.2 6.5 2.1-5 1.2 1.8H18"/>
  </>,
  evaluation: <>
    <path d="M4 3.6v16.6h16.8M7.3 15.2l4.2-5.1 3.2 2.5 4.5-6.9"/>
    <path className="glyph-trace" pathLength="1" d="m14.7 12.6 4.5-6.9"/>
    <circle className="glyph-signal glyph-part" cx="19.2" cy="5.7" r="1.9"/>
    <circle cx="7.3" cy="15.2" r="1" fill="currentColor" stroke="none"/>
  </>,
  rooms: <>
    <path d="M13.8 6.4h5.7a1.6 1.6 0 0 1 1.6 1.6v7.9h-2.8v3.6l-4.1-3.6H9.5v-2.2"/>
    <path d="M4.4 4.5H15A1.6 1.6 0 0 1 16.6 6v7.5H9.2L5 17v-3.5H2.8V6a1.6 1.6 0 0 1 1.6-1.5Z"/>
    <g className="glyph-dots" stroke="none"><circle cx="7.1" cy="9" r="1.05"/><circle cx="9.9" cy="9" r="1.05"/><circle cx="12.7" cy="9" r="1.05"/></g>
  </>,
  settings: <>
    <path d="M3 5.5h18M3 12h18M3 18.5h18"/>
    <rect className="glyph-signal" x="7" y="3.5" width="4" height="4" rx="1.1"/>
    <rect className="glyph-signal glyph-part" x="15" y="10" width="4" height="4" rx="1.1"/>
    <rect className="glyph-signal" x="5" y="16.5" width="4" height="4" rx="1.1"/>
  </>,
  assistant: <>
    <path d="M4.7 4.5h14.6A1.7 1.7 0 0 1 21 6.2v10.1H10l-5.1 4.2v-4.2H3V6.2a1.7 1.7 0 0 1 1.7-1.7Z"/>
    <path d="M7.5 10.5h3.1l2 2.6 3-5"/>
    <circle className="glyph-signal glyph-part" cx="16" cy="7.8" r="1.7"/>
  </>,
  target: <>
    <circle cx="12" cy="12" r="7.8"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>
    <circle className="glyph-signal" cx="12" cy="12" r="2.6"/>
  </>,
  progress: <>
    <path d="M3.8 20.3h16.8M6.2 17.4v-3.5M12 17.4V10.7M17.8 17.4V7.3" strokeWidth="2.1"/>
    <path className="glyph-trace" pathLength="1" d="m5.2 10.5 6.7-5.1 3.3 1.8 4.6-3.5M16.2 3.7h3.6v3.6"/>
  </>,
  history: <>
    <path d="M3.7 10.2a8.6 8.6 0 1 1 2.6 8.9M3.7 10.2V5.8m0 4.4h4.4"/>
    <path className="glyph-hand glyph-trace" d="M12 7.7v4.4l3.2 2"/>
    <circle className="glyph-signal" cx="12" cy="12" r="1"/>
  </>,
  bookmark: <>
    <path d="M6 3.3h12v17.2l-6-3.8-6 3.8z"/>
    <path className="glyph-trace" pathLength="1" d="M9 7.5h6m-6 3.6h4.2"/>
  </>,
  revision: <>
    <path d="M5.8 5.6h9.9v13h-9.9zM8.4 8.5h4.5M8.4 11.4h3.2"/>
    <path className="glyph-trace" pathLength="1" d="M16.5 4.2a6.5 6.5 0 0 1 3.2 5.5m-2.5-1 2.5 2.4L22 8.6M6.2 19.9a6.5 6.5 0 0 1-3.2-5.5m2.5 1L3 13 1 15.5"/>
  </>,
};

export function StudyGlyph({ name, size=24 }: { name: StudyGlyphName; size?: number }) {
  return (
    <svg className="study-glyph" data-study-glyph={name} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <g strokeWidth="1.7">{marks[name]}</g>
    </svg>
  );
}
