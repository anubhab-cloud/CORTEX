"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, ArrowUp, X } from "lucide-react";
import {
  Conversation,
  GuideAssistantLink,
  useAssistantDockOpen,
} from "./assistant";
import { NovaAvatar } from "./nova-avatar";
import { BrowserDictation } from "./browser-dictation";
import {
  ReadAloud,
  useSpeechReplies,
  SpeechRepliesControl,
} from "./read-aloud";
import "./journey-guide.css";

type Stage =
  | "guest"
  | "register"
  | "login"
  | "recover"
  | "recovery-code"
  | "onboarding"
  | "workspace";
type Reply = { text: string; link?: [string, string]; assistantDraft?: string };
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

// Feature-specific, honest help. These are product instructions, not
// generated academic answers or claims that a provider is online.
type Help = {
  match: RegExp;
  text: string;
  path: string;
  label: string;
  publicText: string;
};
const featureHelp: Help[] = [
  {
    match:
      /\b(pyqs?|past papers?|previous.year|important questions?|predict|exam prep|revise|revision|exam|quiz|practice|test|cram)\b/i,
    text: "Open Exam prep. Select a subject, upload past-year papers, faculty-important questions and class notes, then rank likely questions. Start with the highest evidence-based priorities and practise the answers. Rankings are study priorities, not guaranteed exam predictions.",
    path: "/exam",
    label: "Open exam prep",
    publicText:
      "Exam prep combines past papers, faculty questions and notes into a prioritised revision plan. It can explain what evidence supports a priority, but cannot guarantee the actual exam questions.",
  },
  {
    match: /\b(ocr|handwriting|handwritten|scan|pdf|upload|document|notes?)\b/i,
    text: "In Exam prep, choose a private subject and source type, then add PDFs. Use Scan handwritten notes / diagrams for images; review the extracted text before saving. For a new answer, use the private subject in Study assistant or exam answer tools. Private-subject search stays local.",
    path: "/exam",
    label: "Open notes and exam tools",
    publicText:
      "CORTEX supports course and personal notes, including selectable-text PDFs and configured OCR for handwritten scans. Review extracted text before saving it. Private materials and personalised question answering require a signed-in workspace.",
  },
  {
    match:
      /\b(room|rooms|collaborate|group study|invite|ticket|study partner|study table)\b/i,
    text: "Open Study rooms. Create a table, choose a title and generate a single-use invite ticket. Your partner joins with that code. Add shared cards and use Table talk; direct two-person audio is available when the browser/network supports it.",
    path: "/rooms",
    label: "Open study rooms",
    publicText:
      "Study rooms are invitation-only tables: members can share teaching cards, send messages and use direct two-person audio where supported. Create or join a table after signing in.",
  },
  {
    match:
      /\b(voice|audio|microphone|dictation|speak|listen|speech|live studio)\b/i,
    text: "Open Live studio to dictate a question using the browser microphone or use text if permission is unavailable. Realtime provider voice and vision require configuration. Review the transcript before transferring it to Study assistant.",
    path: "/live",
    label: "Open live studio",
    publicText:
      "Live studio supports browser dictation and configured voice or vision providers. Microphone permission is required; text remains an alternative. Personal study tools require an account.",
  },
  {
    match:
      /\b(lab|laboratory|algorithm|visuali[sz]ation|replay|graph trace)\b/i,
    text: "Open AI laboratory, choose an experiment, enter its inputs and Run. Use the replay timeline to inspect each step and compare outputs. The result comes from the experiment engine, not a simulated chat animation.",
    path: "/lab",
    label: "Open AI laboratory",
    publicText:
      "The AI laboratory lets you visualise executable search and logic experiments. The public sample on the landing page demonstrates a search walkthrough; the full workspace requires an account.",
  },
  {
    match:
      /\b(knowledge map|mind map|prerequisites|topic relationships|graph map)\b/i,
    text: "Open the Knowledge map. Select a course topic to inspect its links and prerequisite relationships; follow a prerequisite into its lesson before tackling the next topic.",
    path: "/knowledge",
    label: "Open knowledge map",
    publicText:
      "The Knowledge map helps you see how course topics relate and which prerequisites to study first. Your enrolled-course map unlocks after sign-in.",
  },
  {
    match: /\b(assistant|chatbot|tutor|citation|citations|source|sources)\b/i,
    text: "Open Study assistant and type your course question. Local search matches course sources by default. If you choose a private subject, it retrieves your own passages without external AI. Open source references to inspect the material.",
    path: "/assistant",
    label: "Open Study assistant",
    publicText:
      "Study assistant uses course sources and supported tools to explain concepts and compare ideas. Personal tutoring, course history and source-based answers unlock after sign-in.",
  },
  {
    match:
      /\b(settings|preferences|language|theme|dark mode|light mode|snow background|account settings)\b/i,
    text: "Open Settings to edit learning preferences, languages, subjects and account details. The sun/moon control changes appearance; Snow background can be toggled independently in the signed-in workspace.",
    path: "/settings",
    label: "Open settings",
    publicText:
      "After signing in, Settings lets you edit your preferred language, subjects, goals and study preferences. The appearance control switches light and dark themes.",
  },
  {
    match:
      /\b(evaluation|performance checks?|latency|response time|routing)\b/i,
    text: "Open Evaluation to see routing, response times and the configured tools used by your requests. It measures system behavior, not your university marks.",
    path: "/evaluation",
    label: "Open evaluation",
    publicText:
      "Evaluation shows how the assistant and configured tools are performing; personal request history is available only after sign-in.",
  },
  {
    match:
      /\b(lesson|lessons|learn|course list|subject|subjects|bookmark|saved cards)\b/i,
    text: "Open Lessons, choose an enrolled subject and topic, and work through the explanation and recall question. You can mark completion, bookmark a recall card or queue a difficult topic for revision.",
    path: "/learn",
    label: "Open lessons",
    publicText:
      "CORTEX organises lessons around enrolled subjects. The signed-in tools track your completion and offer recall questions, bookmarks and revision flags.",
  },
];
function handoff(question: string): Reply {
  return {
    text: "I can carry that exact question to your Study assistant. Review the draft there, choose the relevant subject if needed, and press Send yourself. Your question stays in this browser's session until you send it.",
    assistantDraft: question,
  };
}
function isNavigation(q: string) {
  return /\b(open|navigate|where|find|go to|how (?:do|can|to|does|will)|show me (?:the|my)|help (?:me use|with)|use|upload|join|create|start|change|enable|disable)\b/i.test(
    q,
  );
}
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
    if (/\b(login|register|account|sign.?up|sign.?in)\b/.test(q))
      return {
        text: "Open the workspace to register or sign in. After choosing your study preferences, your personal desk will be ready.",
        link: ["Get started", "/workspace"],
      };
    const feature = featureHelp.find((item) => item.match.test(q));
    if (
      feature &&
      (isNavigation(q) ||
        /\b(cortex|feature|support|offer|can you|can it)\b/.test(q))
    )
      return {
        text: feature.publicText + " Sign in to use it with your own material.",
        link: ["Sign in or create account", "/workspace"],
      };
    if (/\b(start|join)\b/.test(q))
      return {
        text: "Open the workspace to register or sign in. After choosing your study preferences, your personal desk will be ready.",
        link: ["Get started", "/workspace"],
      };
    if (/\b(price|pricing|cost|free|subscription|paid)\b/.test(q))
      return {
        text: "You can try the public demonstration without signing in. The availability of signed-in tools and configured model providers may vary. I won't guess at a price or promise unlimited access.",
        link: ["Open exam demo", "/demo/exam"],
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
        text: "Select Reset password below the account form. You'll need the registered email and your saved recovery code. Enter both only in the form, never in Lowkey.",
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
  if (/^(hi|hey|hello|thanks|thank you|okay|ok)[!. ]*$/i.test(q)) {
    return {
      text: "I'm here to help you navigate. Ask where to upload notes, how to plan revision, how to join a room, or type a course question and I'll prepare it for Study assistant.",
    };
  }
  if (
    study &&
    /\b(my progress|track progress|topics completed|completed topics|how much (?:have i|did i)|how many topics|study progress)\b/.test(
      q,
    )
  ) {
    return {
      text: `You've completed ${study.completed} of ${study.total} topics in your current workspace. Your daily target is ${study.minutes} minutes.${study.next ? " Your next incomplete topic is " + study.next.title + "." : study.total ? " All current topics are complete; you can revisit them in Exam prep." : " Choose an enrolled subject to get started."}`,
      link: ["Review your desk", "/workspace"],
    };
  }
  if (
    /\b(where should i start|what should i (?:study|learn)|next (?:lesson|topic|study session)|recommend (?:a lesson|a topic|what to study)|study next)\b/.test(
      q,
    )
  ) {
    return study?.next
      ? {
          text: `Start with ${study.next.title}, your next incomplete course topic. Use ${study.minutes} minutes for reading and recall; then add it to revision if you find it difficult.`,
          link: [
            "Open next lesson",
            "/learn?topic=" + encodeURIComponent(study.next.id),
          ],
        }
      : {
          text: study?.total
            ? "Your current topics are complete. Review difficult topics or try the exam planner."
            : "Choose an enrolled subject and open your first lesson.",
          link: study?.total
            ? ["Plan revision", "/exam"]
            : ["Open lessons", "/learn"],
        };
  }
  if (/\b(my results|my grades|my marks|my exam score)\b/.test(q))
    return {
      text: "Open Exam prep to review your saved practice results. Your exact exam marks aren't available in this guide, so I won't invent them.",
      link: ["Open exam prep", "/exam"],
    };
  // Explicit academic tutoring requests take precedence over product keywords.
  // A product question must include navigation/tool language. Unknown questions
  // are carried forward, never answered with an irrelevant canned route hint.
  if (
    /^(explain|compare|solve|define|derive|prove|summari[sz]e|calculate|teach me|answer)\b/i.test(
      q,
    ) &&
    !/\b(how (?:to|i|does)|feature|cortex|workspace)\b/.test(q)
  )
    return handoff(question);
  const feature =
    /\b(upload|scan|extract|read)\b.*\b(pdf|notes?|handwriting|diagram|documents?)\b/.test(
      q,
    )
      ? featureHelp[1]
      : featureHelp.find((item) => item.match.test(q));
  if (
    feature &&
    (isNavigation(q) ||
      /^(?:exam prep|study rooms|ai laboratory|knowledge map|live studio|settings|learn|lessons|assistant)$/i.test(
        q.trim(),
      ))
  )
    return { text: feature.text, link: [feature.label, feature.path] };
  if (
    /\b(how do i continue|what happens next|how does this work|help me navigate|where am i)\b/.test(
      q,
    )
  ) {
    const current = tools[route] ?? tools.workspace;
    return {
      text: current.hint,
      link: [
        "Open " + current.label,
        "/" + (tools[route] ? route : "workspace"),
      ],
    };
  }
  return handoff(question);
}

export function JourneyGuide({
  stage,
  step = 0,
  study,
  inline = false,
}: {
  stage: Stage;
  step?: number;
  study?: StudyContext;
  inline?: boolean;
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
      inline={inline}
      study={stage === "workspace" ? study : undefined}
    />
  );
}
function GuidePanel({
  stage,
  route,
  step,
  study,
  inline,
}: {
  stage: Stage;
  route: string;
  step: number;
  study?: StudyContext;
  inline: boolean;
}) {
  const [requestedOpen, setOpen] = useState(false);
  const dockOpen = useAssistantDockOpen();
  const open = requestedOpen && !(stage === "workspace" && dockOpen);
  const [mode, setMode] = useState<"choose" | "study" | "guide">(
    stage === "workspace" ? "choose" : "guide",
  );
  const academic = stage === "workspace" && mode === "study";
  const choosing = stage === "workspace" && mode === "choose";
  const voice = useSpeechReplies(stage + route + step);
  const mute = voice.reset;
  const [draft, setDraft] = useState("");
  const [history, setHistory] = useState<Exchange[]>([]);
  const launcher = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const current = tools[route] ?? tools.workspace;
  const scope =
    stage === "guest"
      ? "Public guidance only"
      : stage === "onboarding"
        ? "Setup · Step " + (step + 1) + " of 4"
        : stage === "workspace"
          ? current.label
          : "Account help · Setup guidance only";
  const greeting =
    stage === "guest"
      ? "Hi, I'm Lowkey. I can show you around CORTEX. Want to try a demo or see how to get started?"
      : stage === "workspace"
        ? "Welcome to " +
          current.label +
          ". " +
          current.hint +
          " Ask how to use a feature, or type a course question and I’ll prepare it for Study assistant."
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
  const limit = stage === "workspace" ? 1000 : 240;
  function ask(question: string) {
    const clean = question.trim().slice(0, limit);
    if (!clean) return;
    // Don't retain sensitive-looking input in the conversation.
    const sensitive =
      /\b(password|recovery code|otp|token|secret|api key)\s*(?:[:=]|is\b)/i.test(
        clean,
      ) ||
      /\b[^\s@]+@[^\s@]+\.[^\s@]+\b/.test(clean) ||
      /\b(?:gsk_|sk-|hf_)[A-Za-z0-9_-]{12,}/.test(clean);
    const ticket = voice.begin();
    const answer: Reply = sensitive
      ? {
          text: "Please use the account form, not this guide, for private credentials.",
        }
      : respond(stage, route, step, clean, study);
    setHistory((old) => [
      ...old.slice(-11),
      { question: sensitive ? "Private credentials omitted" : clean, answer },
    ]);
    voice.complete(ticket, answer.text);
    setDraft("");
  }
  useEffect(() => {
    if (!open) return;
    close.current?.focus();
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      mute();
      setOpen(false);
      if (stage === "workspace") setMode("choose");
      requestAnimationFrame(() => launcher.current?.focus());
    };
    window.addEventListener("keydown", onEscape);
    return () => window.removeEventListener("keydown", onEscape);
  }, [open, mute, stage]);
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [history, open]);
  function dismiss() {
    mute();
    setOpen(false);
    if (stage === "workspace") setMode("choose");
    requestAnimationFrame(() => launcher.current?.focus());
  }
  return (
    <aside
      className={inline ? "journey-guide guide-inline" : "journey-guide"}
      data-stage={stage}
      data-open={open}
      aria-label="CORTEX journey guide"
    >
      {open && (
        <section
          className={
            academic
              ? "guide-panel guide-panel--academic"
              : choosing
                ? "guide-panel guide-panel--chooser"
                : "guide-panel"
          }
          id="journey-guide-panel"
          role="region"
          aria-label="Chat with Lowkey"
        >
          <header className="guide-head">
            <div>
              <strong>Lowkey</strong>
              <small>{academic ? "Study assistant · signed in" : scope}</small>
            </div>
            {!academic && !choosing && voice.available && (
              <SpeechRepliesControl voice={voice} compact />
            )}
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
          {stage === "workspace" && (
            <div
              className="guide-mode-tabs"
              role="group"
              aria-label="Lowkey mode"
            >
              <button
                type="button"
                aria-pressed={academic}
                onClick={() => {
                  mute();
                  setMode("study");
                }}
              >
                Ask & learn
              </button>
              <button
                type="button"
                aria-pressed={mode === "guide"}
                onClick={() => {
                  mute();
                  setMode("guide");
                }}
              >
                Workspace help
              </button>
              <Link
                href="/assistant"
                className="guide-mode-expand"
                onClick={dismiss}
                aria-label="Open full Study assistant"
              >
                <ArrowUpRight size={17} />
              </Link>
            </div>
          )}
          {choosing ? null : academic ? (
            <div className="guide-study-body">
              <Conversation embedded />
            </div>
          ) : (
            <>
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
                      <ReadAloud text={entry.answer.text} compact />
                      {entry.answer.assistantDraft && stage === "workspace" && (
                        <GuideAssistantLink
                          text={entry.answer.assistantDraft}
                          onTransfer={dismiss}
                        />
                      )}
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
              {history.length === 0 && (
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
              )}
              <form
                className="guide-input"
                onSubmit={(e) => {
                  e.preventDefault();
                  ask(draft);
                }}
              >
                <BrowserDictation
                  onTranscript={(text) =>
                    setDraft((previous) =>
                      [previous.trimEnd(), text]
                        .filter(Boolean)
                        .join(" ")
                        .slice(0, limit),
                    )
                  }
                />
                <div className="guide-input-row">
                  <input
                    aria-label="Ask Lowkey"
                    placeholder={
                      stage === "workspace"
                        ? "Ask for help or a course question…"
                        : "Ask about this stage…"
                    }
                    value={draft}
                    maxLength={limit}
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
            </>
          )}
        </section>
      )}
      <button
        type="button"
        className="guide-launch"
        aria-label="Open journey guide · Need a hand? Ask Lowkey"
        aria-hidden={open || undefined}
        tabIndex={open ? -1 : 0}
        aria-expanded={open}
        aria-controls={open ? "journey-guide-panel" : undefined}
        ref={launcher}
        onClick={() => (open ? dismiss() : setOpen(true))}
      >
        {!open ? (
          <NovaAvatar preview />
        ) : (
          <span className="guide-launch-placeholder" aria-hidden="true" />
        )}
        <span>
          <small>Need a hand?</small>
          <strong>Ask Lowkey</strong>
        </span>
      </button>
    </aside>
  );
}
