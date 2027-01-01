import {
  BookOpen, CalendarCheck, ChartNoAxesCombined, ClipboardCheck, FileText,
  FlaskConical, Languages, LayoutDashboard, MessagesSquare, Network, Sparkles,
  type LucideIcon,
} from "lucide-react";

export type StudyGlyphName = "lesson" | "language" | "knowledge" | "lab" | "assessment" | "assistant" | "document" | "rooms" | "evaluation" | "planning" | "desk";

const icons: Record<StudyGlyphName, LucideIcon> = {
  knowledge: Network,
  lab: FlaskConical,
  assistant: Sparkles,
  rooms: MessagesSquare,
  evaluation: ChartNoAxesCombined,
  desk: LayoutDashboard,
  lesson: BookOpen,
  language: Languages,
  assessment: ClipboardCheck,
  document: FileText,
  planning: CalendarCheck,
};

export function StudyGlyph({ name, size = 28 }: { name: StudyGlyphName; size?: number }) {
  const Icon = icons[name];
  return (
    <Icon
      className="field-glyph"
      data-study-glyph={name}
      size={size}
      strokeWidth={1.8}
      aria-hidden="true"
      focusable="false"
    />
  );
}
