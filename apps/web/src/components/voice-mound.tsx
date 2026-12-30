"use client";

import { Mic, MicOff, AudioLines } from "lucide-react";
import "./voice-mound.css";

const rows = 11;
const cols = 35;
const glyphs = [".", ":", "+", "i", "x", "o", "O", "#"];
// Deterministic glyph field derived from microphone RMS, not an animated recording demo.
function hash(x: number, y: number) {
  return Math.abs(Math.sin(x * 19.7 + y * 37.2) * 10000) % 1;
}

export function VoiceMound({
  enabled,
  active,
  connecting,
  paused,
  volume,
  transcript,
}: {
  enabled: boolean;
  active: boolean;
  connecting: boolean;
  paused: boolean;
  volume: number;
  transcript: string;
}) {
  const listening = enabled && active && !paused;
  const level = listening ? Math.max(0, Math.min(1, volume * 4)) : 0;
  const status = !enabled
    ? "Voice unavailable"
    : connecting
      ? "Connecting"
      : paused
        ? "Microphone paused"
        : listening
          ? "Microphone on"
          : "Ready to connect";
  const Icon = listening ? AudioLines : paused || !enabled ? MicOff : Mic;
  return (
    <div className="voice-mound" data-listening={listening}>
      <div className="voice-mound-header">
        <span>
          <Icon size={16} aria-hidden="true" /> Voice input
        </span>
        <span className="voice-mound-state">
          <i aria-hidden="true" />
          {status}
        </span>
      </div>
      <div className="voice-mound-field" aria-hidden="true">
        {Array.from({ length: rows }, (_, y) => (
          <div className="voice-mound-row" key={y}>
            {Array.from({ length: cols }, (_, x) => {
              const dx = (x - (cols - 1) / 2) / (cols / 2);
              const envelope = Math.exp(-dx * dx * (4.2 - level * 1.8));
              const height = (1.4 + level * 7.8) * envelope;
              const density = Math.max(
                0,
                1 - Math.abs(rows - 1 - y) / Math.max(0.5, height),
              );
              const random = hash(x, y);
              const strength = Math.min(1, density * (0.7 + random * 0.6));
              return (
                <span
                  key={x}
                  style={{
                    opacity: strength > 0.06 ? 0.2 + strength * 0.8 : 0.055,
                  }}
                >
                  {
                    glyphs[
                      Math.min(glyphs.length - 1, Math.floor(strength * 7.8))
                    ]
                  }
                </span>
              );
            })}
          </div>
        ))}
      </div>
      <div className="voice-mound-transcript">
        <span>Live transcript</span>
        <p>
          {transcript ||
            (listening
              ? "Speak when you're ready…"
              : enabled
                ? "Start a voice session to see your speech here."
                : "Connect a voice provider to enable speech transcription.")}
        </p>
      </div>
      {listening && (
        <meter max={1} value={volume} aria-label="Microphone level" />
      )}
      <small>
        Microphone visualization reflects actual audio levels only when
        connected.
      </small>
    </div>
  );
}
