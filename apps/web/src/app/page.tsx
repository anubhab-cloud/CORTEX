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
  ChevronDown,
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
    [example, setExample] = useState<keyof typeof examples>("Search");
  return (
    <div className="landing" id="top">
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
        <div className="wrap hero">
          <div className="hero-topline">
            <span><i /> Academic workspace</span>
            <span>For engineering students <span aria-hidden="true">/</span> 01</span>
          </div>
          <motion.div
            className="intro"
            initial={{ y: 12 }}
            animate={{ y: 0 }}
            transition={{ duration: 0.55 }}
          >
            <h1>
              From the lecture<br className="hero-break" />{" "}
              to the <em>exam.</em>
            </h1>
            <p>
              Keep your course material, questions and practice in one place.
              Understand a concept, work through it, then see what needs revision.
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
              <span>Course-grounded answers.</span>
              <span>Progress that belongs to you.</span>
            </div>
          </motion.div>
          <div className="hero-product">
            <div className="product-label"><span>Inside CORTEX</span><span>Interactive preview <ArrowUpRight size={13}/></span></div>
            <Figure />
          </div>
        </div>
        <div className="landing-index wrap">
          <span><i /> Use the sample desk above to explore.</span>
          <a href="#platform">Explore the workspace <ChevronDown size={16}/></a>
          <span>Five study tools</span>
        </div>
        <section id="platform">
          <div className="wrap">
            <div className="section-label"><span>01 / The workspace</span><span>Built around your coursework</span></div>
            <div className="section-lead">
              <h2>Everything between<br /> <em>class and revision.</em></h2>
              <p>Open the tool you need. Your notes, study history and revision queue stay connected to your account.</p>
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
          <div className="wrap split">
            <div>
              <div className="eyebrow">02 / An example journey</div>
              <h2>Read. Ask. <em>Try.</em></h2>
              <p>
                Start with graph search. Sketch a route, draft a question for
                the assistant and check off the routes you compared.
              </p>
              <a className="btn secondary" href="#lab">
                Try a search example <ArrowRight size={16} />
              </a>
            </div>
            <article className="sample">
              <small>LANGUAGE NOTEBOOK · ILLUSTRATIVE CAPTIONS</small>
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
              <h2>Your notes. Your pace.</h2>
              <p>
                Search course sources locally. Sent messages are saved to your
                account. Review proposed study changes before confirming.
              </p>
            </div>
            <div>
              <h2>Back to the desk.</h2>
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
