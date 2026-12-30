import "./study-art.css";

// Study diagrams, not decorative status indicators. The mark reuses the
// existing Cortex Fold brand and the miniature schematics depict prompt types.
export function CortexMark({ size = 30 }: { size?: number }) {
  return (
    <svg className="study-art-mark" viewBox="0 0 48 48" width={size} height={size} aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M5 15 23 4l18 10v8L24 12 13 18v12l11 6 17-10v8L23 45 5 34Z"/>
      <path fill="#729b69" d="m17 20 7-4 13 8-13 8-7-4 8-4Z"/>
      <path fill="#a9cc76" d="m23 4 18 10v8L24 12l-1-8Z"/>
    </svg>
  );
}

export type StudyArtKind = "trace" | "compare" | "recall" | "plan" | "progress" | "voice" | "document";

export function StudyArt({ kind }: { kind: StudyArtKind }) {
  return (
    <svg className="study-art" viewBox="0 0 48 40" fill="none" aria-hidden="true" focusable="false" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round">
      {kind === "trace" && <>
        <path className="art-signal" d="M7 20h8l10-11h13M15 20l10 11h13"/>
        <path d="M25 9v22" strokeDasharray="2 3"/>
        <circle cx="7" cy="20" r="3.5" className="art-node"/><circle cx="25" cy="9" r="3.5" className="art-node"/><circle cx="25" cy="31" r="3.5" className="art-node"/><circle cx="38" cy="9" r="3.5" className="art-filled"/><circle cx="38" cy="31" r="3.5" className="art-node"/>
      </>}
      {kind === "compare" && <>
        <path d="M7 10h12v20H7zM29 10h12v20H29zM11 16h4m-4 5h4m18-5h4m-4 5h4"/>
        <path className="art-signal" d="M20 16h7l-3-3m3 3-3 3m4 5h-7l3-3m-3 3 3 3"/>
      </>}
      {kind === "recall" && <>
        <path d="M11 6h18l8 8v20H11zM29 6v8h8M17 19h14m-14 5h14m-14 5h8"/>
        <path className="art-filled" d="M17 6h7v11l-3.5-2.7L17 17z"/>
      </>}
      {kind === "plan" && <>
        <path d="M9 9h30v24H9zM9 15h30M16 6v7M32 6v7"/><path className="art-signal" d="m15 24 4 4 8-8m5 4h2"/>
      </>}
      {kind === "progress" && <>
        <path d="M8 7v26h33M14 27h5V33h-5zM24 20h5v13h-5zM34 10h5v23h-5z"/>
        <path className="art-signal" d="m14 20 10-7 10-6m0 0h-5m5 0v5"/>
      </>}
      {kind === "voice" && <>
        <rect x="19" y="5" width="10" height="22" rx="5" className="art-node"/>
        <path d="M14 18v4a10 10 0 0 0 20 0v-4M24 32v4m-6 0h12M9 14v12M39 14v12"/>
        <path className="art-signal" d="M24 10v10M5 18v4M43 18v4"/>
      </>}
      {kind === "document" && <>
        <path d="M13 9V5h21v25h-4M8 10h21v25H8zM13 16h10m-10 5h10m-10 5h6"/>
        <path className="art-signal" d="M33 18h7v10m-4-4 4 4 4-4"/>
      </>}
    </svg>
  );
}
