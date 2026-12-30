"use client";

import { Mic, MicOff, AudioLines } from "lucide-react";
import "./voice-mound.css";

const glyphs = [".", ":", "+", "i", "x", "o", "O", "#"];
// Deterministic glyph field derived from microphone RMS, not an animated recording demo.
function hash(x: number, y: number) {
  return Math.abs(Math.sin(x * 19.7 + y * 37.2) * 10000) % 1;
}

export function GlyphField({
  level = 0,
  compact = false,
}: {
  level?: number;
  compact?: boolean;
}) {
  const rows = compact ? 7 : 11;
  const cols = compact ? 25 : 35;
  const intensity = Math.min(1, Math.max(0, level));
  return (
    <div
      className={"voice-mound-field" + (compact ? " glyph-field-compact" : "")}
      aria-hidden="true"
    >
      {Array.from({ length: rows }, (_, y) => (
        <div
          className="voice-mound-row"
          key={y}
          style={{ gridTemplateColumns: "repeat(" + cols + ", minmax(0,1fr))" }}
        >
          {Array.from({ length: cols }, (_, x) => {
            const dx = (x - (cols - 1) / 2) / (cols / 2);
            const envelope = Math.exp(-dx * dx * (4.2 - intensity * 1.8));
            const height =
              (compact ? 2.5 + intensity * 3.5 : 3.2 + intensity * 6.8) *
              envelope;
            const distance = rows - 1 - y;
            const density =
              distance <= height
                ? Math.max(0, (1 - distance / Math.max(0.5, height)) * envelope)
                : 0;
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
  );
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
          <Icon size={16} aria-hidden="true" /> Glyph voice input
        </span>
        <span className="voice-mound-state">
          <i aria-hidden="true" />
          {status}
        </span>
      </div>
      <GlyphField level={level} />
      <div className="voice-mound-transcript">
        <span>Live transcript</span>
        <p>
          {transcript ||
            (listening
              ? "Speak when you're ready…"
              : enabled
                ? "Start a voice session to see your speech here."
                : "Two-way voice is not configured. Use browser dictation above.")}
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
