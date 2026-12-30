import Link from "next/link";
import { ThemeToggle } from "@/components/theme";
import { Brand } from "@/components/brand";
import { ArrowRight, LockKeyhole } from "lucide-react";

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
    <main className="max-w-5xl mx-auto px-5 pt-8 pb-24 md:pt-14">
      <div className="flex items-center justify-between">
        <Brand />
        <ThemeToggle />
      </div>
      <h1 className="my-5">Faculty demonstration</h1>
      <p className="max-w-2xl">
        The walkthrough connects to real CORTEX tools. Use a synthetic account
        and sample curriculum to demonstrate them. Live voice, generated replies
        and image extraction depend on provider configuration.
      </p>
      <div className="my-6 flex flex-wrap items-center gap-3 rounded-lg border border-[var(--line)] bg-[var(--surface-soft)] p-4">
        <div className="mr-auto">
          <h2 className="text-xl">No account yet?</h2>
          <p className="text-sm">Try the public recall checks and revision feedback first.</p>
        </div>
        <Link className="btn" href="/demo/exam">Try public exam prep <ArrowRight size={16} aria-hidden="true"/></Link>
      </div>
      <h2 className="text-xl">Signed-in walkthrough</h2>
      <ol className="grid md:grid-cols-2 gap-4 my-4">
        {demo.map(([title, href, detail]) => (
          <li
            className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-5"
            key={href}
          >
            <h2 className="text-2xl">{title}</h2>
            <p className="my-2">{detail}</p>
            <Link className="inline-flex min-h-11 items-center gap-2 font-semibold text-[var(--accent-strong)] underline-offset-4 hover:underline" href={href}>
              Open {title.toLowerCase()} <ArrowRight size={15} aria-hidden="true"/>
            </Link>
            <p className="flex items-center gap-1 text-xs"><LockKeyhole size={12} aria-hidden="true"/> Account required</p>
          </li>
        ))}
      </ol>
    </main>
  );
}
