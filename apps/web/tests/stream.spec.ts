import { test, expect } from "@playwright/test";
import type { Models } from "../src/lib/api";
import { receive } from "../src/lib/stream";

const owner = "f08d6f90-65a2-4d18-87a0-39ab3af8960c";
const runId = "c43a1edc-50ed-43fa-b0c2-3204f4526622";
const ask: Models["Ask"] = {
  conversation_id: "8eaa484c-a5d1-4d1a-94d0-520c6e927958",
  request_id: runId,
  question: "Explain BFS",
  language: "en",
  page: "assistant",
  use_ai: false,
  general_ai: false,
  advanced: false,
};
function event(seq: number, status = "running"): Models["PublicEvent"] {
  return {
    run_id: runId,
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

function fixture(
  chunks: string[],
  keepOpen = false,
  recover?: (url: string, init?: RequestInit) => Response | Promise<Response>,
) {
  let cancelled = false;
  const requests: string[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    requests.push(init?.method + " " + url);
    if (init?.method === "GET")
      return recover ? recover(url, init) : new Response(null, { status: 404 });
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body)).request_id).toBe(ask.request_id);
    return new Response(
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
  };
  return {
    requests,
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
    expect(mock.requests).toHaveLength(1);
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
    expect(mock.requests).toHaveLength(1);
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

test("SSE recovers only missing persisted events after a partial response", async () => {
  const mock = fixture([frame(event(1))], false, (url) => {
    expect(url).toContain("/runs/" + ask.request_id + "/events?after=1");
    return Response.json([event(2, "completed")]);
  });
  try {
    const seen: number[] = [];
    await receive(ask, owner, AbortSignal.timeout(500), (item) =>
      seen.push(item.seq),
    );
    expect(seen).toEqual([1, 2]);
    expect(mock.requests).toHaveLength(2);
    expect(mock.requests[1]).toContain("GET ");
  } finally {
    mock.restore();
  }
});

test("SSE rejects a mismatched run without trying replay", async () => {
  const mock = fixture([frame({ ...event(1), run_id: owner })], true);
  try {
    await expect(
      receive(ask, owner, AbortSignal.timeout(500), () => {}),
    ).rejects.toThrow("Invalid event sequence");
    expect(mock.requests).toHaveLength(1);
    await expect.poll(mock.cancelled, { timeout: 1_000 }).toBe(true);
  } finally {
    mock.restore();
  }
});

test("SSE history lookup is cancelled with the caller", async () => {
  const controller = new AbortController();
  let observedAbort = false;
  const mock = fixture([], false, (_url, init) => {
    return new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener(
        "abort",
        () => {
          observedAbort = true;
          reject(new DOMException("Aborted", "AbortError"));
        },
        { once: true },
      );
      controller.abort();
    });
  });
  try {
    await expect(
      receive(ask, owner, controller.signal, () => {}),
    ).rejects.toThrow("Connection ended");
    expect(observedAbort).toBe(true);
    expect(mock.requests).toHaveLength(2);
  } finally {
    mock.restore();
  }
});
