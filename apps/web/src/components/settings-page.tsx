"use client";

import { useEffect, useState } from "react";
import { ArrowUpRight, Check, LogOut, Trash2 } from "lucide-react";
import { api, message, Models, Profile } from "@/lib/api";
import { useStudent } from "./student";
import { PaymentTrial } from "./payment-trial";
import { languages } from "./language";
import { useSnowBackground } from "./theme";
import { ProfilePhotoControls } from "./profile-avatar";
import "./settings-page.css";

export function SettingsPage() {
  const { profile, account, run, busy, logout, edit } = useStudent();
  const [draft, setDraft] = useState<Profile>(profile);
  const { snowy, toggle: toggleSnow } = useSnowBackground();
  const dirty = JSON.stringify(draft) !== JSON.stringify(profile);
  const patch = <K extends keyof Profile>(key: K, value: Profile[K]) =>
    setDraft((prev) => ({ ...prev, [key]: value }));
  const save = async () => {
    if (!dirty || busy) return;
    // Same authenticated profile endpoint and validation as the preference wizard.
    await run<Profile>("/profile", "PUT", draft);
  };
  function language(key: "locale" | "language", label: string) {
    return (
      <label className="settings-field">
        <span>{label}</span>
        <select
          value={draft[key]}
          onChange={(e) => patch(key, e.target.value as Profile[typeof key])}
        >
          {Object.entries(languages).map(([value, title]) => (
            <option value={value} key={value}>
              {title}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <div className="content settings-desk">
      <h1>This seat’s yours.</h1>
      <form
        className="settings-sheet"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="settings-top-grid">
          <section className="settings-id-card" aria-label="Student ID">
            <div className="settings-id-slot" aria-hidden="true" />
            <span className="settings-id-label">
              {account.role === "admin" ? "ADMIN ID" : "STUDENT ID"}
            </span>
            <ProfilePhotoControls
              account={account.id}
              name={draft.name.trim() || profile.name}
              studentLine={`${profile.university} · ${profile.degree}, Semester ${profile.semester}`}
            />
          </section>
          <div className="settings-top-right">
            <section
              className="settings-paper settings-study"
              aria-label="Your study style"
            >
              <div className="settings-study-heading">
                <h2>Your study style</h2>{" "}
                <button
                  className="settings-text-action"
                  type="button"
                  title="Manage university, subjects, exam dates, and study goals"
                  onClick={() => {
                    if (
                      !dirty ||
                      confirm(
                        "Discard unsaved settings changes and open all preferences?",
                      )
                    )
                      edit();
                  }}
                >
                  Edit preferences <ArrowUpRight size={15} />
                </button>
              </div>
              <label className="settings-field">
                <span>Call me</span>
                <input
                  aria-label="Call me"
                  required
                  pattern={".*\\S.*"}
                  maxLength={100}
                  value={draft.name}
                  onChange={(e) => patch("name", e.target.value)}
                />
              </label>
              <div className="settings-target">
                <label className="settings-goal-label">
                  <span>Daily goal:</span>
                  <input
                    aria-label="Minutes per day"
                    type="number"
                    min={5}
                    max={1440}
                    required
                    value={draft.minutes || ""}
                    onChange={(e) => patch("minutes", Number(e.target.value))}
                  />
                  <strong>minutes</strong>
                </label>
                <input
                  aria-label="Daily study target"
                  type="range"
                  min={5}
                  max={draft.minutes > 180 ? 1440 : 180}
                  step={1}
                  value={draft.minutes}
                  onChange={(e) => patch("minutes", Number(e.target.value))}
                />
              </div>
              <button
                type="button"
                className="settings-pill settings-wide"
                aria-pressed={draft.style === "Examples first"}
                onClick={() =>
                  patch(
                    "style",
                    draft.style === "Examples first"
                      ? "Concepts first"
                      : "Examples first",
                  )
                }
              >
                Examples first:{" "}
                {draft.style === "Examples first" ? "On" : "Off"}
              </button>
            </section>
            <section
              className="settings-paper settings-signout"
              aria-label="Heading out"
            >
              <h2>Heading out?</h2>
              <p>Keep your recovery code safe before you go.</p>
              <div className="settings-tear">
                <button
                  type="button"
                  className="settings-pill settings-wide"
                  aria-label="Sign out"
                  disabled={busy}
                  onClick={() => {
                    if (
                      !dirty ||
                      confirm(
                        "Sign out without saving these preference changes?",
                      )
                    )
                      logout();
                  }}
                >
                  <LogOut size={17} /> Tear off and sign out
                </button>
              </div>
            </section>
          </div>
        </div>
        <div className="settings-bottom-grid">
          <section
            className="settings-paper settings-language"
            aria-label="Speak my language"
          >
            <h2>Speak my language</h2>
            {language("locale", "App language")}
            {language("language", "Learning language")}
          </section>
          <section
            className="settings-paper settings-security"
            aria-label="Lock the locker"
          >
            <h2>Lock the locker</h2>
            <details>
              <summary className="settings-pill settings-wide">
                Change password
              </summary>
              <p className="settings-small">
                For email/password accounts: sign out, select Reset password on
                the sign-in screen, then use your saved recovery code or
                verified email recovery if enabled.
              </p>
            </details>
            <details>
              <summary className="settings-pill settings-wide">
                Get a new recovery code
              </summary>
              <p className="settings-small">
                Completing password recovery issues a new single-use recovery
                code and replaces the old one. Save the new code privately.
                There is no standalone code regeneration option here.
              </p>
            </details>
            <p className="settings-small">
              A new recovery code replaces the old one after password recovery.
            </p>
            <EmailRecoverySettings account={account} />
          </section>
          <section
            className="settings-paper settings-footprints"
            aria-label="My footprints"
          >
            <h2>My footprints</h2>
            <button
              type="button"
              className="settings-pill settings-wide"
              aria-pressed={draft.show_activity}
              onClick={() => patch("show_activity", !draft.show_activity)}
            >
              Activity timeline: {draft.show_activity ? "Shown" : "Hidden"}
            </button>
            <p>Hiding it keeps the records.</p>
            <button
              type="button"
              className="settings-pill settings-wide"
              aria-pressed={snowy}
              onClick={toggleSnow}
            >
              Snow effect: {snowy ? "On" : "Off"}
            </button>
            <p className="settings-small">
              Snow changes immediately on this browser. Personal notes belong to
              your account; remove them inside each lesson.
            </p>
          </section>
        </div>
        <div className="settings-sheet-footer">
          <div className="settings-delete-unavailable">
            <button
              type="button"
              disabled
              aria-label="Delete account (unavailable)"
              className="settings-pill settings-delete"
            >
              <Trash2 size={17} aria-hidden="true" /> Delete account
            </button>
            <span className="settings-footer-note">
              Account deletion is not available here.
            </span>
          </div>
          <button
            type="submit"
            className="settings-pill settings-save"
            disabled={!dirty || busy}
          >
            <Check size={17} /> {busy ? "Saving…" : "Save changes"}
          </button>
        </div>
      </form>
      {account.role === "admin" && (
        <section
          className="settings-admin-panel"
          aria-label="Admin test checkout"
        >
          <PaymentTrial accountId={account.id} />
        </section>
      )}
    </div>
  );
}

function EmailRecoverySettings({ account }: { account: Models["Account"] }) {
  const [enabled, setEnabled] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void api<Models["AuthOptions"]>("/auth/options")
      .then((value) => setEnabled(Boolean(value.email_reset)))
      .catch(() => {});
  }, []);
  if (!enabled) return null;
  if (account.email_verified)
    return (
      <p>
        Email ownership verified. Password accounts can request a reset link at
        sign-in.
      </p>
    );
  return (
    <>
      <p>
        Verify your email now to allow secure password recovery later. This is
        optional and does not block study tools.
      </p>
      <button
        type="button"
        className="settings-pill"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setStatus("");
          try {
            const result = await api<Models["VerificationDelivery"]>(
              "/auth/email/resend",
              "POST",
              undefined,
              account.id,
            );
            setStatus(
              result.status === "sent"
                ? "Verification link sent. Check your inbox."
                : result.status === "verified"
                  ? "Email verified. Refresh to see the updated status."
                  : result.status === "pending"
                    ? "Please wait before requesting another link."
                    : "Email service unavailable; try again later.",
            );
          } catch (e) {
            setStatus(message(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        Verify email for recovery
      </button>
      {status && <p role="status">{status}</p>}
    </>
  );
}
