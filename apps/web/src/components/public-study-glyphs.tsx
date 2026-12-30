import type { ReactNode } from "react";

export type StudyGlyphName = "lesson" | "language" | "knowledge" | "lab" | "assessment" | "assistant" | "document" | "rooms" | "evaluation" | "planning" | "desk";

/** Original, task-specific CORTEX glyphs. The moving piece is meaningful to the
 * action: a page, route marker, selected answer or other study artifact. */
const drawings: Record<StudyGlyphName, ReactNode> = {
  lesson: <>
    <path d="M16 9 5 5v19l11 4 11-4V5L16 9v19M9 12l3 1M9 17l3 1M20 13l3-1M20 18l3-1"/>
    <path className="field-glyph-accent" d="M20 7.5 24 6v9l-2-1-2 2Z" fill="currentColor" stroke="none"/>
  </>,
  language: <>
    <path d="M17 6H5v15h4l4 5v-5h8v-7M16 15h11V4H15v8M8 11h5M10.5 9v2m-3.5 6 5-6m-3 3 4 3"/>
    <path className="field-glyph-accent" d="m18 12 3-6 3 6m-5-2h4" strokeWidth="2.1"/>
  </>,
  knowledge: <>
    <path d="m7 8 9 8 9-8M16 16v10M7 8v14l9 4 9-4V8"/>
    <circle cx="7" cy="8" r="3" fill="var(--surface)"/><circle cx="25" cy="8" r="3" fill="var(--surface)"/>
    <circle cx="16" cy="26" r="3" fill="var(--surface)"/>
    <path className="field-glyph-accent" d="m16 11.8 4.2 4.2-4.2 4.2-4.2-4.2Z" fill="currentColor" stroke="none"/>
  </>,
  lab: <>
    <path d="M6 23 14 15l11 9M14 15l11-8M6 23h19" strokeDasharray="1 3"/>
    <path d="M6 23 14 15l11-8"/>
    <circle cx="6" cy="23" r="3" fill="var(--surface)"/><circle cx="14" cy="15" r="3" fill="var(--surface)"/><circle cx="25" cy="24" r="3" fill="var(--surface)"/>
    <path className="field-glyph-accent" d="m25 3 4 4-4 4-4-4Z" fill="currentColor" stroke="none"/>
  </>,
  assessment: <>
    <path d="M5 6h22v21H5zM5 11h22M10 17h3m-3 5h3m5-5h5m-5 5h5"/>
    <path className="field-glyph-accent" d="m8 17 2 2 4-5" strokeWidth="2.6"/>
  </>,
  assistant: <>
    <path d="M5 6h22v16H15l-6 5v-5H5Z"/>
    <path d="M10 11h12M10 16h7"/>
    <path className="field-glyph-accent" d="m22 14 3 3-3 3-3-3Z" fill="currentColor" stroke="none"/>
  </>,
  document: <>
    <path d="M7 4h12l7 7v17H7zM19 4v7h7M12 15h9M12 20h9"/>
    <path className="field-glyph-accent" d="M11 4h5v8l-2.5-2-2.5 2Z" fill="currentColor" stroke="none"/>
  </>,
  rooms: <>
    <path d="M5 6h15v14H11l-6 5ZM20 11h7v13h-4v4l-5-4h-5v-4M9 11h7"/>
    <path className="field-glyph-accent" d="M9 15h7" strokeWidth="2.8"/>
  </>,
  evaluation: <>
    <path d="M5 5v22h23M10 23v-6h4v6m3 0V12h4v11"/>
    <path className="field-glyph-accent" d="M24 23V6h4v17Z" fill="currentColor" stroke="none"/>
  </>,
  planning: <>
    <path d="M6 5h20v22H6zM6 11h20M11 3v4M21 3v4M11 16h4m2 0h4m-10 5h4"/>
    <path className="field-glyph-accent" d="m17 21 2 2 4-5" strokeWidth="2.4"/>
  </>,
  desk: <>
    <path d="M4 7h24v17H4zM4 12h24M12 12v12M9 28h14M16 24v4"/>
    <path className="field-glyph-accent" d="M16 16h8v4h-8Z" fill="currentColor" stroke="none"/>
  </>,
};

export function StudyGlyph({ name, size = 28 }: { name: StudyGlyphName; size?: number }) {
  return (
    <svg className="field-glyph" width={size} height={size} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {drawings[name]}
    </svg>
  );
}
