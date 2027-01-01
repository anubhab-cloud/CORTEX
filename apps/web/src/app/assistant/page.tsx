import Link from "next/link";
import { ThemeToggle } from "@/components/theme";
import { ArrowLeft, ArrowUpRight, BookOpen, FlaskConical, Network } from "lucide-react";
import { Brand } from "@/components/brand";
import { AssistantQuickPrompt, Conversation } from "@/components/assistant";
import { StudyArt, type StudyArtKind } from "@/components/study-art";
import "./assistant-page.css";

const starters: {title:string;caption:string;prompt:string;art:StudyArtKind}[] = [
  { title: "Trace a search", caption: "Step-by-step algorithm", prompt: "Trace BFS step by step in the lab", art: "trace" },
  { title: "Compare algorithms", caption: "Course-grounded comparison", prompt: "Compare BFS and DFS", art: "compare" },
  { title: "Recall a key term", caption: "Find the relevant course section", prompt: "Important vocabulary for PEAS", art: "recall" },
];

function VisualGuide() {
  return (
    <>
      <div className="visual-guide-title"><span>Visual prompts</span><span>01 — 03</span></div>
      <p>Choose a starting point. Review or edit the question before sending.</p>
      <div className="visual-starters">
        {starters.map(({title,caption,prompt,art})=>(
          <AssistantQuickPrompt key={title} text={prompt}>
            <span className="visual-starter-art"><StudyArt kind={art}/></span>
            <span><strong>{title}</strong><small>{caption}</small></span>
            <ArrowUpRight size={15} aria-hidden="true"/>
          </AssistantQuickPrompt>
        ))}
      </div>
      <div className="visual-guide-title visual-tool-title"><span>Open a study tool</span></div>
      <nav aria-label="Visual study tools">
        <Link href="/learn"><BookOpen size={17}/> Course lessons <ArrowUpRight size={14}/></Link>
        <Link href="/knowledge"><Network size={17}/> Knowledge map <ArrowUpRight size={14}/></Link>
        <Link href="/lab"><FlaskConical size={17}/> AI Laboratory <ArrowUpRight size={14}/></Link>
      </nav>
      <p className="visual-guide-note">Responses use course sources and configured tools. Availability of external AI is shown in the conversation.</p>
    </>
  );
}

export default function Page() {
  return (
    <main className="assistant-page">
      <header className="assistant-page-header">
        <Brand />
        <div className="assistant-location"><span>Workspace</span><span aria-hidden="true">/</span><strong>Study assistant</strong></div>
        <div className="assistant-header-actions">
          <Link className="btn secondary" href="/workspace">
            <ArrowLeft size={16} /> Workspace
          </Link>
          <ThemeToggle snow />
        </div>
      </header>
      <div className="assistant-page-body assistant-studio">
        <aside className="assistant-visual-guide" aria-label="Assistant visual guide">
          <VisualGuide />
        </aside>
        <div className="assistant-dialog">
          <details className="assistant-visual-mobile">
            <summary>Visual prompts and study tools <span aria-hidden="true">+</span></summary>
            <VisualGuide />
          </details>
          <Conversation />
        </div>
      </div>
    </main>
  );
}
