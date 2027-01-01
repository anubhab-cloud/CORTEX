"use client";
import { AudioWaveform as HeadingIcon } from "lucide-react";
import { WorkspaceHeading } from "./workspace-heading";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, message, Models } from "@/lib/api";
import { Documents } from "./documents";
import { VisualStudio } from "./visual";
import { AssistantDraftLink } from "./assistant";
import { useStudent } from "./student";
import { VoiceMound, GlyphField } from "./voice-mound";
import { StudyArt } from "./study-art";
import { BrowserDictation } from "./browser-dictation";
import "./exam-live-board.css";
type Language = Models["Consent"]["language"];
type LiveMessage = {
  setupComplete?: object;
  goAway?: object;
  serverContent?: {
    interrupted?: boolean;
    turnComplete?: boolean;
    inputTranscription?: { text?: string };
    outputTranscription?: { text?: string };
    modelTurn?: {
      parts: { inlineData?: { data: string; mimeType: string } }[];
    };
  };
};
type Connection = {
  socket?: WebSocket;
  stream?: MediaStream;
  ctx?: AudioContext;
  id?: string;
  sources: Set<AudioBufferSourceNode>;
  cursor: number;
  timer?: ReturnType<typeof setTimeout>;
  ready: boolean;
  paused: boolean;
};

export function LiveStudio() {
  const { account, dashboard, profile } = useStudent();
  const [enabled, configure] = useState(false),
    [statusError, setStatusError] = useState(""),
    [consent, approve] = useState(false);
  const [language, setLanguage] = useState<Language>(
    (
      {
        hi: "Hindi",
        kn: "Kannada",
        bn: "Bengali",
        hinglish: "Hinglish",
        en: "English",
      } as const
    )[profile.language] ?? "English",
  );
  const [state, show] = useState("Disconnected"),
    [phase, phaseTo] = useState<"idle" | "opening" | "ready">("idle");
  const [paused, pause] = useState(false),
    [volume, setVolume] = useState(0),
    [muted, mute] = useState(false);
  const [input, userText] = useState(""),
    [output, tutorText] = useState(""),
    [browserDraft, setBrowserDraft] = useState("");
  const connection = useRef<Connection | null>(null),
    silenced = useRef(false);
  const end = useCallback(
    (label?: string) => {
      const c = connection.current;
      connection.current = null;
      if (c) {
        clearTimeout(c.timer);
        c.socket?.close();
        c.stream?.getTracks().forEach((t) => t.stop());
        c.sources.forEach((s) => s.stop());
        void c.ctx?.close();
        if (c.id)
          void api(
            "/live/" + c.id + "/end",
            "POST",
            undefined,
            account.id,
          ).catch(() => undefined);
      }
      if (label) {
        show(label);
        phaseTo("idle");
        pause(false);
        setVolume(0);
      }
    },
    [account.id],
  );
  useEffect(() => {
    let active = true;
    api<Models["LiveStatus"]>("/live/status", "GET", undefined, account.id)
      .then((r) => {
        if (active) {
          configure(r.ready);
          setStatusError("");
        }
      })
      .catch((e) => {
        if (active) {
          configure(false);
          setStatusError(message(e));
        }
      });
    return () => {
      active = false;
      end();
    };
  }, [account.id, end]);
  async function connect() {
    if (connection.current || !consent || !enabled) return;
    const current: Connection = {
      sources: new Set(),
      cursor: 0,
      ready: false,
      paused: false,
    };
    connection.current = current;
    show("Requesting microphone permission");
    phaseTo("opening");
    try {
      const media = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1 },
      });
      if (connection.current !== current) {
        media.getTracks().forEach((t) => t.stop());
        return;
      }
      current.stream = media;
      media.getTracks().forEach((t) => {
        t.onended = () => {
          if (connection.current === current) end("Microphone disconnected");
        };
        t.enabled = false;
      });
      const ctx = new AudioContext();
      current.ctx = ctx;
      await ctx.resume();
      await ctx.audioWorklet.addModule("/cortex-pcm.js");
      if (connection.current !== current) return;
      const session = await api<Models["LiveSession"]>(
        "/live/session",
        "POST",
        { microphone: true, language, topic: dashboard.last_topic },
        account.id,
      );
      if (connection.current !== current) {
        void api(
          "/live/" + session.id + "/end",
          "POST",
          undefined,
          account.id,
        ).catch(() => undefined);
        return;
      }
      current.id = session.id;
      show("Connecting to Gemini Live");
      const socket = new WebSocket(
        "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=" +
          encodeURIComponent(session.token),
      );
      current.socket = socket;
      current.timer = setTimeout(
        () => {
          if (connection.current === current) end("Session time limit reached");
        },
        Math.max(0, Date.parse(session.expires_at) - Date.now()),
      );
      socket.onopen = () =>
        socket.send(
          JSON.stringify({
            setup: {
              model: "models/" + session.model,
              generationConfig: { responseModalities: ["AUDIO"] },
              inputAudioTranscription: {},
              outputAudioTranscription: {},
            },
          }),
        );
      socket.onclose = () => {
        if (connection.current === current)
          end("Connection ended. Start a new session to reconnect.");
      };
      socket.onerror = () => {
        if (connection.current === current) end("Live connection failed");
      };
      const capture = new AudioWorkletNode(ctx, "cortex-pcm");
      ctx.createMediaStreamSource(media).connect(capture);
      capture.connect(ctx.destination);
      capture.port.onmessage = (e: MessageEvent<ArrayBuffer>) => {
        if (
          connection.current !== current ||
          !current.ready ||
          current.paused ||
          socket.readyState !== WebSocket.OPEN ||
          socket.bufferedAmount > 65536
        )
          return;
        const samples = new Int16Array(e.data);
        let peak = 0;
        for (const v of samples) peak = Math.max(peak, Math.abs(v) / 32768);
        setVolume(peak);
        const data = btoa(String.fromCharCode(...new Uint8Array(e.data)));
        socket.send(
          JSON.stringify({
            realtimeInput: {
              audio: { mimeType: "audio/pcm;rate=" + ctx.sampleRate, data },
            },
          }),
        );
      };
      socket.onmessage = async (e) => {
        try {
          const raw =
            typeof e.data === "string" ? e.data : await (e.data as Blob).text();
          if (connection.current !== current) return;
          const packet = JSON.parse(raw) as LiveMessage;
          if (packet.setupComplete) {
            current.ready = true;
            media.getTracks().forEach((t) => {
              t.enabled = true;
            });
            phaseTo("ready");
            show("Connected · microphone on");
          }
          if (packet.goAway) {
            end("Provider is closing this session. Reconnect to start again.");
            return;
          }
          const content = packet.serverContent;
          if (!content) return;
          if (content.interrupted) {
            current.sources.forEach((s) => s.stop());
            current.sources.clear();
            current.cursor = 0;
          }
          if (content.inputTranscription?.text)
            userText((old) =>
              (old + content.inputTranscription!.text).slice(-10000),
            );
          if (content.outputTranscription?.text)
            tutorText((old) =>
              (old + content.outputTranscription!.text).slice(-10000),
            );
          for (const part of content.modelTurn?.parts ?? []) {
            const audio = part.inlineData;
            if (
              !audio ||
              !audio.mimeType.startsWith("audio/pcm") ||
              silenced.current ||
              current.cursor > ctx.currentTime + 4
            )
              continue;
            const bytes = Uint8Array.from(atob(audio.data), (c) =>
              c.charCodeAt(0),
            );
            const samples = new Int16Array(bytes.buffer);
            if (!samples.length) continue;
            const buffer = ctx.createBuffer(1, samples.length, 24000);
            const target = buffer.getChannelData(0);
            for (let i = 0; i < samples.length; i++)
              target[i] = samples[i] / 32768;
            const node = ctx.createBufferSource();
            node.buffer = buffer;
            node.connect(ctx.destination);
            current.cursor = Math.max(ctx.currentTime, current.cursor);
            node.start(current.cursor);
            current.cursor += buffer.duration;
            current.sources.add(node);
            node.onended = () => current.sources.delete(node);
          }
        } catch {
          if (connection.current === current)
            end("Unable to play the live response");
        }
      };
    } catch (e) {
      if (connection.current === current)
        end(
          e instanceof DOMException && e.name === "NotAllowedError"
            ? "Microphone permission denied"
            : message(e),
        );
    }
  }
  function changeLanguage(value: Language) {
    setLanguage(value);
    const c = connection.current;
    if (c?.ready && c.socket?.readyState === WebSocket.OPEN)
      c.socket.send(
        JSON.stringify({
          realtimeInput: {
            text: "Continue this conversation in " + value + ".",
          },
        }),
      );
  }
  function togglePause() {
    const c = connection.current;
    if (!c?.ready) return;
    c.paused = !c.paused;
    c.stream?.getTracks().forEach((t) => {
      t.enabled = !c.paused;
    });
    pause(c.paused);
    setVolume(0);
    if (c.paused && c.socket?.readyState === WebSocket.OPEN)
      c.socket.send(
        JSON.stringify({ realtimeInput: { audioStreamEnd: true } }),
      );
    show(
      c.paused ? "Connected · microphone paused" : "Connected · microphone on",
    );
  }
  return (
    <div className="content live-center live-studio-board">
      <WorkspaceHeading icon={HeadingIcon} section="Tools / Media" title="Live studio" description="Dictate a study question, review private PDFs and explore media tools."/>
      <article className="live-speech-stack">
        <section className="voice-mound browser-voice-panel" aria-label="Browser dictation">
          <div className="voice-mound-header browser-voice-header"><div className="voice-heading-art"><StudyArt kind="voice"/></div><div className="voice-heading-title"><small>01 / Capture</small><strong>Speak a question</strong></div><span className="voice-mound-state">Browser speech-to-text</span></div>
          <p className="browser-voice-lead">Say your question, edit the transcript, then open the study assistant for an answer. No Gemini connection required.</p>
          <label>
          Learning language{" "}
          <select
            className="field"
            value={language}
            onChange={(e) => changeLanguage(e.target.value as Language)}
          >
            {(
              ["English", "Hindi", "Hinglish", "Kannada", "Bengali"] as const
            ).map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </label>
          <BrowserDictation studio locale={({English:"en-IN",Hindi:"hi-IN",Hinglish:"hi-IN",Kannada:"kn-IN",Bengali:"bn-IN"} as const)[language]} disabled={phase !== "idle"} onTranscript={(text)=>setBrowserDraft(old=>((old.trim() ? old.trimEnd()+" " : "")+text).slice(0,2000))}/>
          <div className="browser-draft-glyph"><span>Draft text preview</span><GlyphField compact level={Math.min(1, browserDraft.trim().length / 72)} /></div>
          <div className="browser-draft-field">
            <label htmlFor="browser-voice-draft"><span><small>02 / Review</small> Your question</span><small>{browserDraft.length}/2000</small></label>
            <textarea id="browser-voice-draft" className="field" aria-label="Browser voice draft" rows={3} value={browserDraft} onChange={e=>setBrowserDraft(e.target.value.slice(0,2000))} placeholder="Your transcript appears here after dictation. You can also type…" maxLength={2000}/>
          </div>
          <div className="browser-voice-actions">
            <span className="voice-handoff-label">03 / Ask the assistant</span>
            {browserDraft.trim() ? <AssistantDraftLink text={browserDraft}/> : <Link className="link" href="/assistant">Continue in text →</Link>}
            <button type="button" className="link" disabled={!browserDraft} onClick={()=>setBrowserDraft("")}>Clear draft</button>
          </div>
          <small>Browser support and microphone permission are required. Voice recognition may use your browser speech provider. If unavailable, use the keyboard microphone or type your question. This is dictation, not a two-way voice call.</small>
        </section>
        <details className="live-provider" open={enabled || phase !== "idle"}>
          <summary><span>Realtime voice conversation</span><span className="live-provider-state">{enabled ? "Gemini Live available" : "Provider not configured"}</span></summary>
          <div className="live-provider-body">
            <p role="status">{state}</p>
            {statusError && <p role="alert">Could not check live voice status: {statusError}</p>}
            {!enabled && <p>Two-way audio requires a configured Gemini Live provider. You can still dictate a question using the browser option above.</p>}
            <label>
              <input type="checkbox" checked={consent} disabled={!enabled || phase !== "idle"} onChange={(e) => approve(e.target.checked)} />{" "}
              Allow this session to send microphone audio to Gemini
            </label>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn"
            disabled={!enabled || !consent || phase !== "idle"}
            onClick={connect}
          >
            Start voice
          </button>
          <button
            className="btn"
            disabled={phase !== "ready"}
            onClick={togglePause}
          >
            {paused ? "Resume microphone" : "Pause microphone"}
          </button>
          <button
            className="btn"
            disabled={phase === "idle"}
            onClick={() => end("Disconnected")}
          >
            End session
          </button>
          <button
            className="btn"
            disabled={phase !== "ready"}
            onClick={() => {
              silenced.current = !muted;
              mute(!muted);
              if (!muted) {
                const c = connection.current;
                c?.sources.forEach((s) => s.stop());
                if (c) c.cursor = 0;
              }
            }}
          >
            {muted ? "Unmute output" : "Mute output"}
          </button>
        </div>
        <VoiceMound enabled={enabled} active={phase === "ready"} connecting={phase === "opening"} paused={paused} volume={volume} transcript={input}/>
        <h3>Session transcript</h3>
        <p className="break-words">You · {input || "No speech transcribed."}</p>
        <p className="break-words">
          Tutor · {output || "No reply transcribed."}
        </p>
        <button
          className="btn"
          disabled={!input && !output}
          onClick={() => {
            userText("");
            tutorText("");
          }}
        >
          Clear transcript
        </button>
        <p>{input.trim() && <AssistantDraftLink text={input} />}</p>
          </div>
        </details>
      </article>
      <VisualStudio />
      <Documents />
    </div>
  );
}
