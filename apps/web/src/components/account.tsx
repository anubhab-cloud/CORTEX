"use client";
import { FormEvent, useState } from "react";
import { ArrowRight, KeyRound } from "lucide-react";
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
    [code, setCode] = useState("");
  const titles = {
    register: "Create account",
    login: "Sign in",
    recover: "Reset password",
  };
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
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
      setBusy(false);
    }
  }
  return (
    <main className="entry">
      <div className="entryBox">
        <div className="flex items-center justify-between gap-2"><Brand /><ThemeToggle /></div>
        {code ? (
          <>
            <KeyRound className="mt-10" />
            <h1>Save your recovery code</h1>
            <p>
              Keep this single-use code in your password manager. You’ll need it
              to reset your password. It won’t appear again.
            </p>
            <code>{code}</code>
            <button className="btn" onClick={() => location.reload()}>
              I saved my code <ArrowRight size={17} />
            </button>
          </>
        ) : (
          <>
            <h1>{mode === "register" ? "Start learning." : titles[mode]}</h1>
            <p>
              {expired
                ? "Your session ended. Sign in to continue."
                : "Local study workspace · Use a synthetic email and a unique test password."}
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
              <label>
                {mode === "recover" ? "New password" : "Password"}
                <input
                  name="password"
                  type="password"
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  required
                  minLength={15}
                  maxLength={256}
                  placeholder="At least 15 characters"
                />
              </label>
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
