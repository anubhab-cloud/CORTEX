import {
  BookOpen, CalendarCheck, ChartNoAxesCombined, ClipboardCheck,
  FlaskConical, LayoutDashboard, MessagesSquare, Network, Sparkles,
  type LucideIcon,
} from "lucide-react";
import { Bookmark, History, RotateCcw, Settings2, Target, Mic } from "lucide-react";
import type { Id } from "@/lib/sections";
import "./study-glyph.css";
export type StudyGlyphName = Id | "assistant" | "target" | "progress" | "history" | "bookmark" | "revision";

const icons: Record<StudyGlyphName, LucideIcon> = {
  knowledge: Network,
  lab: FlaskConical,
  assistant: Sparkles,
  rooms: MessagesSquare,
  evaluation: ChartNoAxesCombined,
  workspace: LayoutDashboard,
  learn: BookOpen,
  live: Mic,
  exam: ClipboardCheck,
  settings: Settings2,
  target: Target,
  progress: CalendarCheck,
  history: History,
  bookmark: Bookmark,
  revision: RotateCcw,
};

export function StudyGlyph({ name, size = 24 }: { name: StudyGlyphName; size?: number }) {
  const Icon = icons[name];
  return (
    <Icon
      className="study-glyph"
      data-study-glyph={name}
      size={size}
      strokeWidth={1.8}
      aria-hidden="true"
      focusable="false"
    />
  );
}
