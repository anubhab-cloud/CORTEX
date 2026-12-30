"use client";

import { useEffect, useRef, useState } from "react";
import { Volume2, Square } from "lucide-react";

/** Opt-in reading using on-device voices only. Never transmits an answer to a TTS API. */
export function ReadAloud({
  text,
  locale = "en-IN",
  compact = false,
}: {
  text: string;
  locale?: string;
  compact?: boolean;
}) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const own = useRef<SpeechSynthesisUtterance | null>(null);
  useEffect(() => {
    if (typeof window.speechSynthesis === "undefined") return;
    const synth = window.speechSynthesis;
    const update = () =>
      setVoices(synth.getVoices().filter((voice) => voice.localService));
    update();
    synth.addEventListener("voiceschanged", update);
    return () => {
      synth.removeEventListener("voiceschanged", update);
      if (own.current) {
        own.current.onend = null;
        own.current.onerror = null;
        synth.cancel();
        own.current = null;
      }
    };
  }, []);
  function toggle() {
    const synth = window.speechSynthesis;
    if (own.current) {
      synth.cancel();
      own.current = null;
      setSpeaking(false);
      return;
    }
    const voice =
      voices.find((v) =>
        v.lang.toLowerCase().startsWith(locale.split("-")[0].toLowerCase()),
      ) ?? voices[0];
    if (!voice || !text.trim()) return;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 5000));
    own.current = utterance;
    utterance.voice = voice;
    utterance.lang = voice.lang;
    function done() {
      if (own.current === utterance) {
        own.current = null;
        setSpeaking(false);
      }
    }
    utterance.onend = done;
    utterance.onerror = done;
    setSpeaking(true);
    synth.speak(utterance);
  }
  if (!voices.length) return null;
  return (
    <button
      type="button"
      className={compact ? "guide-read-aloud" : "read-aloud"}
      aria-label={speaking ? "Stop reading answer" : "Read aloud"}
      onClick={toggle}
      title={speaking ? "Stop reading" : "Read with a device voice"}
    >
      {speaking ? <Square size={15} /> : <Volume2 size={16} />}
      {!compact && <span>{speaking ? "Stop reading" : "Read aloud"}</span>}
    </button>
  );
}
