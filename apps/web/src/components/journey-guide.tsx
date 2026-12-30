"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, ArrowUp, LockKeyhole, X } from "lucide-react";
import { GlyphField } from "./voice-mound";
import { BrowserDictation } from "./browser-dictation";
import { ReadAloud } from "./read-aloud";
import "./journey-guide.css";

type Stage =
  | "guest"
  | "register"
  | "login"
  | "recover"
  | "recovery-code"
  | "onboarding"
  | "workspace";
type Reply = { text: string; link?: [string, string] };
type StudyContext = {
  completed: number;
  total: number;
  minutes: number;
  next?: { title: string; id: string };
};
type Exchange = { question: string; answer: Reply };

const tools: Record<
  string,
  { label: string; hint: string; prompts: string[] }
> = {
  workspace: {
    label: "Your desk",
    hint: "Start with a lesson or review your revision queue. Your desk brings coursework and progress together.",
    prompts: ["Where should I start?", "How do I track progress?"],
  },
  learn: {
    label: "Learn",
    hint: "Open a course topic, read its lesson, and try a practice question. For explanations, open the Study assistant.",
    prompts: ["How do I study a lesson?", "Explain a concept"],
  },
  knowledge: {
    label: "Knowledge map",
    hint: "Select a topic in the map to see its relationships. Follow prerequisite links to decide what to revise next.",
    prompts: ["How does the map work?", "Where should I start?"],
  },
  exam: {
    label: "Exam prep",
    hint: "Choose a revision plan or practice quiz. Review results after attempting the questions so you can identify weaker topics.",
    prompts: ["How do I practice?", "How do I prepare for an exam?"],
  },
  lab: {
    label: "AI laboratory",
    hint: "Select an algorithm, set its inputs, run it, and use the replay controls to step through the result.",
    prompts: ["How do I run an algorithm?", "Explain an algorithm"],
  },
  live: {
    label: "Live studio",
    hint: "The studio offers document search and visual-frame review. Voice and vision depend on whether their providers are configured.",
    prompts: ["How does live studio work?", "How do I use documents?"],
  },
  rooms: {
    label: "Study rooms",
    hint: "Open or join a room to collaborate with its members. Only share room access with people you intend to invite.",
    prompts: ["How do rooms work?", "How do I collaborate?"],
  },
  settings: {
    label: "Settings",
    hint: "Use Settings to manage your study preferences, interface language, and account. Never enter your password or recovery code in this guide.",
    prompts: ["How do I change preferences?", "How do I change language?"],
  },
  evaluation: {
    label: "Evaluation",
    hint: "Review routing and response times to understand which configured tools handled requests.",
    prompts: ["What do these results mean?", "How does evaluation work?"],
  },
  assistant: {
    label: "Study assistant",
    hint: "Enter a course question in the main composer. When supported, you'll see sources, tool activity and an interactive replay alongside the answer.",
    prompts: ["How do I ask a question?", "How do I see sources?"],
  },
};
const onboarding = [
  "Choose a display name and your preferred interface and learning languages. These preferences can be changed later.",
  "Enter your academic details and pick the subjects you want in your workspace.",
  "Set a realistic daily study target, learning style and goal.",
  "Review your choices, then save to open your personal workspace.",
];
const accountHelp: Record<
  "register" | "login" | "recover" | "recovery-code",
  string
> = {
  register:
    "Use the registration form to create your account. Choose a unique password of at least 15 characters. Save the recovery code when it appears.",
  login:
    "Enter your registered email and password in the sign-in form. If you forgot your password, select Reset password.",
  recover:
    "Use the Reset password form with your registered email and saved recovery code. Set a new unique password.",
  "recovery-code":
    "Save your single-use recovery code somewhere secure, then select I saved my code. Don't paste it into this guide or share it.",
};

function respond(
  stage: Stage,
  route: string,
  step: number,
  question: string,
  study?: StudyContext,
): Reply {
  const q = question.toLowerCase();
  // No free-form generation or account lookup: only stage-approved guidance.
  if (
    /\b(password|recovery code|otp|token|secret)\b/.test(q) &&
    !/\b(forgot|reset|recover|how|change|save|minimum|long)\b/.test(q)
  )
    return {
      text: "Please don't share passwords, recovery codes or other private credentials here. Use the account form instead.",
    };
  if (stage === "guest") {
    if (
      /\b(profile|progress|history|grades?|marks?|account data|personal|results?|mera|meri)\b/.test(
        q,
      ) &&
      !/\b(create|register|sign up|sign in|login)\b/.test(q)
    )
      return {
        text: "I can explain CORTEX, but I cannot access your profile, progress, conversations or personalized study advice before you sign in.",
        link: ["Sign in or create account", "/workspace"],
      };
    if (/\b(demo|preview|try|sample)\b/.test(q))
      return {
        text: "You can explore the sample exam workspace without an account. It uses demonstration material, not your personal study history.",
        link: ["Open exam demo", "/demo/exam"],
      };
    if (/\b(login|register|account|sign.?up|sign.?in|start|join)\b/.test(q))
      return {
        text: "Open the workspace to register or sign in. After choosing your study preferences, your personal desk will be ready.",
        link: ["Get started", "/workspace"],
      };
    if (/\b(what|features|platform|cortex|tool|work|offer|use)\b/.test(q))
      return {
        text: "CORTEX is an academic workspace for lessons, course-grounded questions, algorithm visualizations, revision and study rooms. The public demo is available now; personalized tools require an account.",
        link: ["Explore the demo", "/demo/exam"],
      };
    return {
      text: "Why not try the public demo first? I can guide you around CORTEX and explain its features, but course tutoring and personal study assistance unlock after sign-in.",
      link: ["Get started", "/workspace"],
    };
  }
  if (stage === "onboarding") {
    if (
      /\b(progress|marks?|grades?|history|personal data|course question|explain)\b/.test(
        q,
      )
    )
      return {
        text: "Finish setting up your study preferences first. Your workspace and full Study assistant will be available once you save them.",
      };
    return { text: onboarding[step] ?? onboarding[0] };
  }
  if (stage !== "workspace") {
    if (
      /\b(profile|progress|marks?|grades?|history|explain|course question|personalized)\b/.test(
        q,
      )
    )
      return {
        text: "Personalized study help is locked until you've signed in and finished setting up your workspace.",
      };
    if (stage !== "recovery-code" && /\b(forgot|recover|reset)\b/.test(q))
      return {
        text: "Select Reset password below the account form. You'll need the registered email and your saved recovery code. Enter both only in the form, never in Nova.",
      };
    if (stage !== "recovery-code" && /\b(sign in|login|log in)\b/.test(q))
      return {
        text: "Select Sign in on the account form if you've already registered. Use your existing email and password.",
      };
    if (
      stage !== "recovery-code" &&
      /\b(register|sign up|create account)\b/.test(q)
    )
      return {
        text: "Select Create account if you're new to CORTEX. Use a unique password with at least 15 characters.",
      };
    return { text: accountHelp[stage] };
  }
  const current = tools[route] ?? tools.workspace;
  if (study && /\b(progress|track|completed)\b/.test(q))
    return {
      text:
        "You've completed " +
        study.completed +
        " of " +
        study.total +
        " topics in your current workspace. Your daily target is " +
        study.minutes +
        " minutes.",
      link: ["Review your desk", "/workspace"],
    };
  if (
    study?.next &&
    /\b(start|next|recommend)\b/.test(q) &&
    ["workspace", "learn", "exam"].includes(route)
  )
    return {
      text:
        "For your next study session, try " +
        study.next.title +
        ". Set aside " +
        study.minutes +
        " minutes for a lesson and practice.",
      link: [
        "Open next lesson",
        "/learn?topic=" + encodeURIComponent(study.next.id),
      ],
    };
  if (
    /\b(explain|my results|my grades|my marks|personalized|tutor|compare|solve|sources|ask a question)\b/.test(
      q,
    )
  )
    return {
      text: "Your signed-in Study assistant can use course sources and supported tools to answer that. Open it and ask your question; this little guide helps you navigate the workspace.",
      link: ["Open Study assistant", "/assistant"],
    };
  if (/\b(where|start|next|recommend)\b/.test(q) && route === "workspace")
    return { text: current.hint, link: ["Open lessons", "/learn"] };
  if (/\b(progress|track)\b/.test(q))
    return {
      text: "The workspace dashboard is where you can review your study activity. I don't expose private records in this navigation guide.",
      link: ["Open desk", "/workspace"],
    };
  const destination = Object.keys(tools).find(
    (key) => key !== route && new RegExp("\\b" + key + "\\b").test(q),
  );
  if (destination)
    return {
      text: tools[destination].hint,
      link: ["Open " + tools[destination].label, "/" + destination],
    };
  return { text: current.hint };
}

function Avatar() {
  return (
    <svg
      className="guide-avatar"
      viewBox="0 0 64 64"
      aria-hidden="true"
      fill="none"
    >
      <rect x="2" y="2" width="60" height="60" rx="18" fill="#19392c" />
      <path
        d="M16 39c-6-6-4-16 3-21l12-7 12 7c8 5 10 16 4 23l-15 12z"
        fill="#cde7a2"
      />
      <path
        d="M20 23c3-3 6-4 12-4 7 0 12 3 14 9l-1 11-9 8H25l-7-8z"
        fill="#f2f5e8"
      />
      <path d="M20 30c7-6 16-6 25 0v10c-7 6-18 7-25 0z" fill="#294d3b" />
      <path
        d="M26 34v2m12-2v2"
        stroke="#f1f8d7"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
      <path
        d="M30 40c1.5 1 3 1 4.5 0"
        stroke="#cde7a2"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <path
        d="M47 11v7m-3.5-3.5h7"
        stroke="#cde7a2"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M12 45l6 5"
        stroke="#a2c487"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function JourneyGuide({
  stage,
  step = 0,
  study,
}: {
  stage: Stage;
  step?: number;
  study?: StudyContext;
}) {
  const path = usePathname();
  // The full study assistant already owns its input surface; a second floating
  // chatbot there would obscure the send/stop controls at some viewport sizes.
  if (stage === "workspace" && path === "/assistant") return null;
  return (
    <GuidePanel
      key={stage + ":" + path + ":" + step}
      stage={stage}
      route={path.split("/")[1] || "workspace"}
      step={step}
      study={stage === "workspace" ? study : undefined}
    />
  );
}
function GuidePanel({
  stage,
  route,
  step,
  study,
}: {
  stage: Stage;
  route: string;
  step: number;
  study?: StudyContext;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [history, setHistory] = useState<Exchange[]>([]);
  const launcher = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const current = tools[route] ?? tools.workspace;
  const scope =
    stage === "guest"
      ? "Visitor guide"
      : stage === "onboarding"
        ? "Setup · Step " + (step + 1) + " of 4"
        : stage === "workspace"
          ? current.label
          : "Account help";
  const greeting =
    stage === "guest"
      ? "Hi, I'm Nova. I can show you around CORTEX. Want to try a demo or see how to get started?"
      : stage === "workspace"
        ? "Welcome to " + current.label + ". " + current.hint
        : stage === "onboarding"
          ? onboarding[step]
          : accountHelp[stage];
  const suggestions =
    stage === "guest"
      ? ["What is CORTEX?", "Try a demo", "How do I sign up?"]
      : stage === "workspace"
        ? current.prompts
        : stage === "onboarding"
          ? ["What should I fill in?", "What happens next?"]
          : ["How do I continue?", "How do I recover my account?"];
  function ask(question: string) {
    const clean = question.trim().slice(0, 240);
    if (!clean) return;
    // Don't retain sensitive-looking input in the conversation.
    const sensitive =
      /\b(password|recovery code|otp|token|secret)\s*[:=]/i.test(clean) ||
      /\b[^\s@]+@[^\s@]+\.[^\s@]+\b/.test(clean);
    setHistory((old) => [
      ...old.slice(-11),
      {
        question: sensitive ? "Private credentials omitted" : clean,
        answer: sensitive
          ? {
              text: "Please use the account form, not this guide, for private credentials.",
            }
          : respond(stage, route, step, clean, study),
      },
    ]);
    setDraft("");
  }
  useEffect(() => {
    if (!open) return;
    close.current?.focus();
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      requestAnimationFrame(() => launcher.current?.focus());
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [open]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [history, open]);
  function dismiss() {
    setOpen(false);
    requestAnimationFrame(() => launcher.current?.focus());
  }
  return (
    <aside
      className="journey-guide"
      data-stage={stage}
      aria-label="CORTEX journey guide"
    >
      {open && (
        <section
          className="guide-panel"
          id="journey-guide-panel"
          role="region"
          aria-label="Chat with Nova"
        >
          <header className="guide-head">
            <Avatar />
            <div>
              <strong>
                Nova <span>·</span> CORTEX
              </strong>
              <small>{scope}</small>
            </div>
            <button
              type="button"
              className="guide-close"
              aria-label="Close journey guide"
              ref={close}
              onClick={dismiss}
            >
              <X size={19} />
            </button>
          </header>
          <div className="guide-scope">
            <LockKeyhole size={13} />
            {stage === "guest"
              ? "Public guidance only"
              : stage === "workspace"
                ? "Workspace and study guidance"
                : "Setup guidance only"}
          </div>
          <div
            className="guide-log"
            ref={log}
            role="log"
            aria-label="Guide conversation"
            aria-live="polite"
          >
            <p className="guide-reply">{greeting}</p>
            {history.map((entry, i) => (
              <div className="guide-exchange" key={i}>
                <p className="guide-question">{entry.question}</p>
                <div className="guide-reply">
                  {entry.answer.text}
                  <ReadAloud text={entry.answer.text} compact/>
                  {entry.answer.link && (
                    <Link
                      href={entry.answer.link[1]}
                      onClick={dismiss}
                      className="guide-action"
                    >
                      {entry.answer.link[0]} <ArrowUpRight size={14} />
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div
            className="guide-suggestions"
            aria-label="Suggested guide questions"
          >
            {suggestions.map((q) => (
              <button type="button" key={q} onClick={() => ask(q)}>
                {q}
              </button>
            ))}
          </div>
          <form
            className="guide-input"
            onSubmit={(e) => {
              e.preventDefault();
              ask(draft);
            }}
          >
            <div
              className="guide-input-visual"
              data-mode="text"
              data-drafting={Boolean(draft.trim())}
            >
              <div className="guide-input-label">
                <strong>Nova glyph input</strong>
                <span>{draft.trim() ? "Draft ready" : "Text mode"}</span>
              </div>
              <GlyphField
                compact
                level={Math.min(1, draft.trim().length / 72)}
              />
            </div>
            <BrowserDictation onTranscript={text => setDraft(previous => [previous.trimEnd(), text].filter(Boolean).join(" ").slice(0, 240))} />
            <div className="guide-input-row">
              <input
                aria-label="Ask Nova"
                placeholder="Ask about this stage…"
                value={draft}
                maxLength={240}
                onChange={(e) => setDraft(e.target.value)}
                autoComplete="off"
              />
              <button
                aria-label="Send guide question"
                type="submit"
                disabled={!draft.trim()}
              >
                <ArrowUp size={19} />
              </button>
            </div>
          </form>
          <small className="guide-note">
            On-device guide · Never share private credentials.
          </small>
        </section>
      )}
      <button
        type="button"
        className="guide-launch"
        aria-label={
          open
            ? "Hide journey guide · Need a hand? Ask Nova"
            : "Open journey guide · Need a hand? Ask Nova"
        }
        aria-expanded={open}
        aria-controls={open ? "journey-guide-panel" : undefined}
        ref={launcher}
        onClick={() => (open ? dismiss() : setOpen(true))}
      >
        <Avatar />
        <span>
          <small>Need a hand?</small>
          <strong>Ask Nova</strong>
        </span>
        <i aria-hidden="true" />
      </button>
    </aside>
  );
}
