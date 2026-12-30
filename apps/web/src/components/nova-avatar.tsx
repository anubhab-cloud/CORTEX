"use client";

import { useEffect, useRef, useState } from "react";

export function NovaAvatar({
  preview = false,
  hop = 0,
}: {
  preview?: boolean;
  hop?: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"loading" | "error" | "ready">(
    "loading",
  );
  useEffect(() => {
    let disposed = false,
      cleanup: (() => void) | undefined;
    const node = canvas.current;
    if (!node) return;
    import("./nova-loki-renderer")
      .then(({ mountLoki }) => {
        if (!disposed) cleanup = mountLoki(node, preview, setStatus);
      })
      .catch(() => {
        if (!disposed) setStatus("error");
      });
    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [preview]);
  useEffect(() => {
    if (hop > 0) canvas.current?.dispatchEvent(new Event("nova-hop"));
  }, [hop]);
  return (
    <figure
      className={`nova-sculpture ${preview ? "nova-preview" : "nova-stage"}`}
      data-renderer={
        status === "ready"
          ? "webgl"
          : status === "error"
            ? "model-poster"
            : "loading"
      }
      aria-hidden={preview || undefined}
    >
      <canvas
        ref={canvas}
        tabIndex={preview || status !== "ready" ? -1 : 0}
        role={preview ? "presentation" : "img"}
        aria-label={
          preview
            ? undefined
            : "Loki avatar. Drag to move, click to hop, or use arrow keys and Enter."
        }
      />
      {!preview && status === "ready" && (
        <figcaption>Drag to move · Tap to hop</figcaption>
      )}
      {!preview && status === "error" && (
        <figcaption>3D motion unavailable</figcaption>
      )}
    </figure>
  );
}
