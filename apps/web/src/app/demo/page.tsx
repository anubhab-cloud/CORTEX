import Link from "next/link";
import { ThemeToggle } from "@/components/theme";
import { Brand } from "@/components/brand";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { StudyGlyph } from "@/components/public-study-glyphs";
import "./public-demos.css";

const demo = [
  [
    "assistant",
    "Assistant",
    "/assistant",
    "Cite course passages and try a Hinglish prompt.",
  ],
  [
    "lab",
    "Search laboratory",
    "/lab/search",
    "Run A* and inspect the path and frontier.",
  ],
  ["knowledge", "Knowledge graph", "/knowledge", "Follow real topic prerequisites."],
  [
    "knowledge",
    "Logical inference",
    "/lab/inference",
    "Inspect a proof using the local Horn engine.",
  ],
  [
    "planning",
    "Study plan and viva",
    "/exam",
    "Preview a schedule, confirm it, then start a text viva.",
  ],
  [
    "document",
    "Private PDFs and live tools",
    "/live",
    "Search a synthetic PDF, inspect frame capture and check provider availability.",
  ],
  [
    "rooms",
    "Collaborative room",
    "/rooms",
    "Invite another synthetic account, share a board and test direct audio.",
  ],
  [
    "evaluation",
    "Evaluation",
    "/evaluation",
    "Inspect measurements and pending provider cases.",
  ],
] as const;

export default function DemoPage() {
  return (
    <main className="public-demo max-w-5xl mx-auto px-5 pt-8 pb-24 md:pt-14">
      <div className="public-demo-header flex items-center justify-between">
        <Brand />
        <ThemeToggle />
      </div>
      <p className="public-demo-kicker mt-8">Instructor walkthrough / 8 tools</p>
      <h1 className="my-3">Faculty demonstration</h1>
      <p className="max-w-2xl">
        Walk through the course tools using a synthetic account and sample curriculum. Live voice, generated replies and image extraction require a configured provider.
      </p>
      <div className="demo-public-callout my-7 flex flex-wrap items-center gap-4 border border-[var(--line)] p-5">
        <StudyGlyph name="assessment" size={38}/>
        <div className="mr-auto">
          <h2 className="text-xl">Try before you sign in.</h2>
          <p className="text-sm">Try the public recall checks and revision feedback first.</p>
        </div>
        <Link className="btn" href="/demo/exam">Try public exam prep <ArrowRight size={16} aria-hidden="true"/></Link>
      </div>
      <h2 className="text-xl">Signed-in walkthrough</h2>
      <ol className="demo-ledger my-4">
        {demo.map(([glyph, title, href, detail], index) => (
          <li key={href}>
            <div className="demo-ledger-number">0{index+1}</div>
            <span className="demo-ledger-glyph"><StudyGlyph name={glyph} size={32}/></span>
            <div className="demo-ledger-title">
              <h3>{title}</h3>
              <p>{detail}</p>
              <p className="demo-account"><LockKeyhole size={12} aria-hidden="true"/> Account required</p>
            </div>
            <Link className="demo-ledger-action" href={href}>
              <span>Open {title.toLowerCase()}</span> <ArrowRight size={17} aria-hidden="true"/>
            </Link>
          </li>
        ))}
      </ol>
    </main>
  );
}
