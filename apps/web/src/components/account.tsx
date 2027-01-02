"use client";
import { FormEvent, useEffect, useRef, useState } from "react";
import { ArrowRight, KeyRound, Copy, Check, ShieldCheck, AlertCircle } from "lucide-react";
import Link from "next/link";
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
  const [options, setOptions] = useState<Models["AuthOptions"]>();
  const [optionsAttempt, setOptionsAttempt] = useState(0);
  const [optionsFailed, setOptionsFailed] = useState(false);
  const [providerError, setProviderError] = useState("");
  const [delivery, setDelivery] =
    useState<Models["Ticket"]["verification_delivery"]>();
  const pending = useRef(false);
  useEffect(() => {
    let active = true;
    void api<Models["AuthOptions"]>("/auth/options")
      .then((result) => {
        if (active) setOptions(result);
      })
      .catch(() => {
        if (active) setOptionsFailed(true);
      });
    return () => {
      active = false;
    };
  }, [optionsAttempt]);
  useEffect(() => {
    const timer = setTimeout(() => {
      const next = new URL(location.href);
      const problem = next.searchParams.get("auth_error");
      if (!problem) return;
      const messages: Record<string, string> = {
        existing:
          "That email already has a CORTEX account. Sign in with your existing password.",
        cancelled: "Google sign-in was cancelled. You can try again.",
        provider:
          "Google sign-in is temporarily unavailable. Please try again.",
        invalid: "Google sign-in could not be verified. Please start again.",
      };
      setProviderError(messages[problem] ?? messages.invalid);
      switchMode("login");
      next.searchParams.delete("auth_error");
      history.replaceState(history.state, "", next);
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  async function google() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setProviderError("");
    try {
      const result = await api<Models["GoogleStart"]>(
        "/auth/google/start",
        "POST",
      );
      // Server supplies only the fixed Google authorization endpoint.
      if (
        !result.url.startsWith("https://accounts.google.com/o/oauth2/v2/auth?")
      )
        throw Error();
      location.assign(result.url);
    } catch (e) {
      setProviderError(message(e));
      pending.current = false;
      setBusy(false);
    }
  }
  function selectMode(next: "register" | "login" | "recover") {
    setError("");
    reveal(false);
    switchMode(next);
  }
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
      setDelivery(result.verification_delivery);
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
    <main className="entry account-entry">
      <div className="account-entry-layout">
        <aside className="account-editorial">
          <Link href="/" className="account-wordmark" aria-label="CORTEX home">CORTEX.</Link>
          <h2>
            Your seat’s<br /> still warm.
          </h2>
          <p className="account-editorial-copy">
            Your lessons, notes and study history are right where you left them.
          </p>
          <div className="account-editorial-note">
            <div className="account-note-heading">Heads up</div>
            <p>{options && !options.email_verification
              ? "This is a protected academic preview. Use a test email and a unique test password."
              : "Use a unique password for your CORTEX account and save your recovery code somewhere safe."}</p>
          </div>
        </aside>
        <section className="entryBox account-box account-ticket" aria-labelledby="account-ticket-heading">
        {code ? (
          <>
            <KeyRound className="mt-10" />
            <h1 id="account-ticket-heading">Save your recovery code</h1>
            <p>
              Keep this single-use code in your password manager. You’ll need it
              to reset your password. It won’t appear again.
            </p>
            {delivery === "sent" && (
              <p role="status">We also sent your email verification link.</p>
            )}
            {(delivery === "unavailable" || delivery === "pending") && (
              <p role="status">
                Your email is not verified yet. You can request a link on the
                next screen.
              </p>
            )}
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
            <h1 id="account-ticket-heading">{titles[mode]}</h1>
            {mode === "login" && expired && <p role="status">Your session ended. Sign in to continue.</p>}
            {mode === "register" && <p>{options?.email_verification ? "Verify your email, then choose your study preferences." : "Create your account, then choose your study preferences."}</p>}
            {mode === "recover" && <p>Use your saved recovery code to reset your password.</p>}
            {options?.email_verification && (
              <p className="account-verification-note"><ShieldCheck size={16} aria-hidden="true"/> We require email ownership verification before you enter your study workspace.</p>
            )}
            {mode !== "recover" && (
              <div className="oauth-entry">
                <button
                  className="google-sign-in"
                  type="button"
                  disabled={busy || !options?.google}
                  onClick={() => void google()}
                >
                  Continue with Google
                </button>
                {!options && (
                  <div className={optionsFailed ? "oauth-note" : "sr-only"} role="status">
                    {optionsFailed ? (
                      <>
                        Could not check Google sign-in.{" "}
                        <button
                          type="button"
                          className="link"
                          onClick={() => {
                            setOptionsFailed(false);
                            setOptionsAttempt((number) => number + 1);
                          }}
                        >
                          Try again
                        </button>
                      </>
                    ) : (
                      "Checking Google sign-in…"
                    )}
                  </div>
                )}
                {options && !options.google && (
                  <p className="oauth-note">
                    Google sign-in is not configured on this deployment.
                  </p>
                )}
                {providerError && <p role="alert"><AlertCircle size={16} aria-hidden="true"/>{providerError}</p>}
                <div className="oauth-divider">
                  <span>or use your email</span>
                </div>
              </div>
            )}
            <form key={mode} onSubmit={submit}>
              <label>
                Email
                <input
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                  maxLength={254}
                  placeholder="you@example.com"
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
                        ? undefined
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
                    {revealed ? "Hide" : "Show"}
                  </button>
                </span>
              </div>
              {mode === "login" && (
                <div className="account-reset-row">
                  {options?.email_reset && <Link href="/reset-password" className="link">Reset by email</Link>}
                  <button type="button" disabled={busy} className="link" onClick={() => selectMode("recover")}>Reset password</button>
                </div>
              )}
              {error && <p role="alert"><AlertCircle size={16} aria-hidden="true"/>{error}</p>}
              <button className="btn" disabled={busy}>
                {busy ? "Checking…" : mode === "login" ? "Take my seat" : titles[mode]}
              </button>
            </form>
            {mode !== "login" && options?.email_reset && (
              <Link href="/reset-password" className="link">Reset by email</Link>
            )}
            <div className="account-ticket-footer">
              {mode === "login" ? (
                <span>New here? <button type="button" disabled={busy} className="link" onClick={() => selectMode("register")}>Create account</button></span>
              ) : (
                <>
                  <span>{mode === "register" ? "Already have an account?" : "Remember your password?"} <button type="button" disabled={busy} className="link" onClick={() => selectMode("login")}>Sign in</button></span>
                  {mode === "register" && <button type="button" className="link account-secondary-link" disabled={busy} onClick={() => selectMode("recover")}>Reset password</button>}
                  {mode === "recover" && <button type="button" className="link account-secondary-link" disabled={busy} onClick={() => selectMode("register")}>Create account</button>}
                </>
              )}
            </div>
          </>
        )}
        </section>
      </div>
      <JourneyGuide stage={code ? "recovery-code" : mode} />
    </main>
  );
}

export function PendingEmail({ account }: { account: Models["Account"] }) {
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [token, setToken] = useState("");
  const pending = useRef(false);
  async function action(kind: "resend" | "verify" | "logout") {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      if (kind === "logout") {
        await api("/auth/logout", "POST", undefined, account.id);
        location.replace("/");
      } else if (kind === "resend") {
        const result = await api<Models["VerificationDelivery"]>(
          "/auth/email/resend",
          "POST",
          undefined,
          account.id,
        );
        if (result.status === "verified") location.reload();
        else
          setStatus(
            result.status === "sent"
              ? "Verification link sent. Check your inbox."
              : result.status === "pending"
                ? "Please wait before requesting another link. Check your inbox or try again later."
                : "Email delivery is temporarily unavailable. Try again later.",
          );
      } else {
        const clean = token.trim();
        const value = clean.includes("#token=")
          ? clean.split("#token=")[1]
          : clean;
        await api("/auth/email/verify", "POST", { token: value }, account.id);
        location.reload();
      }
    } catch (e) {
      setError(
        kind === "verify"
          ? "That verification link could not be confirmed. Check the code or request a new link."
          : message(e),
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <main className="entry">
      <div className="entryBox account-box">
        <div className="flex items-center justify-between gap-2">
          <Brand />
          <ThemeToggle />
        </div>
        <div className="account-kicker">02 / Confirm your email</div>
        <h1>Check your inbox.</h1>
        <p>
          Verify <strong>{account.email}</strong> to unlock your workspace. Open
          the verification email in this browser, or paste its link below.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void action("verify");
          }}
        >
          <label>
            Verification link or code
            <input
              value={token}
              onChange={(e) => setToken(e.target.value)}
              autoComplete="off"
              maxLength={1024}
              required
            />
          </label>
          <button className="btn" disabled={busy}>
            Verify email <ArrowRight size={17} />
          </button>
        </form>
        {status && <p role="status">{status}</p>}
        {error && <p role="alert">{error}</p>}
        <div className="flex justify-between gap-4 flex-wrap">
          <button
            className="link"
            disabled={busy}
            onClick={() => void action("resend")}
          >
            Resend email
          </button>
          <button
            className="link"
            disabled={busy}
            onClick={() => void action("logout")}
          >
            Sign out
          </button>
        </div>
      </div>
      <JourneyGuide stage="login" />
    </main>
  );
}
