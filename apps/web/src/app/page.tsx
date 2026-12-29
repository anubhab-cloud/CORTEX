"use client";
import { useState } from "react";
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
  ShieldCheck,
  Sparkles,
  Layers3,
  ChevronDown,
  Compass,
} from "lucide-react";
import { motion } from "motion/react";
import { Brand } from "@/components/brand";
import { Figure } from "@/components/figure";
import { Launcher } from "@/components/assistant";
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
const examples = {
  Search:
    "Which route from A to D uses fewer edges? Draw A → B → D and A → B → C → D.",
  Logic:
    "Every lab needs a notebook. Robotics is a lab. What should you bring?",
  Planning:
    "You have one hour. Put a 20-minute lesson before a 30-minute practice session.",
};
export default function Home() {
  const [menu, setMenu] = useState(false),
    [example, setExample] = useState<keyof typeof examples>("Search");
  return (
    <div className="landing" id="top">
      <header>
        <div className="wrap">
          <Brand />
          <nav
            className={menu ? "expanded" : ""}
            onClick={() => setMenu(false)}
          >
            <a href="#platform">Platform</a>
            <a href="#how">How It Works</a>
            <a href="#lab">AI Laboratory</a>
          </nav>
          <Link className="btn" href="/workspace">
            Get Started <ArrowUpRight size={17} />
          </Link>
          <ThemeToggle />
          <button
            className="menu"
            aria-label="Menu"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </header>
      <main>
        <div className="wrap hero">
          <motion.div
            className="intro"
            initial={{ y: 12 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.55 }}
          >
            <div className="eyebrow">CORTEX / THE LEARNING DESK</div>
            <h1>
              Make sense of
              <br />
              what you <em>learn.</em>
            </h1>
            <p>
              A connected study desk for engineering students. Ask questions,
              trace your sources, run experiments, and prepare for your next
              exam.
            </p>
            <div className="actions">
              <Link className="btn" href="/workspace">
                Enter Workspace <ArrowRight size={18} />
              </Link>
              <Link className="btn secondary" href="/demo/exam">
                Try Exam Prep <ArrowRight size={16} />
              </Link>
            </div>
            <div className="hero-footnote">
              <span>
                <Layers3 size={14} /> One connected desk
              </span>
              <span>
                <ShieldCheck size={14} /> Private workspace
              </span>
              <span>
                <Sparkles size={14} /> Evidence-first assistant
              </span>
            </div>
          </motion.div>
          <Figure />
        </div>
        <div className="landing-index wrap">
          <span>
            <Compass size={16} /> Designed for real study sessions.
          </span>
          <a href="#platform">
            Explore the workspace <ChevronDown size={16} />
          </a>
          <span>01 — 05 / Tools</span>
        </div>
        <section id="platform">
          <div className="wrap">
            <div className="eyebrow">The platform</div>
            <h2>
              A whole study workflow.
              <br />
              <em>One desk.</em>
            </h2>
            <p>
              A lecture ends. Your notes are in one app, practice questions in
              another. CORTEX brings five parts of studying together so you can
              pick up where you left off.
            </p>
            <div className="pillars">
              {pillars.map(([Icon, title, desc, route]) => (
                <Link key={title} href={"/" + route}>
                  <Icon />
                  <h3>
                    {title} <ArrowUpRight size={16} />
                  </h3>
                  <p>{desc}</p>
                </Link>
              ))}
            </div>
          </div>
        </section>
        <section id="how">
          <div className="wrap split">
            <div>
              <div className="eyebrow">How it works · Example journey</div>
              <h2>From a lesson to a question.</h2>
              <p>
                Start with graph search. Sketch a route, draft a question for
                the assistant and check off the routes you compared.
              </p>
              <Link className="btn secondary" href="/learn">
                Try a sample lesson <ArrowRight size={16} />
              </Link>
            </div>
            <article className="sample">
              <small>LIVE STUDIO · STATIC CAPTION PREVIEW</small>
              <h3>What is a path?</h3>
              <h3 lang="hi">पथ क्या है?</h3>
              <h3 lang="bn">পথ কী?</h3>
              <p>
                Illustrative translations. Live voice and captions require a
                configured provider.
              </p>
            </article>
          </div>
        </section>
        <section id="lab">
          <div className="wrap split">
            <div>
              <div className="eyebrow">AI Laboratory</div>
              <h2>Think through a problem.</h2>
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
              <motion.p key={example} initial={{ y: 6 }} animate={{ y: 0 }}>
                {examples[example]}
              </motion.p>
            </article>
          </div>
        </section>
        <section>
          <div className="wrap split ready-section">
            <div>
              <div className="eyebrow">Privacy & responsible AI</div>
              <h2>Your study space.</h2>
              <p>
                Search course sources locally. Sent messages are saved to your
                account. Review proposed study changes before confirming.
              </p>
            </div>
            <div>
              <h2>Ready to study?</h2>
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
              A thoughtful workspace for learning, practising, and
              understanding.
            </p>
            <span>Beyond Conversation. Beyond Language.</span>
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
          <span>Made for curious minds.</span>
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
