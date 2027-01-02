"use client";
import { createContext, useState, useContext, useRef, useEffect } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight, Maximize2, X } from "lucide-react";
import { StudyGlyph } from "./study-glyph";
import {
  MotionConfig,
  AnimatePresence,
  motion,
  useReducedMotion,
} from "motion/react";
import dynamic from "next/dynamic";
import { ids } from "@/lib/sections";
import "./assistant.css";
import "./assistant-reference.css";

const Session = createContext({
  draft: "",
  setDraft: (s: string) => {
    void s;
  },
  thread: "",
  setThread: (s: string) => {
    void s;
  },
  language: "auto",
  setLanguage: (s: string) => {
    void s;
  },
  toggle: () => {},
  open: false,
});
export function Launcher() {
  const { open, toggle } = useContext(Session);
  return (
    <button
      className="btn assistant-launcher"
      aria-label="Assistant"
      aria-expanded={open}
      onClick={toggle}
    >
      <StudyGlyph name="assistant" size={23} />
      <span>Assistant</span>
    </button>
  );
}

/** A floating assistant and the desktop dock never mount competing chats. */
export function useAssistantDockOpen() {
  return useContext(Session).open;
}

/** A visual starter only prepares a draft; it never sends on the user's behalf. */
export function AssistantQuickPrompt({
  text,
  children,
}: {
  text: string;
  children: React.ReactNode;
}) {
  const { setDraft } = useContext(Session);
  return (
    <button
      className="visual-starter"
      type="button"
      onClick={() => {
        setDraft(text.slice(0, 2000));
        requestAnimationFrame(() => {
          const field = document.querySelector<HTMLTextAreaElement>(
            '.assistant-page textarea[aria-label="Draft question"]',
          );
          field?.focus();
        });
      }}
    >
      {children}
    </button>
  );
}

export function AssistantDraftLink({ text }: { text: string }) {
  const { setDraft } = useContext(Session);
  return (
    <Link
      className="link"
      href="/assistant"
      onClick={() => setDraft(text.trim().slice(0, 2000))}
    >
      Review transcript in assistant →
    </Link>
  );
}

/** Explicit handoff from Lowkey. Never submit or put the question in a URL.
 * This provider is mounted only for the authenticated account. */
export function GuideAssistantLink({
  text,
  onTransfer,
  label,
  className = "guide-action",
}: {
  text: string;
  onTransfer: () => void;
  label?: string;
  className?: string;
}) {
  const { draft, setDraft } = useContext(Session);
  return (
    <Link
      href="/assistant"
      className={className}
      onClick={(event) => {
        const next = text.trim().slice(0, 2000);
        if (!next) {
          event.preventDefault();
          return;
        }
        if (
          draft.trim() &&
          draft !== next &&
          !window.confirm(
            "Replace your existing unsent assistant draft with this question?",
          )
        ) {
          event.preventDefault();
          return;
        }
        setDraft(next);
        onTransfer();
      }}
    >
      {label ?? <>Open Study assistant <ArrowUpRight size={14} aria-hidden="true" /></>}
    </Link>
  );
}

export function AssistantHost({ children }: { children: React.ReactNode }) {
  const [draft, setDraft] = useState(""),
    [language, setLanguage] = useState("auto"),
    [thread, setThread] = useState(""),
    [open, set] = useState(false);
  const path = usePathname();
  const reduced = useReducedMotion();
  const close = useRef<HTMLButtonElement>(null),
    trigger = useRef<HTMLElement | null>(null);
  const [small, setSmall] = useState(false);
  useEffect(() => {
    const mq = matchMedia("(max-width: 1050px)");
    const update = () => setSmall(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  function toggle() {
    if (!open) trigger.current = document.activeElement as HTMLElement;
    set(!open);
  }
  const visible = open && path !== "/assistant";
  useEffect(() => {
    if (!visible) return;
    close.current?.focus();
    const previous = trigger.current;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") set(false);
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      requestAnimationFrame(() => previous?.focus());
    };
  }, [visible]);
  return (
    <MotionConfig reducedMotion="user">
      <Session.Provider
        value={{
          thread,
          setThread,
          draft,
          setDraft,
          language,
          setLanguage,
          open,
          toggle,
        }}
      >
        <div className="flex items-start">
          <div className="flex-1 min-w-0" inert={visible && small}>
            {children}
          </div>
          <AnimatePresence key={path === "/assistant" ? "full" : "dock"}>
            {visible && (
              <motion.aside
                aria-label="Docked assistant"
                className="dock"
                initial={{ opacity: 0, x: 14 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 14 }}
                transition={{ duration: reduced ? 0 : 0.18 }}
              >
                <div className="flex justify-between items-center">
                  <Link
                    onClick={() => set(false)}
                    href="/assistant"
                    className="flex gap-2 items-center"
                  >
                    <Maximize2 size={16} />
                    Full screen
                  </Link>
                  <button
                    className="p-3"
                    ref={close}
                    aria-label="Close assistant"
                    onClick={toggle}
                  >
                    <X />
                  </button>
                </div>
                <Conversation embedded={["/workspace", "/settings", "/rooms", "/evaluation", "/knowledge"].includes(path)} />
              </motion.aside>
            )}
          </AnimatePresence>
        </div>
      </Session.Provider>
    </MotionConfig>
  );
}
const Chat = dynamic(() => import("./chat").then((m) => m.Chat), {
  loading: () => <p>Opening assistant…</p>,
});
export function Conversation({
  embedded = false,
  popup = false,
}: { embedded?: boolean; popup?: boolean } = {}) {
  const s = useContext(Session);
  const path = usePathname();
  if (
    !embedded &&
    !path.startsWith("/lab/") &&
    ![...ids, "assistant"].some((id) => path === "/" + id)
  )
    return (
      <div className="conversation">
        <h2>Study assistant</h2>
        <p>Sign in to search your courses and review progress.</p>
        <Link className="btn" href="/assistant" onClick={s.toggle}>
          Open assistant
        </Link>
      </div>
    );
  return (
    <Chat
      {...s}
      embedded={embedded}
      popup={popup}
      close={() => {
        if (s.open) s.toggle();
      }}
    />
  );
}
