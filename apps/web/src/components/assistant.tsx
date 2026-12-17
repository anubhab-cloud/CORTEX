"use client";
import { createContext, useState, useContext, useRef, useEffect } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Sparkles, Paperclip, Mic, ArrowUp, Maximize2, X } from "lucide-react";
import {
  MotionConfig,
  AnimatePresence,
  motion,
  useReducedMotion,
} from "motion/react";
import { languages } from "./language";
import "./assistant.css";

const Session = createContext({
  draft: "",
  setDraft: (s: string) => {
    void s;
  },
  language: "en",
  setLanguage: (s: string) => {
    void s;
  },
  toggle: () => {},
  open: false,
});
export function Launcher() {
  const { open, toggle } = useContext(Session);
  return (
    <button className="btn" aria-expanded={open} onClick={toggle}>
      <Sparkles size={17} />
      Assistant
    </button>
  );
}

export function AssistantHost({ children }: { children: React.ReactNode }) {
  const [draft, setDraft] = useState(""),
    [language, setLanguage] = useState("en"),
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
        value={{ draft, setDraft, language, setLanguage, open, toggle }}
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
                <Conversation />
              </motion.aside>
            )}
          </AnimatePresence>
        </div>
      </Session.Provider>
    </MotionConfig>
  );
}
export function Conversation() {
  const { draft, setDraft, language, setLanguage } = useContext(Session);
  const field = useRef<HTMLTextAreaElement>(null);
  return (
    <div className="conversation">
      <details>
        <summary>Conversation history</summary>
        <p>No saved conversations.</p>
      </details>
      <div className="my-auto py-6">
        <Sparkles className="text-[var(--teal)] mb-4" />
        <h2>AI assistant</h2>
        <p className="my-4">
          AI is unavailable. Draft a question here. Nothing is sent or saved.
        </p>
        {[
          "How do I compare two search paths?",
          "What makes a heuristic useful?",
        ].map((q) => (
          <button
            className="idea"
            key={q}
            onClick={() => {
              setDraft(q);
              field.current?.focus();
            }}
          >
            {q}
          </button>
        ))}
      </div>
      {["Interactive responses", "Sources", "Execution events"].map((label) => (
        <details key={label}>
          <summary>{label}</summary>
          <p>No {label.toLowerCase()} yet.</p>
        </details>
      ))}
      <div className="composer">
        <textarea
          ref={field}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Draft a question…"
          aria-label="Draft question"
        />
        <div className="flex items-center justify-between">
          <button disabled aria-label="Attachments unavailable">
            <Paperclip size={18} />
          </button>
          <select
            aria-label="Conversation language preference"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            {Object.entries(languages).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <button disabled aria-label="Microphone unavailable">
            <Mic size={18} />
          </button>
          <button disabled aria-label="Send unavailable">
            <ArrowUp />
          </button>
        </div>
      </div>
    </div>
  );
}
