import Link from "next/link";
import { ThemeToggle } from "@/components/theme";

const demo = [
  [
    "Assistant",
    "/assistant",
    "Cite course passages and try a Hinglish prompt.",
  ],
  [
    "Search laboratory",
    "/lab/search",
    "Run A* and inspect the path and frontier.",
  ],
  ["Knowledge graph", "/knowledge", "Follow real topic prerequisites."],
  [
    "Logical inference",
    "/lab/inference",
    "Inspect a proof using the local Horn engine.",
  ],
  [
    "Study plan and viva",
    "/exam",
    "Preview a schedule, confirm it, then start a text viva.",
  ],
  [
    "Private PDFs and live tools",
    "/live",
    "Search a synthetic PDF, inspect frame capture and check provider availability.",
  ],
  [
    "Collaborative room",
    "/rooms",
    "Invite another synthetic account, share a board and test direct audio.",
  ],
  [
    "Evaluation",
    "/evaluation",
    "Inspect measurements and pending provider cases.",
  ],
] as const;

export default function DemoPage() {
  return (
    <main className="max-w-5xl mx-auto px-5 py-12 md:py-20">
      <div className="flex items-center justify-between">
        <Link className="link" href="/">
          ← CORTEX
        </Link>
        <ThemeToggle />
      </div>
      <h1 className="my-5">Faculty demonstration</h1>
      <p className="max-w-2xl">
        Use a synthetic account and the sample curriculum. Sign in to run the
        demonstrations. A separate Gemini project is required for live voice,
        generated replies and image extraction.
      </p>
      <ol className="grid md:grid-cols-2 gap-4 my-8">
        {demo.map(([title, href, detail]) => (
          <li
            className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5"
            key={href}
          >
            <h2 className="text-2xl">{title}</h2>
            <p className="my-2">{detail}</p>
            <Link className="link" href={href}>
              Open {title.toLowerCase()} →
            </Link>
          </li>
        ))}
      </ol>
    </main>
  );
}
