"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { api, ApiError } from "@/lib/api";
import { Brand } from "@/components/brand";
import { ThemeToggle } from "@/components/theme";

export default function VerifyEmail() {
  const [token, setToken] = useState("");
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  useEffect(() => {
    const timer = setTimeout(() => {
      const value =
        new URLSearchParams(location.hash.slice(1)).get("token") ?? "";
      setToken(value);
      history.replaceState(history.state, "", location.pathname);
    }, 0);
    return () => clearTimeout(timer);
  }, []);
  async function confirm() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setFeedback("");
    try {
      await api("/auth/email/verify", "POST", { token });
      location.replace("/workspace");
    } catch (error) {
      setFeedback(
        error instanceof ApiError && error.status === 401
          ? "Sign in to the account that requested this email, then return here and try again."
          : "This link could not be verified. It may have expired, already been used, or belong to another account. Request a new link from your workspace.",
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
        <div className="account-kicker">Confirm your email</div>
        <h1>One last step.</h1>
        <p>
          Confirm email ownership to enter your CORTEX study workspace. This
          does not sign you into an account.
        </p>
        {feedback && <p role="alert">{feedback}</p>}
        {token ? (
          <button
            className="btn mt-6 w-full"
            disabled={busy}
            onClick={() => void confirm()}
          >
            {busy ? "Verifying…" : "Confirm email"} <ArrowRight size={17} />
          </button>
        ) : (
          <p className="account-notice">
            No verification link found. Open the full link from your email or
            request another link.
          </p>
        )}
        <Link
          className="link mt-4"
          href="/workspace"
          target="_blank"
          rel="noopener noreferrer"
        >
          Open workspace in a new tab
        </Link>
      </div>
    </main>
  );
}
