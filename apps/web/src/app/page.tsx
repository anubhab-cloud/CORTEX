"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme";
import {
  ArrowRight,
  ArrowUpRight,
  Menu,
  X,
  LockKeyhole,
  RotateCcw,
} from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { Brand } from "@/components/brand";
import { Figure } from "@/components/figure";
import { LandingLab } from "@/components/landing-lab";
import { FeedbackSliderDemo } from "@/components/ui/feedback-slider";
import { JourneyGuide } from "@/components/journey-guide";
import { StudyGlyph } from "@/components/public-study-glyphs";
import "./landing.css";
const pillars = [
  [
    "lesson",
    "Learning",
    "Read course lessons, practice concepts, and track your learning.",
    "learn",
  ],
  [
    "language",
    "Languages",
    "Use your preferred language for learning and explore the live studio.",
    "live",
  ],
  [
    "knowledge",
    "Knowledge",
    "Connect your notes, course topics, and relationships in a knowledge graph.",
    "knowledge",
  ],
  [
    "lab",
    "AI Laboratory",
    "Run and compare search, logic, planning, and robotics algorithms.",
    "lab",
  ],
  [
    "assessment",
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
const examples = ["Search", "Logic", "Planning"] as const;
const labQuestions = {
  Logic: {
    title: "Reason from a rule",
    prompt: "Every lab requires a notebook. Robotics is a lab. What follows?",
    choices: ["Robotics requires a notebook.", "Robotics may not need a notebook.", "All notebooks belong to Robotics."],
    correct: 0,
    explanation: "The general rule applies to Robotics because it belongs to the class of labs.",
    retry: "Apply the rule to Robotics. It says every lab requires a notebook.",
  },
  Planning: {
    title: "Order the tasks",
    prompt: "You have an hour. The lesson takes 20 minutes, practice takes 30, and practice depends on the lesson. Which plan is valid?",
    choices: ["Practice → lesson", "Lesson → practice → 10-minute buffer", "Two practice sessions"],
    correct: 1,
    explanation: "The prerequisite is satisfied and 50 of 60 minutes are used, leaving 10 minutes.",
    retry: "Check both the prerequisite and the one-hour time budget.",
  },
} as const;

function MiniQuestion({ topic }: { topic: keyof typeof labQuestions }) {
  const [answer, setAnswer] = useState<number | null>(null);
  const question = labQuestions[topic];
  return (
    <div className="mini-question">
      <h3>{question.title}</h3>
      <p>{question.prompt}</p>
      <div className="mini-choices" role="group" aria-label="Select your answer">
        {question.choices.map((choice, index) => (
          <button key={choice} type="button" aria-pressed={answer === index} onClick={() => setAnswer(index)}>
            <span aria-hidden="true">{String.fromCharCode(65 + index)}</span>{choice}
          </button>
        ))}
      </div>
      <p className="mini-answer" role="status">{answer !== null && (
        answer === question.correct ? <>Correct. {question.explanation}</> : <>Try again. {question.retry}</>
      )}</p>
      <div className="mini-question-actions">
        <button type="button" onClick={() => setAnswer(null)} disabled={answer === null}><RotateCcw size={15} aria-hidden="true"/> Reset</button>
        <Link href="/lab">Open full lab <ArrowRight size={14} aria-hidden="true"/></Link>
      </div>
    </div>
  );
}
export default function Home() {
  const menuButton = useRef<HTMLButtonElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const reducedMotion = useReducedMotion();
  const [menu, setMenu] = useState(false),
    [planIndex, setPlanIndex] = useState(0),
    [example, setExample] = useState<(typeof examples)[number]>("Search");
  const plan = studyPlans[planIndex];
  useEffect(() => {
    if (!menu) return;
    navRef.current?.querySelector("a")?.focus();
    const outside = (event: Event) => {
      if (event.target instanceof Node && !headerRef.current?.contains(event.target)) setMenu(false);
    };
    const desktop = window.matchMedia("(min-width: 981px)");
    const closeDesktop = () => { if (desktop.matches) setMenu(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    desktop.addEventListener("change", closeDesktop);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      desktop.removeEventListener("change", closeDesktop);
    };
  }, [menu]);

  function focusAnchor(id: string) {
    setMenu(false);
    requestAnimationFrame(() => {
      document.getElementById(id)?.focus({ preventScroll: true });
    });
  }
  return (
    <div className="landing edition-three" id="top" tabIndex={-1}>
      <a className="landing-skip" href="#landing-main" onClick={() => focusAnchor("landing-main")}>Skip to content</a>
      <header ref={headerRef} className="landing-header" onKeyDown={(event) => {
        if (event.key === "Escape" && menu) {
          setMenu(false);
          menuButton.current?.focus();
        }
      }}>
        <div className="wrap header-inner">
          <Brand />
          <nav
            ref={navRef}
            id="landing-navigation"
            aria-label="Main navigation"
            className={menu ? "expanded" : ""}
          >
            <a href="#platform" onClick={() => focusAnchor("platform")}>Platform</a>
            <a href="#how" onClick={() => focusAnchor("how")}>How It Works</a>
            <a href="#lab" onClick={() => focusAnchor("lab")}>AI Laboratory</a>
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
      <main id="landing-main" tabIndex={-1}>
        <div className="wrap hero" id="preview">
          <motion.div
            className="intro"
            initial={false}
            animate={{ y: 0 }}
            transition={{ duration: reducedMotion ? 0 : 0.55 }}
          >
            <div className="edition-eyeline">Study workspace for engineering students</div>
            <h1>
              Turn course notes into <em>exam practice.</em>
            </h1>
            <p>
              Study from lecture notes and past papers. Find questions by topic, test your recall, and see what to revise next.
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
              <span><LockKeyhole size={13} aria-hidden="true"/> Try the sample without an account. Sign in to use your own notes and past papers.</span>
            </div>
            <JourneyGuide stage="guest" inline />
          </motion.div>
          <div className="hero-product">
            <div className="product-label"><span><StudyGlyph name="desk" size={17}/> Sample study desk</span><span>Interactive <i aria-hidden="true"/></span></div>
            <Figure />
          </div>
        </div>
        <div className="landing-index wrap">
          <span className="index-title"><StudyGlyph name="planning" size={19}/> On this page</span>
          <a href="#platform">Study tools <ArrowRight size={14}/></a>
          <a href="#how">Study planner <ArrowRight size={14}/></a>
          <a href="#lab">Sample lab <ArrowRight size={14}/></a>
        </div>
        <section id="platform" tabIndex={-1} aria-label="Tool directory">
          <div className="wrap">
            <div className="section-lead">
              <h2>Study <em>tools.</em></h2>
              <p>Your private workspace connects lessons, practice and revision. Sign in to use the tools below with your own course material.</p>
            </div>
            <div className="pillars">
              {pillars.map(([glyph, title, desc, route]) => (
                <Link key={title} href={"/" + route}>
                  <span className="pillar-icon"><StudyGlyph name={glyph} size={27}/></span>
                  <h3>{title}</h3>
                  <p>{desc}</p>
                  <span className="pillar-arrow"><ArrowUpRight size={20}/></span>
                </Link>
              ))}
            </div>
          </div>
        </section>
        <section id="how" tabIndex={-1} aria-label="Study planner">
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
              <Link className="sheet-action" href={plan.href} onClick={() => { if (plan.href === "#lab") { setExample("Search"); focusAnchor("lab"); } }}>{plan.action}<ArrowRight size={17} aria-hidden="true"/></Link>
            </article>
          </div>
        </section>
        <section id="lab" tabIndex={-1} aria-label="Sample laboratory">
          <div className="wrap split">
            <div>
              <div className="eyebrow">03 / AI Laboratory</div>
              <h2>See the algorithm <em>at work.</em></h2>
              <p>
                Work through a search trace, solve a logic problem or try a planning exercise.
              </p>
            </div>
            <article className="example">
              <div className="lab-example-picker" role="group" aria-label="Choose an algorithm example">
                {examples.map((k) => (
                  <button type="button" aria-pressed={k === example} aria-controls={`example-${k}`} key={k} onClick={() => setExample(k)}>{k}</button>
                ))}
              </div>
              <div id="example-Search" hidden={example !== "Search"}><LandingLab /></div>
              <div id="example-Logic" hidden={example !== "Logic"}><MiniQuestion topic="Logic" /></div>
              <div id="example-Planning" hidden={example !== "Planning"}><MiniQuestion topic="Planning" /></div>
            </article>
          </div>
        </section>
        <section id="feedback-preview" aria-label="Try answer feedback">
          <div className="wrap split feedback-preview">
            <div>
              <div className="eyebrow">04 / Answer feedback</div>
              <h2>Make every answer <em>count.</em></h2>
              <p>Tell CORTEX which explanations are useful. Try dragging the smile or selecting a rating. This is an interactive preview; ratings here are never saved.</p>
              <Link className="sheet-action" href="/assistant">Try the assistant <ArrowRight size={17} aria-hidden="true"/></Link>
            </div>
            <FeedbackSliderDemo />
          </div>
        </section>
        <section>
          <div className="wrap split ready-section">
            <div>
              <div className="eyebrow">Privacy & responsible AI</div>
              <h2>Your own <em>study desk.</em></h2>
              <p>
                Use course sources to study. In your signed-in workspace, sent messages and study progress are associated with your account. Review proposed study changes before confirming.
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
            <span>Course notes / algorithms / revision</span>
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
            <Link href="/demo">Faculty walkthrough</Link>
          </div>
          <div>
            <h3>Workspace · Sign in</h3>
            <Link href="/settings">Settings & privacy</Link>
            <Link href="/workspace">Open dashboard</Link>
            <Link href="/assistant">AI study assistant <LockKeyhole size={13} aria-hidden="true"/></Link>
          </div>
        </div>
        <div className="wrap footer-baseline">
          <span>© CORTEX · Academic project</span>
          <span>Built for engineering students</span>
          <a
            href="#top"
            onClick={() => focusAnchor("top")}
          >
            Back to top ↑
          </a>
        </div>
      </footer>
    </div>
  );
}
