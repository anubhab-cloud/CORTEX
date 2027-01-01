"use client";
import { FormEvent, useEffect, useRef, useState } from "react";
import { ArrowRight, ArrowLeft, KeyRound, Eye, EyeOff, Copy, Check, BookOpen, NotebookPen, GraduationCap, ShieldCheck, AlertCircle } from "lucide-react";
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
      <header className="account-entry-bar">
        <Brand />
        <div className="account-entry-actions">
          <Link href="/" className="account-home"><ArrowLeft size={15} aria-hidden="true" /> Home</Link>
          <ThemeToggle />
        </div>
      </header>
      <div className="account-entry-layout">
        <aside className="account-editorial">
          <div className="account-editorial-label">
            <span aria-hidden="true" /> Your personal study desk
          </div>
          <h2>
            {code ? <>Keep your<br /> desk <em>safe.</em></> : mode === "login" ? <>Your seat’s<br /> still <em>warm.</em></> : mode === "recover" ? <>Back to<br /> <em>studying.</em></> : <>Make room<br /> to <em>learn.</em></>}
          </h2>
          <p className="account-editorial-copy">
            One place for your course notes, guided practice, and the work you want to remember.
          </p>
          <ul className="account-editorial-tools">
            <li><BookOpen size={21} aria-hidden="true"/><span>Learn with your own material</span></li>
            <li><NotebookPen size={21} aria-hidden="true"/><span>Turn notes into a study plan</span></li>
            <li><GraduationCap size={21} aria-hidden="true"/><span>Prepare for the next exam</span></li>
          </ul>
          <div className="account-editorial-note">
            <div className="account-note-heading"><ShieldCheck size={20} aria-hidden="true"/> A little housekeeping.</div>
            <p>Keep your password unique and save your recovery code somewhere safe.</p>
          </div>
        </aside>
        <section className="entryBox account-box account-ticket" aria-labelledby="account-ticket-heading">
          <div className="account-ticket-top">
            <span className="account-ticket-tag">CORTEX / {code ? "Recovery" : mode === "register" ? "New desk" : mode === "recover" ? "Account recovery" : "Student access"}</span>
            <span aria-hidden="true" className="account-ticket-slot"/>
          </div>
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
            <p>
              {expired && mode === "login"
                ? "Your session ended. Sign in to continue."
                : mode === "register"
                  ? !options
                    ? "Create an account to save your study progress."
                    : options.email_verification
                      ? "Verify your email, then choose your study preferences."
                      : "Create your account, then choose your study preferences."
                  : mode === "recover"
                    ? "Use your saved recovery code to reset your password."
                    : "Return to your lessons, notes and study history."}
            </p>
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
                  <GoogleMark /> Continue with Google
                </button>
                {!options && (
                  <div className="oauth-note" role="status">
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
              {error && <p role="alert"><AlertCircle size={16} aria-hidden="true"/>{error}</p>}
              <button className="btn" disabled={busy}>
                {busy ? "Checking…" : titles[mode]} <ArrowRight size={17} />
              </button>
            </form>
            {options?.email_reset && (
              <Link href="/reset-password" className="link">
                Reset by email
              </Link>
            )}
            <div className="account-ticket-footer">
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
        </section>
      </div>
      <JourneyGuide stage={code ? "recovery-code" : mode} />
    </main>
  );
}

function GoogleMark() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
    >
      <path
        fill="#4285F4"
        d="M43.6 24.5c0-1.4-.1-2.9-.4-4.3H24v8.1h11a9.4 9.4 0 0 1-4.1 6.2v5.2h6.7c3.9-3.6 6-8.8 6-15.2Z"
      />
      <path
        fill="#34A853"
        d="M24 44c5.5 0 10.2-1.8 13.6-4.3l-6.7-5.2c-1.9 1.3-4.2 2-6.9 2-5.3 0-9.8-3.6-11.4-8.4H5.7v5.4A20 20 0 0 0 24 44Z"
      />
      <path
        fill="#FBBC05"
        d="M12.6 28.1a12 12 0 0 1 0-8.2v-5.4H5.7a20 20 0 0 0 0 19l6.9-5.4Z"
      />
      <path
        fill="#EA4335"
        d="M24 11.5c3 0 5.7 1 7.8 3.1l5.9-5.9A19.2 19.2 0 0 0 24 4 20 20 0 0 0 5.7 14.5l6.9 5.4A12 12 0 0 1 24 11.5Z"
      />
    </svg>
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
