"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Volume2, VolumeX, Square } from "lucide-react";
import "./read-aloud.css";

// speechSynthesis is browser-global. Coordinate readers instead of letting one
// unmounted message cancel an unrelated reader or showing two "speaking" states.
let active: { stop: () => void } | null = null;

function useDeviceReader() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speaking, setSpeaking] = useState(false);
  const [error, setError] = useState("");
  const own = useRef<{ stop: () => void } | null>(null);
  const stop = useCallback(() => own.current?.stop(), []);
  useEffect(() => {
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) return;
    const synth = window.speechSynthesis;
    const update = () => {
      const list = synth.getVoices().filter((voice) => voice.localService);
      setVoices(list);
      if (!list.length) stop();
    };
    const hidden = () => {
      if (document.hidden) stop();
    };
    update();
    synth.addEventListener("voiceschanged", update);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      synth.removeEventListener("voiceschanged", update);
      document.removeEventListener("visibilitychange", hidden);
      stop();
    };
  }, [stop]);
  const read = useCallback((text: string, locale: string) => {
    const synth = window.speechSynthesis;
    if (
      !synth ||
      !window.SpeechSynthesisUtterance ||
      document.hidden ||
      !text.trim()
    )
      return;
    // Get current voices, not a stale list captured when a streamed turn began.
    const local = synth.getVoices().filter((voice) => voice.localService);
    const voice =
      local.find((v) =>
        v.lang.toLowerCase().startsWith(locale.split("-")[0].toLowerCase()),
      ) ?? local[0];
    if (!voice) {
      setError("No device voice available.");
      return;
    }
    active?.stop();
    setError("");
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 5000));
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.98;
    const reader = {
      stop() {
        finish();
        synth.cancel();
      },
    };
    function finish() {
      if (own.current !== reader) return;
      utterance.onend = null;
      utterance.onerror = null;
      own.current = null;
      if (active === reader) active = null;
      setSpeaking(false);
    }
    own.current = active = reader;
    utterance.onend = finish;
    utterance.onerror = () => {
      finish();
      setError("Device speech unavailable. You can still read the answer.");
    };
    try {
      setSpeaking(true);
      synth.speak(utterance);
    } catch {
      finish();
      setError("Device speech unavailable. You can still read the answer.");
    }
  }, []);
  return { available: voices.length > 0, speaking, read, stop, error };
}

export function ReadAloud({
  text,
  locale = "en-IN",
  compact = false,
}: {
  text: string;
  locale?: string;
  compact?: boolean;
}) {
  const reader = useDeviceReader();
  if (!reader.available) return null;
  return (
    <button
      type="button"
      className={compact ? "guide-read-aloud" : "read-aloud"}
      aria-label={reader.speaking ? "Stop reading answer" : "Read aloud"}
      onClick={() =>
        reader.speaking ? reader.stop() : reader.read(text, locale)
      }
      title={
        reader.error ||
        (reader.speaking ? "Stop reading" : "Read with a device voice")
      }
    >
      {reader.speaking ? <Square size={15} /> : <Volume2 size={16} />}
      {!compact && (
        <span>{reader.speaking ? "Stop reading" : "Read aloud"}</span>
      )}
    </button>
  );
}

/** Ephemeral consent and a per-turn ticket. Never reads historical messages.
 * A new scope, hidden tab, mute or abandoned turn invalidates pending speech.
 */
export function useSpeechReplies(scope: string) {
  const reader = useDeviceReader();
  const { read, stop } = reader;
  const [enabled, setEnabled] = useState(false);
  const consent = useRef(false);
  const revision = useRef(0);
  const reset = useCallback(() => {
    ++revision.current;
    consent.current = false;
    setEnabled(false);
    stop();
  }, [stop]);
  const invalidate = useCallback(() => {
    ++revision.current;
    consent.current = false;
    stop();
  }, [stop]);
  useEffect(() => {
    let alive = true;
    const hidden = () => {
      if (document.hidden) reset();
    };
    queueMicrotask(() => { if (alive) reset(); });
    document.addEventListener("visibilitychange", hidden);
    return () => {
      alive = false;
      invalidate();
      document.removeEventListener("visibilitychange", hidden);
    };
  }, [scope, reset, invalidate]);
  useEffect(() => {
    if (reader.available) return;
    let alive = true;
    queueMicrotask(() => { if (alive) reset(); });
    return () => { alive = false; };
  }, [reader.available, reset]);
  function toggle() {
    if (consent.current) reset();
    else if (reader.available) {
      ++revision.current;
      consent.current = true;
      setEnabled(true);
    }
  }
  function begin() {
    stop();
    const ticket = ++revision.current;
    return consent.current ? ticket : null;
  }
  function complete(ticket: number | null, answer: string, locale = "en-IN") {
    if (ticket === null || ticket !== revision.current || !consent.current)
      return;
    ++revision.current; // Handle each answer exactly once.
    read(answer, locale);
  }
  return { ...reader, enabled, toggle, begin, complete, reset };
}

export function SpeechRepliesControl({
  voice,
  compact = false,
}: {
  voice: ReturnType<typeof useSpeechReplies>;
  compact?: boolean;
}) {
  const label = voice.enabled ? "Spoken replies on" : voice.available ? "Speak next replies" : "No device voice";
  return (
    <div className={compact ? "speech-reply-controls speech-reply-compact" : "speech-reply-controls"}>
      <button
        type="button"
        className="speech-reply-toggle"
        aria-pressed={voice.enabled}
        aria-label={label}
        disabled={!voice.available}
        onClick={voice.toggle}
        title={
          voice.available
            ? "Use a device voice for newly sent questions only"
            : "This browser has no on-device speech voice"
        }
      >
        {voice.enabled ? (
          <Volume2 size={15} aria-hidden="true" />
        ) : (
          <VolumeX size={15} aria-hidden="true" />
        )}
        {!compact && <span>{label}</span>}
      </button>
      {voice.speaking && (
        <button
          type="button"
          className="speech-reply-stop"
          onClick={voice.stop}
          aria-label="Stop spoken reply"
        >
          <Square size={13} aria-hidden="true" /> {!compact && <span>Stop</span>}
        </button>
      )}
      {!!voice.error && <small role="status">{voice.error}</small>}
    </div>
  );
}
