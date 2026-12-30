"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, X } from "lucide-react";
import { GlyphField } from "./voice-mound";
import "./browser-dictation.css";

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onspeechstart: (() => void) | null;
  onspeechend: (() => void) | null;
  onresult:
    | ((event: {
        results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
      }) => void)
    | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionConstructor = new () => Recognition;
function browserRecognition() {
  const browser = window as Window & {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

export function dictationLocale(locale?: string) {
  return (
    (
      {
        en: "en-IN",
        hi: "hi-IN",
        hinglish: "hi-IN",
        kn: "kn-IN",
        bn: "bn-IN",
      } as Record<string, string>
    )[locale ?? ""] ?? (locale && locale !== "auto" ? locale : undefined)
  );
}

const errors: Record<string, string> = {
  "not-allowed":
    "Microphone permission denied. Allow it in your browser settings, or type instead.",
  "service-not-allowed":
    "Your browser blocked speech recognition. You can still type.",
  "audio-capture": "No microphone found. Check your audio settings.",
  "no-speech": "No speech detected. Try again.",
  network:
    "Browser speech service unavailable. Check your connection or type instead.",
  "language-not-supported":
    "This speech language is unavailable in your browser. Try another language.",
};

export function BrowserDictation({
  onTranscript,
  locale,
  disabled = false,
  className = "",
  studio = false,
}: {
  onTranscript: (text: string) => void;
  locale?: string;
  disabled?: boolean;
  className?: string;
  studio?: boolean;
}) {
  const [supported, support] = useState(false);
  const [consent, showConsent] = useState(false);
  const [listening, setListening] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [started, setStarted] = useState(false);
  const [status, setStatus] = useState("");
  const [preview, setPreview] = useState({ confirmed: "", provisional: "" });
  const [speaking, setSpeaking] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const hasText = Boolean(preview.confirmed || preview.provisional);
  const previewLength = preview.confirmed.length + preview.provisional.length;
  const seconds = Math.min(90, elapsed);
  const timeLabel = `0${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  const current = useRef<Recognition | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callback = useRef(onTranscript);
  const allowed = useRef(false);
  const finalText = useRef("");
  useEffect(() => {
    callback.current = onTranscript;
  }, [onTranscript]);

  useEffect(() => {
    if (!started || stopping) return;
    const began = Date.now();
    const interval = setInterval(() => setElapsed(Math.floor((Date.now() - began) / 1000)), 250);
    return () => clearInterval(interval);
  }, [started, stopping]);

  function dispose() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const recognition = current.current;
    if (!recognition) return;
    current.current = null;
    recognition.onstart = null;
    recognition.onspeechstart = null;
    recognition.onspeechend = null;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    try {
      recognition.abort();
    } catch {}
  }
  useEffect(() => {
    queueMicrotask(() => support(Boolean(browserRecognition())));
    return dispose;
  }, []);
  useEffect(() => {
    if (disabled) {
      dispose();
      queueMicrotask(() => {
        setListening(false);
        setStopping(false);
        setStarted(false);
        showConsent(false);
      });
    }
  }, [disabled]);

  function start() {
    if (current.current || disabled) return;
    const NativeRecognition = browserRecognition();
    if (!NativeRecognition) {
      setStatus("Speech recognition is not supported by this browser.");
      return;
    }
    showConsent(false);
    setStatus("");
    setPreview({confirmed:"",provisional:""});
    setElapsed(0);
    setSpeaking(false);
    try {
      const recognition = new NativeRecognition();
      recognition.lang = dictationLocale(locale) ?? navigator.language;
      recognition.continuous = true;
      recognition.interimResults = true;
      current.current = recognition;
      let transcript = "";
      finalText.current = "";
      recognition.onstart = () => {
        if (current.current !== recognition) return;
        setStarted(true);
        if (timer.current) clearTimeout(timer.current);
        // A finite recording window avoids a forgotten, open microphone.
        timer.current = setTimeout(() => {
          if (current.current !== recognition) return;
          const saved = finalText.current;
          dispose();
          setListening(false);
          setStopping(false);
          setStarted(false);
          if (saved) { callback.current(saved); setStatus("Recording limit reached. Review the recognized draft."); }
          else setStatus("Recording limit reached. No speech was recognized.");
        }, 90000);
      };
      recognition.onspeechstart = () => {
        if (current.current === recognition) setSpeaking(true);
      };
      recognition.onspeechend = () => {
        if (current.current === recognition) setSpeaking(false);
      };
      recognition.onresult = (event) => {
        if (current.current !== recognition) return;
        transcript = Array.from(event.results)
          .filter((result) => result.isFinal)
          .map((result) => result[0].transcript.trim())
          .filter(Boolean)
          .join(" ");
        finalText.current = transcript;
        const provisional = Array.from(event.results)
          .filter((result) => !result.isFinal)
          .map((result) => result[0].transcript.trim())
          .filter(Boolean).join(" ");
        setPreview({ confirmed: transcript.slice(0, 2000), provisional: provisional.slice(0, 1200) });
      };
      recognition.onerror = (event) => {
        if (current.current !== recognition) return;
        dispose();
        setListening(false);
        setStopping(false);
        setStarted(false);
        setStatus(
          errors[event.error] ??
            "Dictation stopped unexpectedly. Try again or type instead.",
        );
      };
      recognition.onend = () => {
        if (current.current !== recognition) return;
        current.current = null;
        if (timer.current) clearTimeout(timer.current);
        timer.current = null;
        setListening(false);
        setStopping(false);
        setStarted(false);
        if (transcript) {
          callback.current(transcript);
          setStatus("Added to your draft. Review it before sending.");
        } else {
          setStatus("No speech detected. Try again.");
        }
      };
      setStarted(false);
      setListening(true);
      timer.current = setTimeout(() => {
        if (current.current !== recognition) return;
        dispose();
        setListening(false);
        setStopping(false);
        setStarted(false);
        setStatus(
          "Microphone did not start. Check browser permissions or use the text input.",
        );
      }, 20000);
      recognition.start();
    } catch {
      dispose();
      setListening(false);
      setStopping(false);
      setStarted(false);
      setStatus(
        "Could not start dictation. Check your microphone permission or type instead.",
      );
    }
  }
  function cancel() {
    dispose();
    showConsent(false);
    setListening(false);
    setStopping(false);
    setStarted(false);
    setPreview({ confirmed:"", provisional:"" });
    setSpeaking(false);
    setStatus("Dictation cancelled. Your draft is unchanged.");
  }
  return (
    <div className={`browser-dictation ${studio ? "dictation-studio" : "dictation-compact"} ${className}`}
      data-phase={listening ? stopping ? "finishing" : started ? "listening" : "starting" : "idle"}>
      {listening ? (
        <div className="dictation-capture">
          <div className="dictation-capture-header">
            <span className="dictation-indicator" aria-hidden="true"><Mic size={18}/></span>
            <span className="dictation-listening" role="status">
            {stopping
              ? "Finishing…"
              : started
                ? "Listening…"
                : "Starting microphone…"}
            </span>
            {started && <time className="dictation-elapsed" aria-label="Elapsed dictation time">{timeLabel}</time>}
          </div>
          {started && !stopping && (
            <div className="dictation-progress">
              <progress max={90} value={seconds} aria-label="90 second recording limit" />
              {studio && <small>90 sec max</small>}
            </div>
          )}
          {started && (
            <div className="dictation-preview" role="region" aria-label="Recognition preview">
              <div className="dictation-preview-heading">
                <span>Speech preview</span>
                <span>{speaking ? "Speech detected" : "Awaiting speech"}</span>
              </div>
              <GlyphField compact={!studio} level={Math.min(1, previewLength / 120)} />
              <p className="dictation-preview-text">
                {hasText ? <>{preview.confirmed}{preview.provisional && <em> {preview.provisional}</em>}</> : "Words appear here as your browser recognizes them."}
              </p>
              <small>Text-driven visualization · italic text is interim and not saved.</small>
            </div>
          )}
          <div className="dictation-actions">
          <button
            type="button"
            className="dictation-stop"
            disabled={stopping || !started}
            onClick={() => {
              const recognition = current.current;
              if (!recognition) return;
              setStopping(true);
              if (timer.current) clearTimeout(timer.current);
              timer.current = setTimeout(() => {
                if (current.current !== recognition) return;
                const saved = finalText.current;
                dispose();
                setListening(false);
                setStopping(false);
                setStarted(false);
                if (saved) {
                  callback.current(saved);
                  setStatus("Added recognized text. Review it before sending.");
                } else
                  setStatus(
                    "The browser did not finish dictation. Try again or type instead.",
                  );
              }, 8000);
              try {
                recognition.stop();
              } catch {
                cancel();
              }
            }}
          >
            <Square size={13} /> Stop & add
          </button>
          <button type="button" aria-label="Cancel dictation" onClick={cancel}>
            <X size={15} /> {studio && "Cancel"}
          </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="dictation-start"
          disabled={!supported || disabled}
          aria-label={
            studio
              ? undefined
              : supported
                ? "Dictate question"
                : "Microphone unavailable · Dictation unavailable"
          }
          onClick={() => (allowed.current ? start() : showConsent(true))}
        >
          <span className="dictation-start-icon"><Mic size={studio ? 27 : 18} aria-hidden="true" /></span>
          <span className="dictation-start-copy">
            <strong>{supported ? studio ? "Start dictation" : "Dictate" : "Dictation unavailable"}</strong>
            {studio && <small>{supported ? "Capture your question, then review the text." : "Use keyboard voice typing or enter text."}</small>}
          </span>
          {studio && supported && <span className="dictation-start-arrow" aria-hidden="true">↗</span>}
        </button>
      )}
      {consent && !disabled && (
        <div className="dictation-consent"><strong>Use your microphone?</strong>
          <p>
            Voice recognition uses your browser and may send audio to its speech
            provider. Avoid sensitive information. Review the editable
            transcript before choosing to send; nothing is auto-sent.
          </p>
          <div className="dictation-actions">
            <button
              type="button"
              onClick={() => {
                allowed.current = true;
                start();
              }}
            >
              Allow & start
            </button>
            <button type="button" onClick={() => showConsent(false)}>
              Not now
            </button>
          </div>
        </div>
      )}
      {!listening && status && (
        <p role="status" className="dictation-status">
          {status}
        </p>
      )}
      {!supported && (
        <p className="dictation-status">
          Use your device keyboard voice typing if available, or type your
          question.
        </p>
      )}
    </div>
  );
}
