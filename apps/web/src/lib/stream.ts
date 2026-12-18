import { ApiError, base, Models } from "./api";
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
    ended = false;
  while (true) {
    const result = await reader.read();
    if (result.done) break;
    buffer += result.value;
    const frames = buffer.split("\n\n");
    buffer = frames.pop() ?? "";
    for (const raw of frames) {
      const data = raw.split("\n").find((s) => s.startsWith("data: "));
      if (!data) continue;
      const event: Models["PublicEvent"] = JSON.parse(data.slice(6));
      if (event.seq <= seq) continue;
      if (ended || event.seq !== seq + 1 || (run && event.run_id !== run))
        throw Error("Invalid event sequence");
      seq = event.seq;
      run = event.run_id;
      onEvent(event);
      ended = ["completed", "failed", "cancelled"].includes(event.status);
    }
  }
  if (!ended) throw Error("Connection ended");
}
