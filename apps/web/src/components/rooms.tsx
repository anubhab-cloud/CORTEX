"use client";
import {
  Check,
  Copy,
  KeyRound,
  MessageSquare,
  Plus,
  Send,
  Sparkles,
  ArrowLeft,
  Headphones,
  LogOut,
  UsersRound,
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
    <div className="content live-center rooms-studio">
      {!id && (
        <div className="rooms-lobby-heading">
          <div className="rooms-kicker">
            <UsersRound size={17} aria-hidden="true" /> CORTEX / Study rooms
          </div>
          <h1>Pull up a chair.</h1>
          <p>
            Bring a question, invite your study partners, and work it out
            together.
          </p>
        </div>
      )}
      {error && (
        <p className="rooms-alert" role="alert">
          {error}
        </p>
      )}
      {!id && (
        <>
          <div className="rooms-lobby">
            <form
              className="rooms-card rooms-create"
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
              <div className="rooms-card-head">
                <span className="rooms-card-icon" aria-hidden="true">
                  <Plus size={18} />
                </span>
                <div>
                  <h3>Start a study table</h3>
                  <p>Create a private board and invite peers.</p>
                </div>
              </div>
              <label>
                <span>What are we cracking today?</span>
                <input
                  aria-label="Room title"
                  className="field"
                  value={title}
                  maxLength={70}
                  required
                  placeholder="e.g. A* & Graph Search Sprint"
                  onChange={(e) => name(e.target.value)}
                />
              </label>
              <label>
                <span>Your name</span>
                <input
                  aria-label="Display alias"
                  className="field"
                  value={alias}
                  maxLength={30}
                  required
                  onChange={(e) => nick(e.target.value)}
                />
              </label>
              <button className="btn" disabled={busy}>
                Create room
              </button>
            </form>
            <form
              className="rooms-card rooms-ticket"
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
              <div className="rooms-card-head">
                <span className="rooms-card-icon" aria-hidden="true">
                  <KeyRound size={18} />
                </span>
                <div>
                  <h3>Got a ticket?</h3>
                  <p>Enter a single-use code shared by a host.</p>
                </div>
              </div>
              <label>
                Invitation code
                <input
                  className="field"
                  value={code}
                  onChange={(e) => inviteCode(e.target.value)}
                  maxLength={64}
                  placeholder="Paste invitation code"
                  required
                />
              </label>
              <button
                className="btn secondary"
                aria-label="Join private room"
                disabled={busy || !alias.trim()}
              >
                Join room
              </button>
            </form>
          </div>
          {list.length > 0 && (
            <div className="rooms-switcher" aria-label="Your study rooms">
              <h2 className="rooms-switcher-label">Tables you left open</h2>
              {list.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  className="rooms-tab"
                  aria-pressed={id === r.id}
                  disabled={busy}
                  onClick={() => open(r.id)}
                >
                  <strong>{r.title}</strong>
                  <span className="rooms-tab-badge">
                    Rejoin · {r.host ? "Host" : "Member"}
                  </span>
                </button>
              ))}
            </div>
          )}
          {list.length === 0 && (
            <p className="rooms-note rooms-empty-lobby">
              No open tables yet. Create a study table or join with your
              invitation.
            </p>
          )}
          <p className="rooms-note rooms-footnote">
            Text chat, shared graph cards and two-person audio. No video or
            translated captions yet.
          </p>
        </>
      )}
      {id && !room && <p role="status">Loading room…</p>}
      {id && !room && (
        <button className="rooms-back" type="button" onClick={() => open("")}>
          Back to tables
        </button>
      )}
      {room && (
        <div className="rooms-active">
          <button
            className="rooms-back"
            type="button"
            disabled={busy}
            onClick={() => open("")}
          >
            <ArrowLeft size={15} /> All tables
          </button>
          <div className="rooms-banner">
            <div className="rooms-banner-meta">
              <h1>{room.title}</h1>
              <div className="rooms-status-row">
                <span className="rooms-pill" data-online={online} role="status">
                  <span className="rooms-dot" aria-hidden="true" />
                  {online ? "Room synchronized" : "Trying to reconnect…"}
                </span>
                <span>{room.members.length} members</span>
              </div>
            </div>
            <div className="rooms-actions">
              <a href="#room-audio-controls" className="btn rooms-audio-action">
                <Headphones size={16} /> Room audio
              </a>
              {room.host ? (
                <>
                  <button
                    className="btn rooms-ticket-action"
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
                    <Copy size={16} /> Invite ticket
                  </button>
                  <button
                    className="btn rooms-leave-action"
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
                    <LogOut size={15} /> Close room
                  </button>
                </>
              ) : (
                <button
                  className="btn rooms-leave-action"
                  disabled={busy}
                  onClick={() =>
                    act(async () => {
                      await call(path() + "/leave", "POST");
                      open("");
                      await refresh();
                    })
                  }
                >
                  <LogOut size={15} /> Leave room
                </button>
              )}
            </div>
          </div>
          {invite && (
            <div className="rooms-invite">
              <div>
                <strong>Single-use invitation</strong> · expires{" "}
                {new Date(invite.expires_at).toLocaleTimeString()}
                <div className="mt-2">
                  <code>{invite.code}</code>
                </div>
              </div>
              <button
                className="btn secondary"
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
            <div className="rooms-stage">
              <div className="rooms-panel rooms-board">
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
                      if (live.current === id)
                        show({ ...room, board: updated });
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
              </div>
              <div className="rooms-panel rooms-recap">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    className="btn secondary"
                    onClick={() => preview(!recap)}
                  >
                    <Sparkles size={16} />
                    {recap ? "Hide recap" : "Review room recap"}
                  </button>
                  <Link className="link" href="/exam">
                    Continue privately in exam practice →
                  </Link>
                </div>
                {recap && (
                  <article className="space-y-3">
                    <h3>Room recap preview</h3>
                    <p className="rooms-recap-box">{recapText}</p>
                    <button
                      className="btn"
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
            </div>
            <aside className="rooms-rail" aria-label="Room collaboration">
              <section className="rooms-panel rooms-talk">
                <div className="rooms-card-head">
                  <span className="rooms-card-icon" aria-hidden="true">
                    <MessageSquare size={17} />
                  </span>
                  <div>
                    <h2>Table talk</h2>
                    <p>
                      {room.messages.length} message
                      {room.messages.length === 1 ? "" : "s"}
                    </p>
                  </div>
                </div>
                <ol className="rooms-chat-list">
                  {room.messages.length === 0 ? (
                    <li className="rooms-note">
                      No messages yet. Share a hint or question below.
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
                        <p className="rooms-chat-body">{m.body}</p>
                      </li>
                    ))
                  )}
                </ol>
                <form
                  className="rooms-message-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void act(async () => {
                      await call(path() + "/messages", "POST", { body: chat });
                      compose("");
                      show(await call<Room>(path()));
                    });
                  }}
                >
                  <label>
                    <span className="sr-only">Room message</span>
                    <input
                      className="field"
                      required
                      value={chat}
                      maxLength={1200}
                      placeholder="Write a message to the room…"
                      onChange={(e) => compose(e.target.value)}
                    />
                  </label>
                  <button
                    className="btn"
                    aria-label="Send message"
                    disabled={busy || !online || !chat.trim()}
                  >
                    <Send size={15} />
                    <span>Send</span>
                  </button>
                </form>
              </section>
              <section className="rooms-panel">
                <details open>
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
              </section>
              <section
                id="room-audio-controls"
                className="rooms-panel rooms-audio-panel"
              >
                <RoomAudio
                  key={room.id + "/audio"}
                  room={room.id}
                  account={account.id}
                  peers={room.members.filter((m) => m.id !== room.self_id)}
                />
              </section>
            </aside>
          </div>
        </div>
      )}
    </div>
  );
}
