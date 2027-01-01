"use client";
import {
  Check,
  Copy,
  KeyRound,
  Plus,
  Send,
  Sparkles,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, ApiError, message, Models } from "@/lib/api";
import { useStudent } from "./student";
import { TeachingBoard } from "./teaching-board";
import { RoomAudio } from "./room-audio";
import "./rooms.css";

type Room = Models["RoomView"];

// Board revisions and immutable message IDs let unchanged polling snapshots keep
// their previous identity. Avoid rebuilding the board and discussion every poll.
function sameRoom(previous: Room | undefined, next: Room): boolean {
  return (
    !!previous &&
    previous.id === next.id &&
    previous.title === next.title &&
    previous.host === next.host &&
    previous.self_id === next.self_id &&
    previous.board.revision === next.board.revision &&
    previous.members.length === next.members.length &&
    previous.members.every(
      (member, i) =>
        member.id === next.members[i].id &&
        member.alias === next.members[i].alias &&
        member.host === next.members[i].host,
    ) &&
    previous.messages.length === next.messages.length &&
    previous.messages.every((message, i) => message.id === next.messages[i].id)
  );
}
export function Rooms() {
  const { account, profile } = useStudent();
  const [list, items] = useState<Models["RoomItem"][]>([]),
    [id, select] = useState(""),
    [room, show] = useState<Room>();
  const [title, name] = useState(""),
    [alias, nick] = useState(profile.name.slice(0, 30)),
    [code, inviteCode] = useState(""),
    [invite, invited] = useState<Models["Invite"]>();
  const [chat, compose] = useState(""),
    [error, fail] = useState(""),
    [online, connection] = useState(false),
    [busy, wait] = useState(false),
    [copied, setCopied] = useState(false);
  const [recap, preview] = useState(false);
  const live = useRef(""),
    mutation = useRef(false),
    revision = useRef(0);
  const call = useCallback(
    <T,>(route: string, method = "GET", body?: unknown) =>
      api<T>("/rooms" + route, method, body, account.id),
    [account.id],
  );
  const refresh = useCallback(
    () => call<Models["RoomItem"][]>("").then(items),
    [call],
  );
  useEffect(() => {
    void refresh().catch((e) => fail(message(e)));
  }, [refresh]);
  useEffect(() => {
    if (!id) return;
    let stopped = false,
      inFlight = false,
      timer: ReturnType<typeof setTimeout>;
    const schedule = (delay: number) => {
      clearTimeout(timer);
      if (!stopped) timer = setTimeout(sync, delay);
    };
    async function sync() {
      if (stopped || inFlight) return;
      inFlight = true;
      const version = revision.current;
      let delay = document.hidden ? 15000 : 2000;
      try {
        if (!mutation.current) {
          const value = await call<Room>("/" + id);
          if (
            !stopped &&
            !mutation.current &&
            revision.current === version &&
            live.current === id
          ) {
            show((previous) => (sameRoom(previous, value) ? previous : value));
            connection(true);
          }
        }
      } catch (e) {
        delay = Math.max(delay, 5000);
        if (!stopped && revision.current === version && live.current === id) {
          connection(false);
          if (e instanceof ApiError && e.status === 404) {
            live.current = "";
            select("");
            show(undefined);
            void refresh().catch(() => {});
            fail("Room access ended.");
          }
        }
      } finally {
        inFlight = false;
        schedule(
          document.hidden ? Math.max(delay, 15000) : Math.min(delay, 5000),
        );
      }
    }
    const wake = () => {
      clearTimeout(timer);
      if (!document.hidden) void sync();
      else schedule(15000);
    };
    document.addEventListener("visibilitychange", wake);
    void sync();
    return () => {
      stopped = true;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [id, call, refresh]);
  function open(roomId: string) {
    if (live.current === roomId) return;
    live.current = roomId;
    revision.current++;
    select(roomId);
    show(undefined);
    invited(undefined);
    preview(false);
    connection(false);
  }
  async function act(job: () => Promise<void>) {
    if (mutation.current) return false;
    mutation.current = true;
    revision.current++;
    wait(true);
    fail("");
    try {
      await job();
      return true;
    } catch (e) {
      fail(message(e));
      return false;
    } finally {
      mutation.current = false;
      revision.current++;
      wait(false);
    }
  }
  function path() {
    return "/" + id;
  }
  const cards =
    room?.board.elements.filter(
      (e) =>
        e.card.type !== "note" || !e.card.content.startsWith("Room recap\n"),
    ) ?? [];
  const recapText = (
    "Room recap\n" +
    cards.length +
    " teaching cards · " +
    (room?.messages.length ?? 0) +
    " recent messages\n" +
    cards
      .map((e) => (e.card.type === "note" ? e.card.content : e.card.title))
      .join("\n")
  ).slice(0, 1200);
  const selfAlias = room?.members.find((m) => m.id === room.self_id)?.alias;
  return (
    <div className="content live-center">
      <div className="rooms-studio">
        <header>
          <p className="rooms-studio-brand">CORTEX.</p>
          {!room ? (
            <h1 className="rooms-hero-title">Pull up a chair.</h1>
          ) : (
            <p className="rooms-note">Study table · invite-only workspace</p>
          )}
        </header>
        {error && (
          <p className="rooms-alert" role="alert">
            {error}
          </p>
        )}
        {!room && (
          <>
            <div className="rooms-lobby">
              <form
                className="rooms-sticky-yellow"
                onSubmit={(e) => {
                  e.preventDefault();
                  void act(async () => {
                    const r = await call<Models["RoomItem"]>("", "POST", {
                      title,
                      alias,
                    });
                    open(r.id);
                    await refresh();
                  });
                }}
              >
                <h2 className="rooms-hand-h2">Start a study table</h2>
                <label>
                  What are we cracking today?
                  <input
                    className="field"
                    aria-label="Room title"
                    value={title}
                    maxLength={70}
                    required
                    placeholder="e.g. Dijkstra before the internals"
                    onChange={(e) => name(e.target.value)}
                  />
                </label>
                <label>
                  Your name
                  <input
                    className="field"
                    aria-label="Display alias"
                    value={alias}
                    maxLength={30}
                    required
                    onChange={(e) => nick(e.target.value)}
                  />
                </label>
                <button className="btn rooms-btn-dark" disabled={busy}>
                  <Plus size={16} />
                  Create room
                </button>
              </form>
              <form
                className="rooms-ticket-cream"
                onSubmit={(e) => {
                  e.preventDefault();
                  void act(async () => {
                    const r = await call<Models["RoomItem"]>("/join", "POST", {
                      code: code.trim(),
                      alias,
                    });
                    inviteCode("");
                    open(r.id);
                    await refresh();
                  });
                }}
              >
                <h2 className="rooms-hand-h2">Got a ticket?</h2>
                <label>
                  Invitation code
                  <input
                    className="field"
                    value={code}
                    onChange={(e) => inviteCode(e.target.value)}
                    maxLength={64}
                    placeholder="Paste your code"
                    required
                  />
                </label>
                <hr className="rooms-ticket-divider" />
                <button
                  className="btn rooms-btn-green"
                  aria-label="Join private room"
                  disabled={busy || !alias.trim()}
                >
                  <KeyRound size={16} />
                  Join room
                </button>
              </form>
            </div>
            {list.length > 0 && (
              <section
                className="rooms-open-section"
                aria-label="Tables you left open"
              >
                <h2 className="rooms-open-heading">Tables you left open</h2>
                <div className="rooms-switcher">
                  {list.map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      className="rooms-table-chip"
                      aria-pressed={id === r.id}
                      disabled={busy}
                      onClick={() => open(r.id)}
                    >
                      <strong>{r.title}</strong>
                      <small>Rejoin · {r.host ? "Host" : "Member"}</small>
                    </button>
                  ))}
                </div>
              </section>
            )}
            <p className="rooms-note">
              Text chat, shared graph cards and two-person audio. No video or
              translated captions yet.
            </p>
          </>
        )}
        {id && !room && <p role="status">Loading room…</p>}
        {room && (
          <div className="rooms-active">
            <header className="rooms-banner">
              <div className="rooms-banner-meta">
                <h2>{room.title}</h2>
                <span className="rooms-pill" data-online={online} role="status">
                  <span className="rooms-dot" aria-hidden="true" />
                  {online ? "Room synchronized" : "Trying to reconnect…"}
                </span>
              </div>
              <div className="rooms-actions">
                {list.length > 1 && (
                  <button
                    type="button"
                    className="rooms-pill-dashed"
                    onClick={() => open("")}
                  >
                    Switch table
                  </button>
                )}
                {room.host ? (
                  <>
                    <button
                      type="button"
                      className="rooms-pill-dashed"
                      aria-label="Create single-use invitation"
                      disabled={busy}
                      onClick={() =>
                        act(async () => {
                          setCopied(false);
                          invited(
                            await call<Models["Invite"]>(
                              path() + "/invites",
                              "POST",
                            ),
                          );
                        })
                      }
                    >
                      <Copy size={15} />
                      Copy invite ticket
                    </button>
                    <button
                      type="button"
                      className="rooms-pill-blush"
                      disabled={busy}
                      onClick={() =>
                        act(async () => {
                          if (
                            !confirm(
                              "Close this room and delete its board and discussion?",
                            )
                          )
                            return;
                          await call(path(), "DELETE");
                          open("");
                          await refresh();
                        })
                      }
                    >
                      Close room
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    className="rooms-pill-blush"
                    disabled={busy}
                    onClick={() =>
                      act(async () => {
                        await call(path() + "/leave", "POST");
                        open("");
                        await refresh();
                      })
                    }
                  >
                    Leave room
                  </button>
                )}
              </div>
            </header>
            {invite && (
              <div className="rooms-invite">
                <div>
                  <strong>Single-use invite ticket</strong> · expires{" "}
                  {new Date(invite.expires_at).toLocaleTimeString()}
                  <div className="mt-2">
                    <code>{invite.code}</code>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn rooms-btn-dark"
                  onClick={() =>
                    void navigator.clipboard
                      .writeText(invite.code)
                      .then(() => setCopied(true))
                      .catch((e) => fail(message(e)))
                  }
                >
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                  {copied ? "Copied" : "Copy code"}
                </button>
              </div>
            )}
            <div className="rooms-workspace">
              <div className="rooms-chalk-canvas">
                <TeachingBoard
                  key={room.id}
                  items={room.board.elements}
                  room={room.id}
                  host={room.host}
                  account={account.id}
                  apply={async (change) => {
                    if (!online) return false;
                    const recorded = await act(async () => {
                      const updated = await call<Models["Board"]>(
                        path() + "/board",
                        "POST",
                        { revision: room.board.revision, change },
                      );
                      if (live.current === id) show({ ...room, board: updated });
                    });
                    if (!recorded) {
                      try {
                        const fresh = await call<Room>(path());
                        if (live.current === id) show(fresh);
                      } catch {}
                    }
                    return recorded;
                  }}
                />
                <div className="rooms-chalk-footer">
                  <button
                    type="button"
                    className="rooms-pill-dashed"
                    onClick={() => preview(!recap)}
                  >
                    <Sparkles size={15} />
                    {recap ? "Hide recap" : "Review room recap"}
                  </button>
                  <Link className="link" href="/exam">
                    Continue privately in exam practice →
                  </Link>
                </div>
                {recap && (
                  <article className="rooms-recap-card">
                    <h3>Room recap preview</h3>
                    <p className="rooms-recap-box">{recapText}</p>
                    <button
                      type="button"
                      className="btn rooms-btn-dark"
                      disabled={busy || !online}
                      onClick={() =>
                        act(async () => {
                          const board = await call<Models["Board"]>(
                            path() + "/board",
                            "POST",
                            {
                              revision: room.board.revision,
                              change: {
                                action: "add",
                                card: { type: "note", content: recapText },
                              },
                            },
                          );
                          show({ ...room, board });
                          preview(false);
                        })
                      }
                    >
                      Confirm recap on board
                    </button>
                  </article>
                )}
              </div>
              <aside className="rooms-talk-panel" aria-label="Table talk">
                <div className="rooms-talk-head">
                  <h2>Table talk</h2>
                  <span className="rooms-talk-count">
                    {room.members.length} at table
                  </span>
                </div>
                <details className="rooms-subpanel" open>
                  <summary>Members · {room.members.length}</summary>
                  <ul className="rooms-members">
                    {room.members.map((m) => (
                      <li key={m.id} className="rooms-member">
                        <span className="rooms-member-info">
                          <span className="rooms-avatar" aria-hidden="true">
                            {m.alias.slice(0, 2).toUpperCase()}
                          </span>
                          <strong>{m.alias}</strong>
                          {m.host && (
                            <span className="rooms-host-tag">Host</span>
                          )}
                        </span>
                        {room.host && !m.host && (
                          <button
                            type="button"
                            className="link"
                            disabled={busy}
                            onClick={() =>
                              act(async () => {
                                if (!confirm("Remove this member?")) return;
                                await call(
                                  path() + "/members/" + m.id,
                                  "DELETE",
                                );
                                show(await call<Room>(path()));
                              })
                            }
                          >
                            Remove {m.alias}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                </details>
                <div className="rooms-subpanel">
                  <RoomAudio
                    key={room.id + "/audio"}
                    room={room.id}
                    account={account.id}
                    peers={room.members.filter((m) => m.id !== room.self_id)}
                  />
                </div>
                <ol className="rooms-chat-list">
                  {room.messages.length === 0 ? (
                    <li className="rooms-chat-item">
                      No messages yet. Ask a question or share a hint below.
                    </li>
                  ) : (
                    room.messages.map((m) => (
                      <li
                        key={m.id}
                        className="rooms-chat-item"
                        data-self={m.alias === selfAlias}
                      >
                        <div className="rooms-chat-meta">
                          <strong>{m.alias}</strong>
                          <span>
                            {new Date(m.created_at).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>
                        {m.body}
                      </li>
                    ))
                  )}
                </ol>
                <form
                  className="rooms-composer"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void act(async () => {
                      await call(path() + "/messages", "POST", { body: chat });
                      compose("");
                      show(await call<Room>(path()));
                    });
                  }}
                >
                  <input
                    aria-label="Room message"
                    required
                    value={chat}
                    maxLength={1200}
                    placeholder="Write a message"
                    onChange={(e) => compose(e.target.value)}
                  />
                  <button
                    className="rooms-send-pill"
                    aria-label="Send message"
                    disabled={busy || !online || !chat.trim()}
                  >
                    <Send size={14} />
                    Send
                  </button>
                </form>
              </aside>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
