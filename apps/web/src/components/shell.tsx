"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRef, useState } from "react";
import { motion } from "motion/react";
import {
  BookOpen,
  LayoutGrid,
  AudioLines,
  Library,
  ClipboardList,
  FlaskConical,
  ChartNoAxesColumn,
  Users,
  Settings,
  Search,
  Menu,
  X,
  UserRound,
  ArrowRight,
  Orbit,
} from "lucide-react";
import { sections, ids, Id } from "@/lib/sections";
import { Brand } from "./brand";
import { Language, useLanguage } from "./language";
import { Launcher } from "./assistant";
import { Status } from "./status";
import "./shell.css";
const icons = {
  workspace: LayoutGrid,
  learn: BookOpen,
  live: AudioLines,
  knowledge: Library,
  exam: ClipboardList,
  lab: FlaskConical,
  evaluation: ChartNoAxesColumn,
  rooms: Users,
  settings: Settings,
};
export function Shell({ children }: { children: React.ReactNode }) {
  const path = usePathname(),
    { t } = useLanguage();
  const drawer = useRef<HTMLDialogElement>(null);
  const [query, set] = useState("");
  function nav(items: Id[]) {
    return items.map((id) => {
      const Icon = icons[id];
      return (
        <Link
          key={id}
          href={"/" + id}
          aria-current={path === "/" + id ? "page" : undefined}
          onClick={() => drawer.current?.close()}
        >
          <Icon size={19} />
          {id in t ? t[id as keyof typeof t] : sections[id][0]}
        </Link>
      );
    });
  }
  function show() {
    set("");
    drawer.current?.showModal();
  }
  return (
    <div className="shell">
      <header>
        <Brand />
        <button className="search" onClick={show} aria-label="Search workspace">
          <Search size={18} />
          <span>Search workspace</span>
        </button>
        <Language />
        <Link href="/settings" aria-label="Guest profile" className="profile">
          <UserRound size={19} />
        </Link>
      </header>
      <div className="desk">
        <nav aria-label="Workspace navigation">
          {nav(ids)}
          <Launcher />
        </nav>
        <main>
          <motion.div key={path} initial={{ y: 6 }} animate={{ y: 0 }}>
            {children}
          </motion.div>
        </main>
      </div>
      <Status />
      <nav className="bottom" aria-label="Mobile navigation">
        {nav(["workspace", "learn"])}
        <Launcher />
        {nav(["exam"])}
        <button onClick={show}>
          <Menu size={19} />
          {t.more}
        </button>
      </nav>
      <dialog ref={drawer} aria-label="Find a workspace">
        <div className="flex gap-2 items-center">
          <input
            placeholder="Find a page"
            aria-label="Find a page"
            value={query}
            onChange={(e) => set(e.target.value)}
          />
          <button
            className="p-2"
            aria-label="Close navigation"
            onClick={() => drawer.current?.close()}
          >
            <X />
          </button>
        </div>
        <nav>
          {nav(
            ids.filter((id) =>
              (sections[id].join(" ") + " " + (t[id as keyof typeof t] ?? ""))
                .toLowerCase()
                .includes(query.toLowerCase()),
            ),
          )}
          <p className="only:block hidden">No matching pages.</p>
        </nav>
      </dialog>
    </div>
  );
}
const topics = [
  [
    "Graph search",
    "A graph represents states as nodes and possible moves as edges. A path joins a sequence of adjacent nodes.",
    "Draw two different paths from the library to the classroom.",
  ],
  [
    "Logical inference",
    "A rule connects a premise to a conclusion. If the premise holds, the rule lets you infer its conclusion.",
    "Write a rule that describes a course prerequisite.",
  ],
  [
    "Planning",
    "A plan is a sequence of actions. Each action may require conditions that earlier steps establish.",
    "List the steps needed to borrow a library book.",
  ],
];
function Lesson() {
  const [index, set] = useState(0);
  return (
    <article>
      <div className="flex flex-wrap gap-2">
        {topics.map(([title], i) => (
          <button
            className={"btn " + (index === i ? "" : "secondary")}
            aria-pressed={index === i}
            key={title}
            onClick={() => set(i)}
          >
            {title}
          </button>
        ))}
      </div>
      <h2>{topics[index][0]}</h2>
      <p>{topics[index][1]}</p>
      <h3>Try it on paper</h3>
      <p>{topics[index][2]}</p>
    </article>
  );
}
function Dashboard() {
  return (
    <>
      <div className="study">
        <div>
          <small>CONTINUE LEARNING · MODULE 01</small>
          <h2>Graph search</h2>
          <Link className="btn" href="/learn">
            Resume lesson <ArrowRight size={17} />
          </Link>
        </div>
        <Orbit size={148} strokeWidth={0.55} />
      </div>
      <div className="columns">
        <article>
          <h3>Today’s objectives</h3>
          {[
            "Read the graph search introduction",
            "Sketch a route between two nodes",
            "Compare your routes",
          ].map((item) => (
            <label key={item}>
              <input type="checkbox" />
              {item}
            </label>
          ))}
          <p>Checklist resets when you leave.</p>
        </article>
        <article>
          <h3>Upcoming examination</h3>
          <p>No exam scheduled.</p>
          <Link href="/exam">Exam workspace →</Link>
        </article>
        <article>
          <h3>Subjects</h3>
          <Link href="/learn">Artificial intelligence →</Link>
        </article>
        <article>
          <h3>Revision queue</h3>
          <Link href="/learn">Nodes, edges and paths →</Link>
        </article>
        <article>
          <h3>Recent learning activity</h3>
          <p>Opened Graph search · Sample activity</p>
        </article>
        <article>
          <h3>Draft a study question</h3>
          <Launcher />
        </article>
      </div>
    </>
  );
}
export function Section({ id }: { id: Id }) {
  const { t } = useLanguage();
  return (
    <div className="content">
      <div className="eyebrow">
        {["workspace", "learn"].includes(id)
          ? "Artificial intelligence · Sample course"
          : "Cortex / Workspace"}
      </div>
      <h1>
        {id === "workspace"
          ? t.welcome
          : id in t
            ? t[id as keyof typeof t]
            : sections[id][0]}
      </h1>
      {id === "workspace" ? (
        <Dashboard />
      ) : (
        <>
          <p>{sections[id][1]}</p>
          {id === "learn" ? (
            <Lesson />
          ) : id === "settings" ? (
            <article>
              <h3>Interface language</h3>
              <Language />
              <h3>Privacy</h3>
              <p>
                Guest mode. Only the interface preference is stored in this
                browser. Accounts and private workspaces are unavailable.
              </p>
            </article>
          ) : (
            <article className={id === "live" ? "studio" : ""}>
              <h3>Planned feature</h3>
              <Link href="/learn">Read a sample lesson →</Link>
            </article>
          )}
        </>
      )}
    </div>
  );
}
