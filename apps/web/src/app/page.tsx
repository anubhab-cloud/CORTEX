"use client";
import { useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  ArrowDown,
  Menu,
  X,
  BookOpen,
  Languages,
  Network,
  FlaskConical,
  ListChecks,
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
    "Read short lessons and try a question on paper.",
    "learn",
  ],
  [
    Languages,
    "Languages",
    "Choose a familiar interface language. Live captions are planned.",
    "live",
  ],
  [
    Network,
    "Knowledge",
    "A planned library will connect notes to the topics they explain.",
    "knowledge",
  ],
  [
    FlaskConical,
    "AI Laboratory",
    "Explore examples of search, inference and planning below.",
    "lab",
  ],
  [
    ListChecks,
    "Assessment",
    "Practice quizzes and revision plans are on the roadmap.",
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
    <div className="landing">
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
            <div className="eyebrow">Academic intelligence platform</div>
            <h1>
              Your education,
              <br />
              connected by
              <br />
              <em>intelligence.</em>
            </h1>
            <p>
              Bring your lessons, notes and exam prep into one workspace, with
              personalized AI guidance and multilingual learning on the way.
            </p>
            <div className="actions">
              <Link className="btn" href="/workspace">
                Enter Workspace <ArrowRight size={18} />
              </Link>
              <a className="btn secondary" href="#platform">
                Explore Platform <ArrowDown size={16} />
              </a>
            </div>
          </motion.div>
          <Figure />
        </div>
        <section id="platform">
          <div className="wrap">
            <div className="eyebrow">The platform</div>
            <h2>One place to follow a question.</h2>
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
                the assistant and mark the topic for revision on your checklist.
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
                Illustrative translations. Live voice and captions are planned.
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
                Choose an example to try by hand. Interactive algorithm runs are
                planned.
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
          <div className="wrap split">
            <div>
              <div className="eyebrow">Privacy & responsible AI</div>
              <h2>Your study space.</h2>
              <p>
                Explore with sample material. Drafts stay in memory and your
                microphone stays off. Future answers should show their sources
                and ask before saving changes.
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
      <footer className="wrap">
        <Brand />
        <p>Beyond Conversation. Beyond Language.</p>
        <Launcher />
      </footer>
    </div>
  );
}
