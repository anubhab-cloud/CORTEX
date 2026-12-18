"use client";
import { useEffect, useRef, useState } from "react";
import { api, ApiError, base, message, Models } from "@/lib/api";
import { useStudent } from "./student";
import { Replay } from "./replay";

const languages = [
  "English",
  "Hindi",
  "Hinglish",
  "Kannada",
  "Bengali",
] as const;
export function VisualStudio() {
  const { account } = useStudent();
  const stream = useRef<MediaStream | null>(null),
    video = useRef<HTMLVideoElement>(null),
    generation = useRef({ value: 0 }),
    pending = useRef<AbortController | undefined>(undefined);
  const [source, select] = useState<"camera" | "screen">(),
    [frame, setFrame] = useState<Blob>(),
    [url, showImage] = useState(""),
    [ready, setReady] = useState(false);
  const [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [front, facing] = useState(false);
  const [question, ask] = useState("Explain what you can read."),
    [language, chooseLanguage] =
      useState<(typeof languages)[number]>("English");
  const [extracted, result] = useState<Models["Extraction"]>(),
    [graph, edit] = useState(""),
    [trace, replay] = useState<Models["Snapshot"]>();
  useEffect(() => {
    let active = true;
    const sequence = generation.current;
    api<Models["VisionStatus"]>("/vision/status", "GET", undefined, account.id)
      .then((x) => {
        if (active) setReady(x.ready);
      })
      .catch(() => {});
    return () => {
      active = false;
      sequence.value++;
      pending.current?.abort();
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, [account.id]);
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  function stop() {
    generation.current.value++;
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
    select(undefined);
  }
  async function capture(kind: "camera" | "screen", userFacing = front) {
    stop();
    fail("");
    const id = generation.current.value;
    try {
      const media = navigator.mediaDevices;
      if (!media || (kind === "screen" && !media.getDisplayMedia))
        throw new Error(
          "Capture is unavailable here. Choose an image instead.",
        );
      const input =
        kind === "screen"
          ? await media.getDisplayMedia({ video: true, audio: false })
          : await media.getUserMedia({
              video: { facingMode: userFacing ? "user" : "environment" },
              audio: false,
            });
      if (generation.current.value !== id) {
        input.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = input;
      input.getVideoTracks().forEach((t) => {
        t.onended = () => {
          if (stream.current === input) stop();
        };
      });
      if (video.current) {
        video.current.srcObject = input;
        await video.current.play();
      }
      if (generation.current.value === id) select(kind);
    } catch (e) {
      if (generation.current.value === id) {
        stop();
        fail(
          e instanceof DOMException
            ? "Video capture was denied or interrupted. You can upload an image."
            : e instanceof Error
              ? e.message
              : "Capture unavailable.",
        );
      }
    }
  }
  function frameFrom(image: CanvasImageSource, w: number, h: number) {
    if (!w || !h) return;
    const scale = Math.min(1, 1024 / Math.max(w, h)),
      canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    canvas
      .getContext("2d")
      ?.drawImage(image, 0, 0, canvas.width, canvas.height);
    const id = generation.current.value;
    canvas.toBlob(
      (b) => {
        if (b && generation.current.value === id) {
          result(undefined);
          setFrame(b);
          showImage(URL.createObjectURL(b));
        }
      },
      "image/jpeg",
      0.78,
    );
  }
  async function load(file: File) {
    if (
      file.size > 5_000_000 ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      fail("Choose a JPEG, PNG or WebP image under 5 MB.");
      return;
    }
    try {
      const decoded = await createImageBitmap(file);
      frameFrom(decoded, decoded.width, decoded.height);
      decoded.close();
      fail("");
    } catch {
      fail("Unable to read the image.");
    }
  }
  async function analyze() {
    if (!frame || busy || !ready) return;
    const controller = new AbortController();
    pending.current = controller;
    wait(true);
    fail("");
    result(undefined);
    try {
      const response = await fetch(
        base + "/vision/analyze?" + new URLSearchParams({ question, language }),
        {
          method: "POST",
          body: frame,
          signal: AbortSignal.any([
            controller.signal,
            AbortSignal.timeout(32000),
          ]),
          credentials: "include",
          headers: {
            "Content-Type": "image/jpeg",
            "X-Cortex": "web",
            "X-Account": account.id,
          },
        },
      );
      if (!response.ok) throw new ApiError(response.status);
      const r: Models["Extraction"] = await response.json();
      result(r);
      if (r.graph) edit(JSON.stringify(r.graph, null, 2));
    } catch (e) {
      if (!controller.signal.aborted) fail(message(e));
    } finally {
      pending.current = undefined;
      wait(false);
    }
  }
  async function run(algorithm: "BFS" | "A*") {
    wait(true);
    fail("");
    replay(undefined);
    try {
      replay(
        await api<Models["Snapshot"]>(
          "/lab/run",
          "POST",
          { graph: JSON.parse(graph), algorithm },
          account.id,
        ),
      );
    } catch (e) {
      fail(
        e instanceof SyntaxError
          ? "Fix the graph JSON before running."
          : message(e),
      );
    } finally {
      wait(false);
    }
  }
  return (
    <section className="space-y-4 my-8">
      <h2>Visual teaching canvas</h2>
      <p>
        Choose a camera, screen or image. Keep passwords and private messages
        out of the frame. Only the selected frame is sent when you select
        Analyze.
      </p>
      <div className="flex flex-wrap gap-2">
        <button className="btn" onClick={() => capture("camera")}>
          Start camera
        </button>
        <button className="btn" onClick={() => capture("screen")}>
          Choose screen
        </button>
        {source === "camera" && (
          <button
            className="btn"
            onClick={() => {
              facing(!front);
              void capture("camera", !front);
            }}
          >
            Switch camera
          </button>
        )}
        {source && (
          <>
            <button
              className="btn"
              onClick={() => {
                const v = video.current;
                if (v) frameFrom(v, v.videoWidth, v.videoHeight);
              }}
            >
              Select current frame
            </button>
            <button className="btn" onClick={stop}>
              Stop visual capture
            </button>
          </>
        )}
      </div>
      <video
        muted
        playsInline
        ref={video}
        className={source ? "w-full rounded-xl max-h-72" : "hidden"}
      />
      {source && (
        <p role="status">
          {source === "camera" ? "Camera" : "Screen"} preview active · local
          only
        </p>
      )}
      <label>
        Image file{" "}
        <input
          className="min-w-0 max-w-full"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void load(f);
          }}
        />
      </label>
      {frame && url && (
        <figure>
          {/* A transient browser object URL needs no remote image optimizer. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            className="max-h-72 rounded-xl"
            src={url}
            alt="Selected visual frame"
          />
          <figcaption>Review this frame before analysis.</figcaption>
        </figure>
      )}
      <label>
        Visual question{" "}
        <input
          className="field"
          maxLength={350}
          value={question}
          onChange={(e) => ask(e.target.value)}
        />
      </label>
      <label>
        Explanation language{" "}
        <select
          className="field"
          value={language}
          onChange={(e) => chooseLanguage(e.target.value as typeof language)}
        >
          {languages.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          className="btn"
          disabled={!frame || !ready || busy}
          onClick={analyze}
        >
          Analyze selected frame
        </button>
        {busy && (
          <button className="btn" onClick={() => pending.current?.abort()}>
            Cancel analysis
          </button>
        )}
      </div>
      {!ready && (
        <p>
          Provider visual analysis is unavailable. Frame preview and
          deterministic graph runs are available.
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {extracted && (
        <article>
          <h3>Review the extraction</h3>
          <p className="whitespace-pre-wrap">{extracted.reading}</p>
          {extracted.uncertain.map((s, i) => (
            <p key={i}>Uncertain · {s}</p>
          ))}
          <p>{extracted.duration_ms} ms provider request</p>
        </article>
      )}
      <details open={!!graph}>
        <summary>Review or enter a graph</summary>
        <label>
          Graph JSON
          <textarea
            className="field font-mono"
            rows={8}
            value={graph}
            onChange={(e) => edit(e.target.value)}
            maxLength={24000}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn"
            disabled={!graph.trim() || busy}
            onClick={() => run("BFS")}
          >
            Verify graph and run BFS
          </button>
          <button
            className="btn"
            disabled={!graph.trim() || busy}
            onClick={() => run("A*")}
          >
            Verify graph and run A*
          </button>
        </div>
      </details>
      {trace &&
        (trace.error ? (
          <p role="alert">{trace.error}</p>
        ) : (
          <Replay key={trace.id} r={trace} />
        ))}
    </section>
  );
}
