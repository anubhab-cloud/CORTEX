"use client";
import { FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme";
import { api, message, Models } from "@/lib/api";

export default function ResetPassword() {
  const [token, setToken] = useState("");
  const [ready, setReady] = useState(false);
  const [code, setCode] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState(false);
  const pending = useRef(false);
  useEffect(() => {
    const readLink = () => {
      const next = new URLSearchParams(location.hash.slice(1)).get("token");
      if (next) {
        setToken(next);
        setNotice(false);
        setFeedback("");
      }
      if (location.hash)
        history.replaceState(history.state, "", location.pathname);
      setReady(true);
    };
    const id = setTimeout(readLink, 0);
    window.addEventListener("hashchange", readLink);
    return () => {
      clearTimeout(id);
      window.removeEventListener("hashchange", readLink);
    };
  }, []);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const form = new FormData(event.currentTarget);
    if (token && form.get("password") !== form.get("confirm")) {
      setFeedback("The passwords do not match.");
      return;
    }
    pending.current = true;
    setBusy(true);
    setFeedback("");
    try {
      if (token) {
        const result = await api<Models["ResetResult"]>(
          "/auth/reset/confirm",
          "POST",
          {
            token,
            password: form.get("password"),
          },
        );
        if (result.status === "reset" && result.recovery_code) {
          setToken("");
          setCode(result.recovery_code);
        } else
          setFeedback(
            "This link is invalid, expired, or already used. Request a new one or use your recovery code.",
          );
      } else {
        await api<Models["ResetRequested"]>("/auth/reset/request", "POST", {
          email: form.get("email"),
        });
        setNotice(true);
      }
    } catch (e) {
      setFeedback(message(e));
    } finally {
      setBusy(false);
      pending.current = false;
    }
  }
  return (
    <main className="entry">
      <div className="entryBox account-box">
        <div className="flex items-center justify-between gap-2">
          <Brand />
          <ThemeToggle />
        </div>
        <div className="account-kicker">Account recovery</div>
        {code ? (
          <>
            <h1>Save your new recovery code</h1>
            <p>
              Your password has been reset and previous sessions have been
              revoked. Save this single-use code securely.
            </p>
            <code>{code}</code>
            <Link href="/workspace" className="btn">
              I saved my code
            </Link>
          </>
        ) : (
          <>
            <h1>{token ? "Choose your new password" : "Reset by email"}</h1>
            {!token && (
              <p>
                Password accounts with a previously verified email can receive a
                reset link. Otherwise, use your saved recovery code or Google
                sign-in.
              </p>
            )}
            {notice && !token ? (
              <p role="status">
                If this account is eligible, a reset link has been requested.
                Check your inbox and spam folder. Only the latest link will
                work.
              </p>
            ) : (
              ready && (
                <form onSubmit={submit}>
                  {token ? (
                    <>
                      <label>
                        New password
                        <input
                          type="password"
                          autoComplete="new-password"
                          name="password"
                          required
                          minLength={15}
                          maxLength={256}
                        />
                      </label>
                      <label>
                        Confirm password
                        <input
                          type="password"
                          autoComplete="new-password"
                          name="confirm"
                          required
                          minLength={15}
                          maxLength={256}
                        />
                      </label>
                    </>
                  ) : (
                    <label>
                      Email
                      <input
                        type="email"
                        autoComplete="username"
                        name="email"
                        required
                        maxLength={254}
                      />
                    </label>
                  )}
                  <button className="btn" disabled={busy}>
                    {busy
                      ? "Checking…"
                      : token
                        ? "Reset password"
                        : "Send reset link"}
                  </button>
                </form>
              )
            )}
            {feedback && <p role="alert">{feedback}</p>}
            <Link href="/workspace" className="link">
              Back to sign-in or recovery code
            </Link>
            {token && (
              <Link
                href="/reset-password"
                className="link"
                onClick={() => {
                  setToken("");
                  setFeedback("");
                }}
              >
                Request a new link
              </Link>
            )}
          </>
        )}
      </div>
    </main>
  );
}
