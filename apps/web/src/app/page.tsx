"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme";
import {
  ArrowRight,
  ArrowUpRight,
  Menu,
  X,
  BookOpen,
  Languages,
  Network,
  FlaskConical,
  ListChecks,
  LockKeyhole,
  Compass,
  Bookmark,
} from "lucide-react";
import { motion } from "motion/react";
import { Brand } from "@/components/brand";
import { Figure } from "@/components/figure";
import { Launcher } from "@/components/assistant";
import { LandingLab } from "@/components/landing-lab";
import "./landing.css";
const pillars = [
  [
    BookOpen,
    "Learning",
    "Read course lessons, practice concepts, and track your learning.",
    "learn",
  ],
  [
    Languages,
    "Languages",
    "Choose a familiar interface language; supported live features depend on configuration.",
    "live",
  ],
  [
    Network,
    "Knowledge",
    "Connect your notes, course topics, and relationships in a knowledge graph.",
    "knowledge",
  ],
  [
    FlaskConical,
    "AI Laboratory",
    "Run and compare search, logic, planning, and robotics algorithms.",
    "lab",
  ],
  [
    ListChecks,
    "Assessment",
    "Build revision plans, practice quizzes, and review assessment results.",
    "exam",
  ],
] as const;
const studyPlans = [
  { label: "Understand a concept", title: "Build your first mental model.", steps: ["Read a short definition in the sample desk.", "Try the worked graph below.", "Test your recall before moving on."], action: "Try a search example", href: "#lab" },
  { label: "Practise for an exam", title: "Find the gaps before exam day.", steps: ["Open the public exam-prep demo.", "Attempt the sample questions on your own.", "Review the feedback against each answer."], action: "Explore the exam demo", href: "/demo/exam" },
  { label: "Organise my study", title: "Keep a desk for your course.", steps: ["Sign in or create your own workspace.", "Choose your subjects and daily study target.", "Open your desk to see the next lesson."], action: "Set up my workspace", href: "/workspace" },
] as const;
const examples = {
  Search:
    "Which route from A to D uses fewer edges? Draw A → B → D and A → B → C → D.",
  Logic:
    "Every lab needs a notebook. Robotics is a lab. What should you bring?",
  Planning:
    "You have one hour. Put a 20-minute lesson before a 30-minute practice session.",
};
export default function Home() {
  const menuButton = useRef<HTMLButtonElement>(null);
  const [menu, setMenu] = useState(false),
    [planIndex, setPlanIndex] = useState(0),
    [example, setExample] = useState<keyof typeof examples>("Search");
  const plan = studyPlans[planIndex];
  return (
    <div className="landing edition-three" id="top">
      <header className="landing-header" onKeyDown={(event) => {
        if (event.key === "Escape" && menu) {
          setMenu(false);
          menuButton.current?.focus();
        }
      }}>
        <div className="wrap header-inner">
          <Brand />
          <nav
            id="landing-navigation"
            aria-label="Main navigation"
            className={menu ? "expanded" : ""}
            onClick={() => setMenu(false)}
          >
            <a href="#platform">Platform</a>
            <a href="#how">How It Works</a>
            <a href="#lab">AI Laboratory</a>
          </nav>
          <div className="header-actions">
            <ThemeToggle />
            <Link className="btn header-start" href="/workspace">
              Get Started <ArrowUpRight size={16} />
            </Link>
            <button
              ref={menuButton}
              className="menu"
              aria-label={menu ? "Close menu" : "Menu"}
              aria-controls="landing-navigation"
              aria-expanded={menu}
              onClick={() => setMenu(!menu)}
            >
              {menu ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
      </header>
      <main>
        <div className="wrap hero" id="preview">
          <div className="hero-topline">
            <span><i /> CORTEX Field Notes</span>
            <span>Engineering study desk <b aria-hidden="true">/</b> Issue 01</span>
          </div>
          <motion.div
            className="intro"
            initial={{ y: 12 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.55 }}
          >
            <div className="edition-eyeline"><Bookmark size={14} aria-hidden="true"/> An academic workspace</div>
            <h1>
              From the lecture<br className="hero-break" />{" "}
              to the <em>exam.</em>
            </h1>
            <p>
              Follow a course passage into a worked example, then test what you remember. Your lessons, questions and revision live at one desk.
            </p>
            <div className="actions">
              <Link className="btn primary-start" href="/demo/exam">
                <span>Try Exam Prep</span><span className="arrow-box"><ArrowRight size={17} /></span>
              </Link>
              <Link className="btn secondary exam-start" href="/workspace">
                Enter Workspace <ArrowUpRight size={17} />
              </Link>
            </div>
            <div className="hero-footnote">
              <span><LockKeyhole size={13} aria-hidden="true"/> No account needed for the sample.</span>
            </div>
          </motion.div>
          <div className="hero-product">
            <div className="product-label"><span><span className="specimen-cross" aria-hidden="true">✳</span> Desk specimen</span><span>Interactive <i aria-hidden="true"/></span></div>
            <Figure />
          </div>
        </div>
        <div className="landing-index wrap">
          <span className="index-title"><Compass size={19} aria-hidden="true"/> On this page</span>
          <a href="#platform"><small>01</small> Tool directory <ArrowRight size={14}/></a>
          <a href="#how"><small>02</small> Study planner <ArrowRight size={14}/></a>
          <a href="#lab"><small>03</small> Sample lab <ArrowRight size={14}/></a>
        </div>
        <section id="platform">
          <div className="wrap">
            <div className="section-label"><span>01 / Tool directory</span><span>Five connected tools</span></div>
            <div className="section-lead">
              <h2>The <em>tool directory.</em></h2>
              <p>Pick a tool for the task in front of you. Your notes and study history stay in your own workspace.</p>
            </div>
            <div className="pillars">
              {pillars.map(([Icon, title, desc, route], index) => (
                <Link key={title} href={"/" + route}>
                  <span className="pillar-number">0{index + 1}</span>
                  <span className="pillar-icon"><Icon size={22} strokeWidth={1.6}/></span>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                  <span className="pillar-arrow"><ArrowUpRight size={20}/></span>
                </Link>
              ))}
            </div>
          </div>
        </section>
        <section id="how">
          <div className="wrap plan-spread">
            <div className="plan-intro">
              <span className="eyebrow">02 / Study planner</span>
              <h2>What are you <em>working on?</em></h2>
              <p>Pick a goal to see a short route through CORTEX.</p>
              <div className="plan-select" role="group" aria-label="Choose a study goal">
                {studyPlans.map((option,i) => <button key={option.label} type="button" aria-pressed={planIndex === i} onClick={() => setPlanIndex(i)}><small>0{i+1}</small>{option.label}<ArrowRight size={16} aria-hidden="true"/></button>)}
              </div>
            </div>
            <article className="plan-sheet" aria-live="polite" aria-atomic="true">
              <div className="sheet-caption"><span>Study route</span><span>0{planIndex + 1} / 03</span></div>
              <h3>{plan.title}</h3>
              <ol>{plan.steps.map((step,i)=><li key={step}><span aria-hidden="true">0{i + 1}</span>{step}</li>)}</ol>
              <Link className="sheet-action" href={plan.href}>{plan.action}<ArrowRight size={17} aria-hidden="true"/></Link>
            </article>
          </div>
        </section>
        <section id="lab">
          <div className="wrap split">
            <div>
              <div className="eyebrow">03 / AI Laboratory</div>
              <h2>See the algorithm <em>at work.</em></h2>
              <p>
                Choose an example here, or open the lab to run and compare
                algorithms step by step.
              </p>
            </div>
            <article className="example">
              {(Object.keys(examples) as (keyof typeof examples)[]).map((k) => (
                <button
                  aria-pressed={k === example}
                  key={k}
                  onClick={() => setExample(k)}
                >
                  {k}
                </button>
              ))}
              {example === "Search" ? <LandingLab /> : (
                <motion.p key={example} initial={{ y: 6 }} animate={{ y: 0 }}>
                  {examples[example]}
                </motion.p>
              )}
            </article>
          </div>
        </section>
        <section>
          <div className="wrap split ready-section">
            <div>
              <div className="eyebrow">Privacy & responsible AI</div>
              <h2>Your own <em>study desk.</em></h2>
              <p>
                Search course sources locally. Sent messages are saved to your
                account. Review proposed study changes before confirming.
              </p>
            </div>
            <div>
              <small className="ready-label">Personal workspace · Account required</small>
              <Link className="btn" href="/workspace">
                Enter Workspace <ArrowRight size={18} />
              </Link>
            </div>
          </div>
        </section>
      </main>
      <footer className="landing-footer">
        <div className="wrap footer-grid">
          <div className="footer-brand">
            <Brand />
            <p>
              An academic workspace for learning from course material and practising concepts.
            </p>
            <span>Course material · Practice · Revision</span>
          </div>
          <div>
            <h3>Study</h3>
            <Link href="/learn">Lessons</Link>
            <Link href="/knowledge">Knowledge map</Link>
            <Link href="/exam">Exam preparation</Link>
          </div>
          <div>
            <h3>Explore</h3>
            <Link href="/lab">AI Laboratory</Link>
            <Link href="/live">Live studio</Link>
            <Link href="/demo/exam">Exam prep demo</Link>
          </div>
          <div>
            <h3>Workspace</h3>
            <Link href="/settings">Settings & privacy</Link>
            <Link href="/workspace">Open dashboard</Link>
            <Launcher />
          </div>
        </div>
        <div className="wrap footer-baseline">
          <span>© CORTEX · Academic project</span>
          <span>End of field notes / 01</span>
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({
                top: 0,
                behavior: window.matchMedia("(prefers-reduced-motion: reduce)")
                  .matches
                  ? "instant"
                  : "smooth",
              });
            }}
          >
            Back to top ↑
          </a>
        </div>
      </footer>
    </div>
  );
}
