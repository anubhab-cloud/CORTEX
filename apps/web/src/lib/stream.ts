import { ApiError, base, Models } from "./api";

const terminal = new Set(["completed", "failed", "cancelled"]);
const maxFrameLength = 1024 * 1024;

export async function receive(
  ask: Models["Ask"],
  owner: string,
  signal: AbortSignal,
  onEvent: (event: Models["PublicEvent"]) => void,
) {
  const response = await fetch(base + "/chat/stream", {
    method: "POST",
    credentials: "include",
    signal,
    headers: {
      "Content-Type": "application/json",
      "X-Cortex": "web",
      "X-Account": owner,
    },
    body: JSON.stringify(ask),
  });
  if (!response.ok) throw new ApiError(response.status);
  if (!response.body) throw Error("No stream");
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "",
    seq = 0,
    run = "",
    ended = false,
    exhausted = false;
  try {
    while (!ended) {
      const result = await reader.read();
      if (result.done) {
        exhausted = true;
        break;
      }
      buffer += result.value;
      // The proxy may split an event anywhere, including between CR and LF.
      // Join multiple SSE data lines instead of parsing arbitrary network chunks.
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() ?? "";
      if (buffer.length > maxFrameLength) throw Error("Event frame too large");
      for (const raw of frames) {
        if (raw.length > maxFrameLength) throw Error("Event frame too large");
        const lines = raw.split(/\r?\n/).filter((s) => s.startsWith("data:"));
        if (!lines.length) continue;
        const data = lines.map((s) => s.slice(5).replace(/^ /, "")).join("\n");
        const event: Models["PublicEvent"] = JSON.parse(data);
        if (
          !Number.isSafeInteger(event.seq) ||
          event.seq <= 0 ||
          typeof event.run_id !== "string" ||
          !event.run_id ||
          typeof event.status !== "string" ||
          (run && event.run_id !== run)
        )
          throw Error("Invalid event sequence");
        if (event.seq <= seq) continue;
        if (ended || event.seq !== seq + 1)
          throw Error("Invalid event sequence");
        seq = event.seq;
        run = event.run_id;
        onEvent(event);
        ended = terminal.has(event.status);
      }
    }
    if (!ended) throw Error("Connection ended");
  } finally {
    // Completion should not wait for a stalled proxy to close the connection.
    // Cancel failed/terminal streams; release the reader in every path.
    if (!exhausted) void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
