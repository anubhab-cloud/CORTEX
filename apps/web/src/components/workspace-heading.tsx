import type { LucideIcon } from "lucide-react";
import { StudyGlyph, type StudyGlyphName } from "./study-glyph";

const sectionGlyphs: Record<string, StudyGlyphName> = {
  "Study": "learn",
  "Study / Lesson": "learn",
  "Study / Synthetic curriculum": "learn",
  "Study / Synthetic prerequisites": "knowledge",
  "Study / Exams": "exam",
  "Tools / Interactive study": "lab",
  "Tools / Media": "live",
  "Tools / Evaluation": "evaluation",
  "Tools / Collaboration": "rooms",
};

export function WorkspaceHeading({
  icon: Icon,
  section,
  title,
  description,
}: {
  icon: LucideIcon;
  section: string;
  title: string;
  description?: string;
}) {
  const glyph = sectionGlyphs[section];
  return (
    <div className="workspace-heading">
      <span className="workspace-heading-icon" aria-hidden="true">
        {glyph ? <StudyGlyph name={glyph} size={34} /> : <Icon size={27} strokeWidth={1.6} />}
      </span>
      <div>
        <div className="eyebrow">CORTEX / {section}</div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
    </div>
  );
}
