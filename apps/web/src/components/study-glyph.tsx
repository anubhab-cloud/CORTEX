import type { ReactNode } from "react";
import type { Id } from "@/lib/sections";

export type StudyGlyphName = Id | "assistant" | "target" | "progress" | "history" | "bookmark" | "revision";

/** Cortex technical-drawing glyphs. Each is a compact drawing of the real tool,
 *  with one responsive trace/cursor rather than an ornamental sparkle. */
const marks: Record<StudyGlyphName, ReactNode> = {
  workspace: <>
    <path d="M5 5.5h22v21H5zM5 11h22M13 11v15.5"/>
    <path d="M8 8.25h2M12 8.25h2M16 8.25h2" strokeWidth="1.2"/>
    <path d="M8.5 15h1.5m-1.5 3.5h1.5m-1.5 3.5h1.5" opacity=".75"/>
    <g className="glyph-cursor"><path d="M17 15.5h6v6h-6z" className="glyph-fill"/><path d="M19 18.5h2"/></g>
  </>,
  learn: <>
    <path d="M4.5 7.5c4.5-1 8.8-.1 11.5 3 2.7-3.1 7-4 11.5-3v17c-4.6-1-8.8.1-11.5 2.7-2.7-2.6-6.9-3.7-11.5-2.7zM16 10.5v16.7M8 12.5l4.5 1M8 17l4.5 1M19.5 13.5 24 12.5M19.5 18 24 17"/>
    <g className="glyph-cursor"><path className="glyph-fill" d="M20 6.5v6.3l2.5-1.6 2.5 1.6V6.5z"/></g>
  </>,
  knowledge: <>
    <path d="M16 9.5v5m0 0H7.25v6.75m8.75-6.75h8.75v6.75"/>
    <rect x="12.5" y="3.7" width="7" height="6.5" rx="1.25" className="glyph-fill"/>
    <rect x="3.75" y="20.5" width="7" height="6.5" rx="1.25"/>
    <g className="glyph-cursor"><rect x="21.25" y="20.5" width="7" height="6.5" rx="1.25" className="glyph-fill"/><path d="m23.1 24 1.2 1.25 2.2-2.4"/></g>
  </>,
  exam: <>
    <path d="M8 5h11l5.5 5.5V27H8zM19 5v6h5.5M5 9v20h15M11.5 15h9M11.5 19h5.5"/>
    <g className="glyph-cursor"><path d="m12 23 2.3 2.1 5-5.2" strokeWidth="2.1" className="glyph-accent"/></g>
  </>,
  lab: <>
    <path d="M8 7h13.5l3.5 3.5v15H8zM21.5 7v4H25"/>
    <path d="M11.5 15.5h5l4.5 5.5M16.5 15.5l4.5-3"/>
    <rect x="9" y="13" width="5" height="5" rx="1"/>
    <circle cx="21" cy="21" r="2.2"/>
    <g className="glyph-cursor"><circle cx="21" cy="12.5" r="2.2" className="glyph-fill"/></g>
    <path d="M4 25.5h2M6 27.5h2"/>
  </>,
  live: <>
    <path d="M4.5 7h23v18h-23zM4.5 11h23M8 9h1M11 9h1"/>
    <g className="glyph-cursor"><path d="M8.8 18h2.5l2-4.7 3 9.4 3-7.5 2 3h2.7" strokeWidth="1.9" className="glyph-accent"/></g>
  </>,
  evaluation: <>
    <path d="M6 27h21M6 27V6M10 22l5-7 5 3.5 5-9"/>
    <circle cx="10" cy="22" r="1.4"/><circle cx="15" cy="15" r="1.4"/>
    <g className="glyph-cursor"><circle cx="25" cy="9.5" r="2.4" className="glyph-fill"/></g>
    <path d="M11 26v-1.5M16 26v-1.5M21 26v-1.5" opacity=".75"/>
  </>,
  rooms: <>
    <path d="M4.5 7h16v13H11l-4 4v-4H4.5zM20.5 11.5h7v12h-2.5v3l-4-3h-8v-3.5"/>
    <g className="glyph-cursor"><circle cx="9.2" cy="13.5" r="1" className="glyph-fill"/><circle cx="12.5" cy="13.5" r="1" className="glyph-fill"/><circle cx="15.8" cy="13.5" r="1" className="glyph-fill"/></g>
  </>,
  settings: <>
    <path d="M5 8h22M5 16h22M5 24h22"/>
    <rect x="10" y="5" width="5" height="6" rx="1.25" className="glyph-fill"/>
    <g className="glyph-cursor"><rect x="19" y="13" width="5" height="6" rx="1.25" className="glyph-fill"/></g>
    <rect x="8" y="21" width="5" height="6" rx="1.25" className="glyph-fill"/>
  </>,
  assistant: <>
    <path d="M5 7h22v15H12l-5.5 4.5V22H5z"/>
    <path d="M10 13.5h4.5l2 3.5 3-5h2.5"/>
    <g className="glyph-cursor"><circle cx="22" cy="12" r="2" className="glyph-fill"/></g>
  </>,
  target: <>
    <circle cx="16" cy="16" r="10.5"/><circle cx="16" cy="16" r="5.5"/><path d="M16 2.5V8m0 16v5.5M2.5 16H8m16 0h5.5"/>
    <circle cx="16" cy="16" r="2.2" className="glyph-fill"/>
  </>,
  progress: <>
    <path d="M6 26h21M7 23v-4m5 4v-8m5 8V11m5 12V7" strokeWidth="2.2"/>
    <g className="glyph-cursor"><path d="m8 12 7-5 4 1.5L26 3.9M21.5 3.9H26v4.4" className="glyph-accent"/></g>
  </>,
  history: <>
    <path d="M5.5 14A11 11 0 1 1 8.5 24M5.5 14v-6m0 6h6M16 9v7l4.5 3" />
    <circle cx="16" cy="16" r="1.5" className="glyph-fill"/>
  </>,
  bookmark: <>
    <path d="M7 6h18v21l-9-5.3L7 27zM11 10h10"/>
    <g className="glyph-cursor"><path d="M12 14h8v4h-8z" className="glyph-fill"/></g>
  </>,
  revision: <>
    <path d="M10 6h14v21H7V9l3-3zM10 6v5H7m4 5h6m-6 5h4"/>
    <g className="glyph-cursor"><path d="m20 14.5 3 3-3 3m3-3h-5" className="glyph-accent"/></g>
  </>,
};

export function StudyGlyph({ name, size=24 }: { name: StudyGlyphName; size?: number }) {
  return (
    <svg className="study-glyph" data-study-glyph={name} width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {marks[name]}
    </svg>
  );
}
