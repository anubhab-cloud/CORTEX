import { test, expect } from "@playwright/test";
import type { Models } from "../src/lib/api";
import { receive } from "../src/lib/stream";

const owner = "f08d6f90-65a2-4d18-87a0-39ab3af8960c";
const ask: Models["Ask"] = {
  conversation_id: "8eaa484c-a5d1-4d1a-94d0-520c6e927958",
  question: "Explain BFS",
  language: "en",
  page: "assistant",
  use_ai: false,
  advanced: false,
};
function event(seq: number, status = "running"): Models["PublicEvent"] {
  return {
    run_id: "c43a1edc-50ed-43fa-b0c2-3204f4526622",
    seq,
    kind: status === "running" ? "answer.delta" : "run." + status,
    summary: "Synthetic stream",
    created_at: "2026-12-26T00:00:00Z",
    payload: { delta: "queue" },
    status,
  };
}
const frame = (item: Models["PublicEvent"], newline = "\n") =>
  `id: ${item.seq}${newline}data: ${JSON.stringify(item)}${newline}${newline}`;

function fixture(chunks: string[], keepOpen = false) {
  let cancelled = false;
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(
      new ReadableStream<Uint8Array>({
        start(controller) {
          const encoder = new TextEncoder();
          for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
          if (!keepOpen) controller.close();
        },
        cancel() {
          cancelled = true;
        },
      }),
      { headers: { "Content-Type": "text/event-stream" } },
    );
  return {
    cancelled: () => cancelled,
    restore: () => {
      globalThis.fetch = original;
    },
  };
}

test("SSE handles fragmented CRLF frames and terminates without waiting for connection close", async () => {
  const payload =
    frame(event(1), "\r\n") + frame(event(2, "completed"), "\r\n");
  // Split across CR/LF, JSON data and record delimiters.
  const mock = fixture(Array.from(payload), true);
  try {
    const seen: number[] = [];
    await receive(ask, owner, AbortSignal.timeout(500), (item) =>
      seen.push(item.seq),
    );
    expect(seen).toEqual([1, 2]);
    await expect.poll(mock.cancelled, { timeout: 1_000 }).toBe(true);
  } finally {
    mock.restore();
  }
});

test("SSE ignores duplicate events but rejects gaps and cleans up", async () => {
  const mock = fixture(
    [frame(event(1)) + frame(event(1)) + frame(event(3))],
    true,
  );
  try {
    const seen: number[] = [];
    await expect(
      receive(ask, owner, AbortSignal.timeout(500), (item) =>
        seen.push(item.seq),
      ),
    ).rejects.toThrow("Invalid event sequence");
    expect(seen).toEqual([1]);
    await expect.poll(mock.cancelled, { timeout: 1_000 }).toBe(true);
  } finally {
    mock.restore();
  }
});

test("SSE rejects a truncated run rather than showing false completion", async () => {
  const mock = fixture([frame(event(1))]);
  try {
    await expect(
      receive(ask, owner, AbortSignal.timeout(500), () => {}),
    ).rejects.toThrow("Connection ended");
  } finally {
    mock.restore();
  }
});
