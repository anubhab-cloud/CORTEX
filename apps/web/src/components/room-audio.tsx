"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api, message, Models } from "@/lib/api";

type Call = Models["RoomCall"];
type Session = {
  peer?: RTCPeerConnection;
  input?: MediaStream;
  id?: string;
  negotiating: boolean;
  until: number;
};
type Participant = { id: string; alias: string };

function configuredIceServers(): RTCIceServer[] {
  const raw = process.env.NEXT_PUBLIC_ICE_SERVERS?.trim();
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as RTCIceServer[];
  } catch {
    return raw
      .split(",")
      .map((item) => item.trim())
      .filter((item) => item.startsWith("stun:") || item.startsWith("turn:") || item.startsWith("turns:"))
      .map((urls) => ({ urls }));
  }
  return [];
}

function description(peer: RTCPeerConnection): Promise<string> {
  return new Promise((resolve, reject) => {
    function finish() {
      clearTimeout(timeout);
      peer.removeEventListener("icegatheringstatechange", done);
      const sdp = peer.localDescription?.sdp;
      if (sdp && peer.signalingState !== "closed") resolve(sdp);
      else reject(new Error("Audio negotiation stopped."));
    }
    function done() {
      if (peer.iceGatheringState === "complete") finish();
    }
    const timeout = setTimeout(finish, 3500);
    peer.addEventListener("icegatheringstatechange", done);
    done();
  });
}

export function RoomAudio({
  room,
  account,
  peers,
}: {
  room: string;
  account: string;
  peers: Participant[];
}) {
  const [target, choose] = useState(""),
    [call, show] = useState<Call | null>(null),
    [status, setStatus] = useState("Audio off"),
    [active, activate] = useState(false),
    [muted, mute] = useState(false);
  const sound = useRef<HTMLAudioElement>(null),
    current = useRef<Session | null>(null);
  const path = "/rooms/" + room + "/call";
  const stop = useCallback(
    (label?: string, notify = true) => {
      const last = current.current;
      current.current = null;
      last?.input?.getTracks().forEach((track) => track.stop());
      last?.peer?.close();
      if (sound.current) sound.current.srcObject = null;
      if (last?.id && notify)
        void api(path + "/" + last.id, "DELETE", undefined, account).catch(
          () => {},
        );
      if (label) {
        setStatus(label);
        activate(false);
        mute(false);
      }
    },
    [account, path],
  );
  useEffect(() => {
    let disposed = false,
      timer: ReturnType<typeof setTimeout>;
    async function poll() {
      let delay = 2500;
      try {
        const found = await api<Call | null>(path, "GET", undefined, account);
        if (disposed) return;
        show(found);
        const session = current.current;
        if (session) delay = 1200;
        else if (document.hidden) delay = 6000;
        if (session && Date.now() > session.until)
          stop("Audio session timed out.");
        else if (
          session?.id &&
          !session.negotiating &&
          found?.id !== session.id
        )
          stop("Audio ended.", false);
        else if (
          session?.peer &&
          found?.id === session.id &&
          found?.answer &&
          !found.incoming &&
          !session.peer.remoteDescription
        ) {
          await session.peer.setRemoteDescription({
            type: "answer",
            sdp: found.answer,
          });
        }
      } catch {
        delay = 4000;
        if (!disposed) {
          show(null);
          if (current.current)
            stop("Audio disconnected. Start again when the room returns.");
        }
      } finally {
        if (!disposed) timer = setTimeout(poll, delay);
      }
    }
    void poll();
    return () => {
      disposed = true;
      clearTimeout(timer);
      stop();
    };
  }, [account, path, stop]);
  async function begin(incoming?: Call) {
    if (current.current) return;
    const session: Session = {
      negotiating: true,
      id: incoming?.id,
      until: Date.now() + 45000,
    };
    current.current = session;
    activate(true);
    setStatus("Requesting microphone permission…");
    try {
      const input = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false,
      });
      if (current.current !== session) {
        input.getTracks().forEach((t) => t.stop());
        return;
      }
      session.input = input;
      const peer = new RTCPeerConnection({ iceServers: configuredIceServers() });
      session.peer = peer;
      for (const track of input.getAudioTracks()) {
        track.onended = () => {
          if (current.current === session) stop("Microphone disconnected.");
        };
        peer.addTrack(track, input);
      }
      peer.ontrack = (event) => {
        if (sound.current && current.current === session)
          sound.current.srcObject =
            event.streams[0] ?? new MediaStream([event.track]);
      };
      peer.onconnectionstatechange = () => {
        if (current.current !== session) return;
        if (peer.connectionState === "connected") {
          session.until = Date.now() + 15 * 60000;
          setStatus("Audio connected · microphone on");
        }
        if (["failed", "closed", "disconnected"].includes(peer.connectionState))
          stop("Audio disconnected. You can continue in discussion.");
      };
      if (incoming) {
        await peer.setRemoteDescription({ type: "offer", sdp: incoming.offer });
        await peer.setLocalDescription(await peer.createAnswer());
        const sdp = await description(peer);
        if (current.current !== session) return;
        await api(
          path + "/" + incoming.id + "/answer",
          "POST",
          { sdp },
          account,
        );
        if (current.current === session && peer.connectionState !== "connected")
          setStatus("Connecting audio…");
      } else {
        await peer.setLocalDescription(await peer.createOffer());
        const sdp = await description(peer);
        if (current.current !== session) return;
        const sent = await api<Call>(
          path,
          "POST",
          { recipient: target, sdp },
          account,
        );
        if (current.current !== session) {
          void api(path + "/" + sent.id, "DELETE", undefined, account).catch(
            () => {},
          );
          return;
        }
        session.id = sent.id;
        setStatus("Waiting for the other student to accept…");
      }
      session.negotiating = false;
    } catch (e) {
      if (current.current === session)
        stop(
          e instanceof DOMException && e.name === "NotAllowedError"
            ? "Microphone permission denied. You can continue in discussion."
            : message(e),
        );
    }
  }
  async function decline() {
    if (!call) return;
    try {
      await api(path + "/" + call.id, "DELETE", undefined, account);
      show(null);
    } catch (e) {
      setStatus(message(e));
    }
  }
  return (
    <section className="space-y-3">
      <h3>Room audio</h3>
      <p>
        Direct audio with one room member. Calls need a network path between
        browsers.
      </p>
      <p role="status">{status}</p>
      {!active && call?.incoming && (
        <div className="flex flex-wrap gap-2">
          <button className="btn" onClick={() => void begin(call)}>
            Accept audio and enable microphone
          </button>
          <button className="btn" onClick={() => void decline()}>
            Decline audio
          </button>
        </div>
      )}
      {!active && !call && (
        <>
          <label>
            Call participant
            <select
              className="field"
              value={target}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">Choose a member</option>
              {peers.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.alias}
                </option>
              ))}
            </select>
          </label>
          <button
            className="btn"
            disabled={!peers.some((p) => p.id === target)}
            onClick={() => void begin()}
          >
            Start audio and enable microphone
          </button>
        </>
      )}
      {active && (
        <div className="flex flex-wrap gap-2">
          <button
            className="btn"
            onClick={() => {
              const next = !muted;
              current.current?.input?.getAudioTracks().forEach((t) => {
                t.enabled = !next;
              });
              mute(next);
            }}
          >
            {muted ? "Unmute microphone" : "Mute microphone"}
          </button>
          <button className="btn" onClick={() => stop("Audio off")}>
            End room audio
          </button>
        </div>
      )}
      <audio
        ref={sound}
        autoPlay
        controls={active}
        aria-label="Room audio playback"
      />
    </section>
  );
}
