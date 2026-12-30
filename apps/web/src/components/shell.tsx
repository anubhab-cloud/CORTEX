"use client";
import { Suspense } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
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
  Command,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
} from "lucide-react";
import { sections, ids, Id } from "@/lib/sections";
import { Brand } from "./brand";
import { Dashboard, SettingsPage, Results } from "./desk";
import { Language, useLanguage } from "./language";
import { useStudent } from "./student";
import { Launcher } from "./assistant";
import { Status } from "./status";
import "./shell.css";
import "./desk-edition.css";
const routeLoading = () => (
  <p className="content" aria-live="polite">
    Loading workspace…
  </p>
);
const Evaluation = dynamic(
  () => import("./evaluation").then((m) => m.Evaluation),
  { loading: routeLoading },
);
const Lab = dynamic(() => import("./lab").then((m) => m.Lab), {
  loading: routeLoading,
});
const Graph = dynamic(() => import("./graph").then((m) => m.Graph), {
  loading: routeLoading,
});
const Learn = dynamic(() => import("./learn").then((m) => m.Learn), {
  loading: routeLoading,
});
const ExamWorkspace = dynamic(
  () => import("./exam").then((m) => m.ExamWorkspace),
  { loading: routeLoading },
);
const LiveStudio = dynamic(() => import("./live").then((m) => m.LiveStudio), {
  loading: routeLoading,
});
const Rooms = dynamic(() => import("./rooms").then((m) => m.Rooms), {
  loading: routeLoading,
});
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
  const { run, busy, profile: studentProfile } = useStudent();
  const path = usePathname(),
    { t } = useLanguage();
  const drawer = useRef<HTMLDialogElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const [query, set] = useState("");
  const [railCollapsed, setRailCollapsed] = useState(false);
  const reduceMotion = useReducedMotion();
  const currentSection = ids.find((id) => path === "/" + id || path.startsWith("/" + id + "/"));
  const sectionLabel = path === "/assistant" ? t.assistant : currentSection ? (currentSection in t ? t[currentSection as keyof typeof t] : sections[currentSection][0]) : t.workspace;
  const searchTerm = query.trim().toLowerCase();
  const matchingPages = ids.filter((id) =>
    (sections[id].join(" ") + " " + (t[id as keyof typeof t] ?? "")).toLowerCase().includes(searchTerm),
  );
  const assistantMatch = ("assistant chat course sources " + t.assistant).toLowerCase().includes(searchTerm);
  function nav(items: Id[]) {
    return items.map((id) => {
      const Icon = icons[id];
      const active = path === "/" + id || path.startsWith("/" + id + "/");
      return (
        <Link
          key={id}
          title={sections[id][0]}
          aria-label={id in t ? t[id as keyof typeof t] : sections[id][0]}
          href={"/" + id}
          aria-current={active ? "page" : undefined}
          onClick={() => drawer.current?.close()}
        >
          <Icon size={19} aria-hidden="true" />
          <span className="nav-link-label">{id in t ? t[id as keyof typeof t] : sections[id][0]}</span>
          {active && <span className="rail-marker" aria-hidden="true" />}
        </Link>
      );
    });
  }
  function show() {
    set("");
    if (!drawer.current?.open) {
      drawer.current?.showModal();
      searchInput.current?.focus();
    }
  }
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (!drawer.current?.open) {
          set("");
          drawer.current?.showModal();
          searchInput.current?.focus();
        }
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);
  return (
    <div className="shell" data-rail={railCollapsed ? "collapsed" : "expanded"}>
      <a className="workspace-skip" href="#study-main">Skip to study content</a>
      <header>
        <div className="shell-brand-group">
          <Brand />
          <button className="rail-toggle" aria-label={railCollapsed ? "Expand sidebar" : "Collapse sidebar"} aria-pressed={railCollapsed} onClick={() => setRailCollapsed((v) => !v)}>
            {railCollapsed ? <PanelLeftOpen size={18}/> : <PanelLeftClose size={18}/>}
          </button>
        </div>
        <div className="shell-context" aria-label="Current workspace section"><span>Study desk</span><span aria-hidden="true">/</span><strong>{sectionLabel}</strong></div>
        <button className="search" onClick={show} aria-haspopup="dialog" aria-controls="workspace-command" aria-label="Search workspace">
          <Search size={18} />
          <span>Search workspace</span>
          <kbd aria-hidden="true">Ctrl K</kbd>
        </button>
        <Language
          busy={busy}
          save={(locale) => void run("/settings/locale", "PUT", { locale })}
        />
        <ThemeToggle/>
        <Link
          href="/settings"
          aria-label="Account settings"
          className="profile"
        >
          <UserRound size={19} />
        </Link>
      </header>
      <div className="desk">
        <nav aria-label="Workspace navigation">
          <div className="rail-identity"><span className="rail-initial" aria-hidden="true">{studentProfile.name.trim().slice(0,1).toUpperCase() || "C"}</span><div><strong title={studentProfile.name}>{studentProfile.name}</strong><small>Semester {studentProfile.semester} · Study desk</small></div></div>
          <div className="rail-section"><span className="rail-label">Study</span>{nav(["workspace", "learn", "knowledge", "exam"])}</div>
          <div className="rail-section"><span className="rail-label">Tools</span>{nav(["live", "lab", "evaluation", "rooms"])}</div>
          <div className="rail-section"><span className="rail-label">Account</span>{nav(["settings"])}</div>
          <div className="rail-assistant"><Sparkles size={16} aria-hidden="true"/><span>Ask from course sources</span><Launcher /></div>
        </nav>
        <main id="study-main" tabIndex={-1}>
          <motion.div key={path} initial={reduceMotion ? false : { y: 6, opacity: .85 }} animate={{ y: 0, opacity: 1 }} transition={{duration: reduceMotion ? 0 : .22, ease: "easeOut"}}>
            {children}
          </motion.div>
        </main>
      </div>
      <Status />
      <nav className="bottom" aria-label="Mobile navigation">
        {nav(["workspace", "learn"])}
        <Launcher />
        {nav(["exam"])}
        <button onClick={show} aria-haspopup="dialog" aria-controls="workspace-command">
          <Menu size={19} />
          {t.more}
        </button>
      </nav>
      <dialog id="workspace-command" ref={drawer} onClose={() => set("")} aria-label="Find a workspace" onClick={(event) => { if (event.target === event.currentTarget) drawer.current?.close(); }}>
        <div className="command-panel">
        <div className="command-title"><Command size={17} aria-hidden="true"/> Workspace command center</div>
        <div className="command-input">
          <Search size={20} aria-hidden="true"/>
          <input
            ref={searchInput}
            placeholder="Pages, lessons and cards"
            maxLength={100}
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
        <nav aria-label="Search results">
          {(matchingPages.length > 0 || assistantMatch) && (
            <>
              <p className="command-group-label">Pages</p>
              {nav(matchingPages)}
              {assistantMatch && (
                <Link href="/assistant" onClick={() => drawer.current?.close()} aria-current={path === "/assistant" ? "page" : undefined}>
                  <Sparkles size={19} aria-hidden="true" /> {t.assistant}
                </Link>
              )}
            </>
          )}
          {searchTerm && (
            <Results key={query.trim()} query={query.trim()} hasPages={matchingPages.length > 0 || assistantMatch} close={() => drawer.current?.close()} />
          )}
        </nav>
        <div className="command-footer"><span>Find a page or a topic</span><kbd>Esc to close</kbd></div>
        </div>
      </dialog>
    </div>
  );
}
export function Section({ id }: { id: Id }) {
  if (id === "lab") return <Lab />;
  if (id === "evaluation") return <Evaluation />;
  if (id === "exam") return <ExamWorkspace />;
  if (id === "live") return <LiveStudio />;
  if (id === "rooms") return <Rooms />;
  if (id === "knowledge")
    return (
      <Suspense fallback={<p>Loading map…</p>}>
        <Graph />
      </Suspense>
    );
  if (id === "learn")
    return (
      <Suspense fallback={<p>Loading lessons…</p>}>
        <Learn />
      </Suspense>
    );
  if (id === "workspace") return <Dashboard />;
  if (id === "settings") return <SettingsPage />;
  return (
    <div className="content">
      <div className="eyebrow">Cortex / Workspace</div>
      <h1>{sections[id][0]}</h1>
      <article>
        <h3>Planned feature</h3>
        <p>{sections[id][1]}</p>
        <Link href="/learn">Browse lessons →</Link>
      </article>
    </div>
  );
}
