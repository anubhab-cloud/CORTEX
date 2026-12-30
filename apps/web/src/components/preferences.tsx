"use client";
import { ThemeToggle } from "./theme";
import { useState } from "react";
import { Models, Profile } from "@/lib/api";
import { languages } from "./language";
import { Brand } from "./brand";
import { JourneyGuide } from "./journey-guide";
const steps = [
  "Personal preferences",
  "Academic details",
  "Study routine",
  "Review your workspace",
];
export function Preferences({
  cancel,
  initial,
  catalog,
  save,
  logout,
  busy,
  error,
}: {
  initial: Profile | null;
  cancel: () => void;
  catalog: Models["Catalog"];
  save: (p: Profile) => Promise<void>;
  logout: () => void;
  busy: boolean;
  error: string;
}) {
  const [step, setStep] = useState(0);
  const [p, set] = useState<Profile>(
    initial ?? {
      name: "",
      locale: "en",
      language: "en",
      university: "",
      degree: "",
      branch: "",
      semester: 1,
      subjects: ["AI101"],
      minutes: 30,
      style: "Examples first",
      goal: "",
      exams: [],
      show_activity: true,
    },
  );
  function field(
    key: "name" | "university" | "degree" | "branch" | "goal",
    label: string,
    placeholder: string,
  ) {
    return (
      <label>
        {label}
        <input
          required
          maxLength={100}
          pattern={".*\\S.*"}
          placeholder={placeholder}
          value={p[key]}
          onChange={(e) => set({ ...p, [key]: e.target.value })}
        />
      </label>
    );
  }
  function language(key: "locale" | "language", label: string) {
    return (
      <label>
        {label}
        <select
          value={p[key]}
          onChange={(e) => set({ ...p, [key]: e.target.value })}
        >
          {Object.entries(languages).map(([k, v]) => (
            <option value={k} key={k}>
              {v}
            </option>
          ))}
        </select>
      </label>
    );
  }
  const subjectNames = catalog.subjects
    .filter((s) => p.subjects.includes(s.id))
    .map((s) => s.title);
  return (
    <main className="entry">
      <div className="entryBox" style={{ width: "min(100%,590px)" }}>
        <div className="flex flex-wrap justify-between gap-2">
          <Brand />
          <ThemeToggle />
          <button className="link" onClick={logout}>
            Sign out
          </button>
        </div>
        <div className="flex gap-2 my-6">
          {steps.map((s, i) => (
            <span
              key={s}
              className="flex-1 h-1 rounded"
              style={{ background: i <= step ? "var(--teal)" : "var(--line)" }}
            />
          ))}
        </div>
        <div className="eyebrow">Step {step + 1} of 4</div>
        <h1 style={{ marginTop: 10, fontSize: 43 }}>{steps[step]}</h1>
        <form
          key={step}
          onSubmit={(e) => {
            e.preventDefault();
            if (step < 3) setStep(step + 1);
            else void save(p);
          }}
        >
          <div className="fields m-0!">
            {step === 0 && (
              <>
                {field("name", "Display name", "Study alias")}
                {language("locale", "Interface language")}
                {language("language", "Learning language")}
                <p>
                  Interface translations are previews. Lessons are in English
                  for now.
                </p>
              </>
            )}
            {step === 1 && (
              <>
                {field("university", "University", "Example Institute")}
                {field("degree", "Degree", "BEng")}
                {field("branch", "Branch", "Computing")}
                <label>
                  Semester
                  <input
                    type="number"
                    min={1}
                    max={12}
                    required
                    value={p.semester || ""}
                    onChange={(e) =>
                      set({ ...p, semester: Number(e.target.value) })
                    }
                  />
                </label>
                <fieldset>
                  <legend>Synthetic subjects · Select at least one</legend>
                  {catalog.subjects.map((s) => (
                    <label className="check" key={s.id}>
                      <input
                        type="checkbox"
                        checked={p.subjects.includes(s.id)}
                        onChange={(e) =>
                          set({
                            ...p,
                            subjects: e.target.checked
                              ? [...p.subjects, s.id]
                              : p.subjects.filter((id) => id !== s.id),
                          })
                        }
                      />
                      {s.title}
                    </label>
                  ))}
                </fieldset>
              </>
            )}
            {step === 2 && (
              <>
                <label>
                  Daily study target (minutes)
                  <input
                    type="number"
                    min={5}
                    max={1440}
                    required
                    value={p.minutes || ""}
                    onChange={(e) =>
                      set({ ...p, minutes: Number(e.target.value) })
                    }
                  />
                </label>
                <label>
                  Explanation style
                  <select
                    value={p.style}
                    onChange={(e) =>
                      set({ ...p, style: e.target.value as Profile["style"] })
                    }
                  >
                    <option>Examples first</option>
                    <option>Concepts first</option>
                  </select>
                </label>
                {field("goal", "Learning goal", "Compare search strategies")}
                <label>
                  Exam dates (optional)
                  <input
                    type="date"
                    value=""
                    onChange={(e) => {
                      const d = e.target.value;
                      if (d && p.exams.length < 12)
                        set({
                          ...p,
                          exams: Array.from(new Set([...p.exams, d])).sort(),
                        });
                    }}
                  />
                </label>
                {p.exams.map((d) => (
                  <button
                    key={d}
                    type="button"
                    className="link"
                    onClick={() =>
                      set({ ...p, exams: p.exams.filter((x) => x !== d) })
                    }
                  >
                    {d} · Remove
                  </button>
                ))}
                <label className="check">
                  <input
                    type="checkbox"
                    checked={p.show_activity}
                    onChange={(e) =>
                      set({ ...p, show_activity: e.target.checked })
                    }
                  />
                  Show my activity timeline on the dashboard
                </label>
              </>
            )}
            {step === 3 && (
              <>
                <h3>
                  {p.name} · Semester {p.semester}
                </h3>
                <p>
                  {p.university} · {p.degree} · {p.branch}
                </p>
                <p>{subjectNames.join(" · ")} (synthetic)</p>
                <p>
                  Interface · {languages[p.locale]}
                  <br />
                  Learning · {languages[p.language]} · {p.style}
                </p>
                <p>
                  {p.minutes} minutes daily · {p.goal}
                </p>
                <p>
                  Exams · {p.exams.join(", ") || "None added"}
                  <br />
                  Activity timeline · {p.show_activity ? "Visible" : "Hidden"}
                </p>
              </>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="flex flex-wrap justify-between gap-3">
            {step > 0 ? (
              <button
                type="button"
                className="link"
                onClick={() => setStep(step - 1)}
              >
                ← Back
              </button>
            ) : initial ? (
              <button type="button" className="link" onClick={cancel}>
                Cancel
              </button>
            ) : null}
            <button
              className="btn ml-auto"
              disabled={busy || !p.subjects.length}
            >
              {busy
                ? "Saving…"
                : step < 3
                  ? "Continue"
                  : initial
                    ? "Save changes"
                    : "Create workspace"}
            </button>
          </div>
        </form>
      </div>
      <JourneyGuide stage="onboarding" step={step} />
    </main>
  );
}
