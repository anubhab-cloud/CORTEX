"use client";

import { useId, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import "./feedback-slider.css";

// Adapted from ln-dev7's Feedback Slider on 21st.dev. The center clears a vote;
// it is not a fabricated third rating in the existing run-level feedback store.
export type Rating = -1 | 1 | null;
const marks = [
  {
    value: -1,
    label: "Not helpful",
    tone: "coral",
    mouth: "M8 20 Q15 12 22 20",
    eyes: 2.8,
  },
  {
    value: null,
    label: "Unrated",
    tone: "amber",
    mouth: "M8 18 Q15 18 22 18",
    eyes: 1.25,
  },
  {
    value: 1,
    label: "Helpful",
    tone: "leaf",
    mouth: "M8 16 Q15 25 22 16",
    eyes: 3.15,
  },
] as const;

export function FeedbackSlider({
  value,
  onSave,
}: {
  value: Rating;
  onSave: (value: Rating) => Promise<void>;
}) {
  const id = useId();
  const reduced = useReducedMotion();
  const lock = useRef(false);
  const [draft, setDraft] = useState<{ value: Rating } | null>(null);
  const [notice, announce] = useState("");
  const shown = draft ? draft.value : value;
  const index = marks.findIndex((item) => item.value === shown);
  const mark = marks[index];
  const transition = reduced
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 330, damping: 29 };
  async function select(next: Rating) {
    if (lock.current || next === value) return;
    lock.current = true;
    setDraft({ value: next });
    announce("Saving…");
    try {
      await onSave(next);
      announce(next === null ? "Rating cleared." : "Rating saved.");
    } catch {
      announce("Couldn’t save. Choose again to retry.");
    } finally {
      setDraft(null);
      lock.current = false;
    }
  }
  return (
    <fieldset className="answer-rating" data-tone={mark.tone}>
      <legend className="sr-only">How useful was this answer?</legend>
      <div className="answer-rating__header">
        <span>How useful was this answer?</span>
        <span className="answer-rating__status" role="status">
          {notice}
        </span>
      </div>
      <div className="answer-rating__rail">
        <div className="answer-rating__line" aria-hidden="true">
          <motion.span
            className="answer-rating__thumb"
            initial={false}
            animate={{ left: index * 50 + "%" }}
            transition={transition}
          >
            <svg viewBox="0 0 30 30" fill="none">
              {[10, 20].map((x) => (
                <motion.ellipse
                  key={x}
                  cx={x}
                  cy="10.5"
                  rx="2.7"
                  initial={false}
                  animate={{ ry: mark.eyes }}
                  transition={transition}
                  fill="currentColor"
                />
              ))}
              <motion.path
                initial={false}
                animate={{ d: mark.mouth }}
                transition={transition}
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth="2.4"
              />
            </svg>
          </motion.span>
        </div>
        {marks.map((item, i) => (
          <label key={item.tone} className="answer-rating__option">
            <input
              type="radio"
              name={id}
              value={item.value ?? "none"}
              checked={shown === item.value}
              aria-disabled={!!draft}
              onChange={() => void select(item.value)}
            />
            <span className="answer-rating__dot" aria-hidden="true" />
            <span className="answer-rating__label" data-active={i === index}>
              {item.label}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
