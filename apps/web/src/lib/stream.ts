import { ApiError, base, Models } from "./api";

const terminal = new Set(["completed", "failed", "cancelled"]);
const maxFrameLength = 1024 * 1024;
class ProtocolError extends Error {}

export async function receive(
  ask: Models["Ask"],
  owner: string,
  signal: AbortSignal,
  onEvent: (event: Models["PublicEvent"]) => void,
) {
  // The client chooses a run UUID up front, so even a lost response header
  // can be reconciled against the account-owned event history. Never repost.
  const run = ask.request_id ?? crypto.randomUUID();
  let seq = 0;
  let ended = false;
  function accept(event: Models["PublicEvent"]) {
    if (
      !event ||
      !Number.isSafeInteger(event.seq) ||
      event.seq <= 0 ||
      event.run_id !== run ||
      (event.status !== "running" && !terminal.has(event.status))
    )
      throw new ProtocolError("Invalid event sequence");
    if (event.seq <= seq) return;
    if (ended || event.seq !== seq + 1)
      throw new ProtocolError("Invalid event sequence");
    seq = event.seq;
    onEvent(event);
    ended = terminal.has(event.status);
  }
  try {
    const response = await fetch(base + "/chat/stream", {
      method: "POST",
      credentials: "include",
      signal,
      headers: {
        "Content-Type": "application/json",
        "X-Cortex": "web",
        "X-Account": owner,
      },
      body: JSON.stringify({ ...ask, request_id: run }),
    });
    if (!response.ok) throw new ApiError(response.status);
    if (!response.body) throw Error("No stream");
    const reader = response.body
      .pipeThrough(new TextDecoderStream())
      .getReader();
    let buffer = "",
      exhausted = false;
    try {
      while (!ended) {
        const result = await reader.read();
        if (result.done) {
          exhausted = true;
          break;
        }
        buffer += result.value;
        // The proxy may split a frame anywhere, including CR/LF.
        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() ?? "";
        if (buffer.length > maxFrameLength)
          throw new ProtocolError("Event frame too large");
        for (const raw of frames) {
          if (raw.length > maxFrameLength)
            throw new ProtocolError("Event frame too large");
          const lines = raw.split(/\r?\n/).filter((s) => s.startsWith("data:"));
          if (!lines.length) continue;
          const data = lines
            .map((s) => s.slice(5).replace(/^ /, ""))
            .join("\n");
          let event: Models["PublicEvent"];
          try {
            event = JSON.parse(data);
          } catch {
            throw new ProtocolError("Invalid event JSON");
          }
          accept(event);
        }
      }
      if (!ended) throw Error("Connection ended");
    } finally {
      if (!exhausted) void reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  } catch (error) {
    if (
      signal.aborted ||
      error instanceof ProtocolError ||
      (error instanceof ApiError && error.status !== 409)
    )
      throw error;
    // A disconnect may have occurred after the server committed the answer.
    // Poll only the known run, with a small bounded delay, not another POST.
    for (let attempt = 0; attempt < 5 && !signal.aborted; attempt++) {
      if (attempt) await new Promise((resolve) => setTimeout(resolve, 400));
      if (signal.aborted) break;
      let saved: Models["PublicEvent"][];
      try {
        const response = await fetch(
          base + "/runs/" + run + "/events?after=" + seq,
          {
            method: "GET",
            credentials: "include",
            cache: "no-store",
            headers: { "X-Cortex": "web", "X-Account": owner },
            signal: AbortSignal.any([signal, AbortSignal.timeout(1500)]),
          },
        );
        if (!response.ok) throw new ApiError(response.status);
        let body: unknown;
        try {
          body = await response.json();
        } catch (e) {
          if (e instanceof SyntaxError)
            throw new ProtocolError("Invalid history JSON");
          throw e;
        }
        if (!Array.isArray(body))
          throw new ProtocolError("Invalid event history");
        saved = body;
      } catch (e) {
        // The POST might never have been accepted or may still be in flight.
        if (
          e instanceof ProtocolError ||
          (e instanceof ApiError && e.status !== 404)
        )
          throw e;
        continue;
      }
      if (signal.aborted) break;
      for (const event of saved) accept(event);
      if (ended) return;
    }
    throw error;
  }
}
