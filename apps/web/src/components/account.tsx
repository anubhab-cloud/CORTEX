"use client";
import { FormEvent, useRef, useState } from "react";
import { ArrowRight, KeyRound, Eye, EyeOff, Copy, Check } from "lucide-react";
import { Brand } from "./brand";
import { JourneyGuide } from "./journey-guide";
import { ThemeToggle } from "./theme";
import { api, message, Models } from "@/lib/api";
export function Account({ expired }: { expired: boolean }) {
  const [mode, switchMode] = useState<"register" | "login" | "recover">(
    expired ? "login" : "register",
  );
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [code, setCode] = useState(""),
    [email, setEmail] = useState(""),
    [revealed, reveal] = useState(false),
    [copied, setCopied] = useState(false);
  const pending = useRef(false);
  const codeRef = useRef<HTMLElement>(null);
  const titles = {
    register: "Create account",
    login: "Sign in",
    recover: "Reset password",
  };
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await api<Models["Ticket"]>(
        "/auth/" + mode,
        "POST",
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      if (result.recovery_code) setCode(result.recovery_code);
      else location.reload();
    } catch (e) {
      setError(message(e));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      if (codeRef.current) {
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(codeRef.current);
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
    }
  }
  return (
    <main className="entry">
      <div className="entryBox account-box">
        <div className="flex items-center justify-between gap-2">
          <Brand />
          <ThemeToggle />
        </div>
        {code ? (
          <>
            <KeyRound className="mt-10" />
            <h1>Save your recovery code</h1>
            <p>
              Keep this single-use code in your password manager. You’ll need it
              to reset your password. It won’t appear again.
            </p>
            <code ref={codeRef}>{code}</code>
            <button
              type="button"
              className="link recovery-copy"
              onClick={copyCode}
            >
              {copied ? <Check size={16} /> : <Copy size={16} />}{" "}
              {copied ? "Copied" : "Copy recovery code"}
            </button>
            <button className="btn" onClick={() => location.reload()}>
              I saved my code <ArrowRight size={17} />
            </button>
          </>
        ) : (
          <>
            <div className="account-kicker">
              {mode === "register"
                ? "01 / Create your desk"
                : mode === "login"
                  ? "Welcome back"
                  : "Account recovery"}
            </div>
            <h1>{mode === "register" ? "Start learning." : titles[mode]}</h1>
            <p>
              {expired && mode === "login"
                ? "Your session ended. Sign in to continue."
                : mode === "register"
                  ? "Start with a test account, then choose your study preferences."
                  : mode === "recover"
                    ? "Use your saved recovery code to reset your password."
                    : "Return to your lessons, notes and study history."}
            </p>
            <p className="account-notice">
              Protected academic preview. Use a synthetic email and a unique
              test password.
            </p>
            <form key={mode} onSubmit={submit}>
              <label>
                Email
                <input
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </label>
              {mode === "recover" && (
                <label>
                  Recovery code
                  <input
                    name="code"
                    autoComplete="off"
                    minLength={20}
                    required
                  />
                </label>
              )}
              <div className="account-password-group">
                <label htmlFor="account-password">
                  {mode === "recover" ? "New password" : "Password"}
                </label>
                <span className="password-field">
                  <input
                    id="account-password"
                    name="password"
                    type={revealed ? "text" : "password"}
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    required
                    minLength={15}
                    maxLength={256}
                    placeholder={
                      mode === "login"
                        ? "Your account password"
                        : "At least 15 characters"
                    }
                  />
                  <button
                    type="button"
                    aria-label={
                      revealed
                        ? "Hide typed characters"
                        : "Show typed characters"
                    }
                    aria-pressed={revealed}
                    onClick={() => reveal((v) => !v)}
                  >
                    {revealed ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </span>
              </div>
              {error && <p role="alert">{error}</p>}
              <button className="btn" disabled={busy}>
                {busy ? "Checking…" : titles[mode]} <ArrowRight size={17} />
              </button>
            </form>
            <div className="flex justify-between gap-4 flex-wrap">
              {(["login", "register", "recover"] as const)
                .filter((k) => k !== mode)
                .map((k) => (
                  <button
                    key={k}
                    disabled={busy}
                    className="link"
                    onClick={() => {
                      setError("");
                      reveal(false);
                      switchMode(k);
                    }}
                  >
                    {titles[k]}
                  </button>
                ))}
            </div>
          </>
        )}
      </div>
      <JourneyGuide stage={code ? "recovery-code" : mode} />
    </main>
  );
}
