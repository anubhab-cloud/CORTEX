"use client";

import { useId, useRef, useState, type PointerEvent } from "react";
import { motion, useReducedMotion } from "motion/react";
import "./feedback-slider.css";

// Original visual direction: ln-dev7's Feedback Slider, 21st.dev.
// The middle stop clears a rating; it never fabricates a stored neutral vote.
export type Rating = -1 | 1 | null;
const marks = [
  {
    value: -1,
    label: "Bad",
    accessible: "Not helpful",
    note: "BAD",
    background: "#fc7359",
    ink: "#790b02",
    textColor: "#650700",
    noteColor: "#8b1a09",
    track: "#fc5b3e",
    width: 56,
    height: 56,
    radius: 28,
    rotate: 180,
  },
  {
    value: null,
    label: "Not bad",
    accessible: "Unrated",
    note: "NOT BAD",
    background: "#dfa342",
    ink: "#482103",
    textColor: "#482103",
    noteColor: "#69400b",
    track: "#b07615",
    width: 100,
    height: 20,
    radius: 18,
    rotate: 180,
  },
  {
    value: 1,
    label: "Good",
    accessible: "Helpful",
    note: "GOOD",
    background: "#9fbe59",
    ink: "#0b2b03",
    textColor: "#0b2b03",
    noteColor: "#374c09",
    track: "#698b1b",
    width: 120,
    height: 120,
    radius: 60,
    rotate: 0,
  },
] as const;

function Smile({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 100 60" fill="none" aria-hidden="true">
      <path
        d="M10 30 Q50 70 90 30"
        stroke={color}
        strokeWidth="12"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function FeedbackSlider({
  value,
  onSave,
  demo = false,
}: {
  value: Rating;
  onSave: (value: Rating) => Promise<void>;
  demo?: boolean;
}) {
  const id = useId();
  const reduce = useReducedMotion();
  const lock = useRef(false);
  const pointer = useRef<number | null>(null);
  const [draft, setDraft] = useState<{ value: Rating } | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [notice, announce] = useState("");
  const shown = draft ? draft.value : value;
  const selected = marks.findIndex((item) => item.value === shown);
  const index = drag ?? selected;
  const mark = marks[index];
  const faceScale = demo ? 1 : 0.19;
  const transition = reduce
    ? { duration: 0 }
    : { type: "spring" as const, stiffness: 300, damping: 30 };

  async function select(next: Rating) {
    if (lock.current || next === value) return;
    lock.current = true;
    setDraft({ value: next });
    announce(demo ? "Preview only. Nothing saved." : "Saving…");
    try {
      await onSave(next);
      if (!demo) announce(next === null ? "Rating cleared." : "Rating saved.");
    } catch {
      announce("Couldn’t save. Choose again to retry.");
    } finally {
      setDraft(null);
      lock.current = false;
    }
  }
  function stopAt(event: PointerEvent<HTMLDivElement>) {
    const { left, width } = event.currentTarget.getBoundingClientRect();
    return Math.max(
      0,
      Math.min(
        2,
        Math.round(((event.clientX - left - 20) / Math.max(1, width - 40)) * 2),
      ),
    );
  }

  return (
    <motion.fieldset
      className={`answer-rating expressive-rating${demo ? " answer-rating--demo" : " answer-rating--compact"}`}
      initial={false}
      // Text and verdict tones maintain AA contrast even while the original
      // canvas palette animates between coral, amber, and lime.
      style={{ color: mark.textColor }}
      animate={{ backgroundColor: mark.background }}
      transition={transition}
    >
      <legend className="sr-only">How useful was this answer?</legend>
      <div className="answer-rating__stack">
        <div className="answer-rating__heading">
          {demo ? <>How useful was<br />this answer?</> : "How useful was this answer?"}
        </div>
        <div className="answer-rating__face" aria-hidden="true">
          <div className="answer-rating__eyes">
            {[0, 1].map((i) => (
              <motion.div
                key={i}
                initial={false}
                animate={{
                  width: mark.width * faceScale,
                  height: mark.height * faceScale,
                  borderRadius: mark.radius * faceScale,
                  backgroundColor: mark.ink,
                }}
                transition={transition}
              />
            ))}
          </div>
          <motion.div
            className="answer-rating__mouth"
            initial={false}
            animate={{ rotate: mark.rotate }}
            transition={transition}
          >
            <Smile color={mark.ink} />
          </motion.div>
        </div>
        <div className="answer-rating__verdict" aria-hidden="true">
          <motion.div
            className="answer-rating__slides"
            initial={false}
            animate={{ x: `${index * -100}%` }}
            transition={transition}
          >
            {marks.map((item) => (
              <span key={item.note} style={{ color: item.noteColor }}>
                {item.note}
              </span>
            ))}
          </motion.div>
        </div>
        <div className="answer-rating__rail">
          <div
            className="answer-rating__drag"
            aria-hidden="true"
            onPointerDown={(event) => {
              if (lock.current || !event.isPrimary || event.button !== 0)
                return;
              pointer.current = event.pointerId;
              event.currentTarget.setPointerCapture(event.pointerId);
              setDrag(stopAt(event));
            }}
            onPointerMove={(event) => {
              if (pointer.current === event.pointerId) setDrag(stopAt(event));
            }}
            onPointerUp={(event) => {
              if (pointer.current !== event.pointerId) return;
              pointer.current = null;
              setDrag(null);
              void select(marks[stopAt(event)].value);
            }}
            onPointerCancel={() => {
              pointer.current = null;
              setDrag(null);
            }}
            onLostPointerCapture={() => {
              pointer.current = null;
              setDrag(null);
            }}
          >
            <div className="answer-rating__line">
              <motion.div
                className="answer-rating__track"
                initial={false}
                animate={{ backgroundColor: mark.track }}
                transition={transition}
              />
              {marks.map((item, i) => (
                <motion.span
                  key={item.note}
                  className="answer-rating__dot"
                  initial={false}
                  style={{ left: `${i * 50}%` }}
                  animate={{ backgroundColor: mark.track }}
                  transition={transition}
                />
              ))}
              <motion.span
                className="answer-rating__thumb"
                initial={false}
                animate={{ left: `${index * 50}%`, backgroundColor: mark.ink }}
                transition={transition}
              >
                <motion.span
                  initial={false}
                  animate={{ rotate: mark.rotate }}
                  transition={transition}
                >
                  <Smile color={mark.background} />
                </motion.span>
              </motion.span>
            </div>
          </div>
          <div className="answer-rating__choices">
            {marks.map((item) => (
              <label
                className="answer-rating__option"
                key={item.note}
                data-active={shown === item.value}
              >
                <input
                  type="radio"
                  name={id}
                  value={item.value ?? "none"}
                  checked={shown === item.value}
                  aria-label={item.accessible}
                  aria-disabled={!!draft}
                  onChange={() => void select(item.value)}
                />
                <span>{item.label}</span>
                {item.value === null && !demo && <small>Clear rating</small>}
              </label>
            ))}
          </div>
        </div>
      </div>
      <span className="answer-rating__status" role="status">
        {notice ||
          (demo
            ? "Interactive demo · nothing saved"
            : value === null
              ? "No rating recorded."
              : "Your rating is saved.")}
      </span>
    </motion.fieldset>
  );
}

export function FeedbackSliderDemo() {
  const [value, setValue] = useState<Rating>(-1);
  return (
    <FeedbackSlider
      value={value}
      onSave={async (next) => setValue(next)}
      demo
    />
  );
}
