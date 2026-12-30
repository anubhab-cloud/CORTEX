"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square, X } from "lucide-react";
import "./browser-dictation.css";

interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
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
  return ({ en: "en-IN", hi: "hi-IN", hinglish: "hi-IN", kn: "kn-IN", bn: "bn-IN" } as Record<string, string>)[locale ?? ""] ?? (locale && locale !== "auto" ? locale : undefined);
}

const errors: Record<string, string> = {
  "not-allowed": "Microphone permission denied. Allow it in your browser settings, or type instead.",
  "service-not-allowed": "Your browser blocked speech recognition. You can still type.",
  "audio-capture": "No microphone found. Check your audio settings.",
  "no-speech": "No speech detected. Try again.",
  network: "Browser speech service unavailable. Check your connection or type instead.",
  "language-not-supported": "This speech language is unavailable in your browser. Try another language.",
};

export function BrowserDictation({ onTranscript, locale, disabled = false, className = "" }: {
  onTranscript: (text: string) => void;
  locale?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [supported, support] = useState(false);
  const [consent, showConsent] = useState(false);
  const [listening, setListening] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [status, setStatus] = useState("");
  const current = useRef<Recognition | null>(null);
  const callback = useRef(onTranscript);
  const allowed = useRef(false);
  useEffect(() => { callback.current = onTranscript; }, [onTranscript]);

  function dispose() {
    const recognition = current.current;
    if (!recognition) return;
    current.current = null;
    recognition.onresult = null;
    recognition.onerror = null;
    recognition.onend = null;
    try { recognition.abort(); } catch {}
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
    try {
      const recognition = new NativeRecognition();
      recognition.lang = dictationLocale(locale) ?? navigator.language;
      recognition.continuous = true;
      recognition.interimResults = false;
      current.current = recognition;
      let transcript = "";
      recognition.onresult = (event) => {
        if (current.current !== recognition) return;
        transcript = Array.from(event.results)
          .filter(result => result.isFinal)
          .map(result => result[0].transcript.trim())
          .filter(Boolean).join(" ");
      };
      recognition.onerror = (event) => {
        if (current.current !== recognition) return;
        dispose();
        setListening(false);
        setStopping(false);
        setStatus(errors[event.error] ?? "Dictation stopped unexpectedly. Try again or type instead.");
      };
      recognition.onend = () => {
        if (current.current !== recognition) return;
        current.current = null;
        setListening(false);
        setStopping(false);
        if (transcript) {
          callback.current(transcript);
          setStatus("Added to your draft. Review it before sending.");
        } else {
          setStatus("No speech detected. Try again.");
        }
      };
      setListening(true);
      recognition.start();
    } catch {
      dispose();
      setListening(false);
      setStopping(false);
      setStatus("Could not start dictation. Check your microphone permission or type instead.");
    }
  }
  function cancel() {
    dispose();
    showConsent(false);
    setListening(false);
    setStopping(false);
    setStatus("Dictation cancelled. Your draft is unchanged.");
  }
  return (
    <div className={`browser-dictation ${className}`}>
      {listening ? (
        <div className="dictation-actions">
          <span className="dictation-listening" role="status">{stopping ? "Finishing…" : "Listening…"}</span>
          <button type="button" disabled={stopping} onClick={() => {
            const recognition = current.current;
            if (!recognition) return;
            setStopping(true);
            try { recognition.stop(); } catch { cancel(); }
          }}><Square size={13} /> Stop & add</button>
          <button type="button" aria-label="Cancel dictation" onClick={cancel}><X size={15} /></button>
        </div>
      ) : <button type="button" className="dictation-start" disabled={!supported || disabled}
        aria-label={supported ? "Dictate question" : "Microphone unavailable · Dictation unavailable"}
        onClick={() => allowed.current ? start() : showConsent(true)}>
        <Mic size={15} aria-hidden="true"/>{supported ? "Dictate" : "Dictation unavailable"}
      </button>}
      {consent && !disabled && <div className="dictation-consent">
        <p>Voice recognition uses your browser and may send audio to its speech provider. Avoid sensitive information. Your transcript stays editable and is not sent to CORTEX until you submit.</p>
        <div className="dictation-actions">
          <button type="button" onClick={() => { allowed.current = true; start(); }}>Allow & start</button>
          <button type="button" onClick={() => showConsent(false)}>Not now</button>
        </div>
      </div>}
      {!listening && status && <p role="status" className="dictation-status">{status}</p>}
    </div>
  );
}
