"use client";
import { UsersRound as HeadingIcon } from "lucide-react";
import { WorkspaceHeading } from "./workspace-heading";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { api, ApiError, message, Models } from "@/lib/api";
import { useStudent } from "./student";
import { TeachingBoard } from "./teaching-board";
import { RoomAudio } from "./room-audio";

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
    [busy, wait] = useState(false);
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
  return (
    <div className="content live-center">
      <WorkspaceHeading icon={HeadingIcon} section="Tools / Collaboration" title="Study rooms" description="Invite your study partners and work through problems together."/>
      <p>
        Host an invitation-only study space with shared graph cards and text
        discussion.
      </p>
      <p>
        Direct audio is available between two members on a reachable network.
        Video and translated captions remain unavailable.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="grid gap-4 md:grid-cols-2 py-4">
        <form
          className="grid gap-3 rounded-xl border p-4"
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
          <label>
            Room title
            <input
              className="field"
              value={title}
              maxLength={70}
              required
              onChange={(e) => name(e.target.value)}
            />
          </label>
          <label>
            Display alias
            <input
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
          className="grid gap-3 rounded-xl border p-4"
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
          <label>
            Invitation code
            <input
              className="field"
              value={code}
              onChange={(e) => inviteCode(e.target.value)}
              maxLength={64}
              required
            />
          </label>
          <button className="btn" disabled={busy || !alias.trim()}>
            Join private room
          </button>
        </form>
      </div>
      <div className="flex flex-wrap gap-2">
        {list.map((r) => (
          <button
            key={r.id}
            className="btn"
            disabled={busy}
            onClick={() => open(r.id)}
          >
            {r.title}
          </button>
        ))}
      </div>
      {id && !room && <p role="status">Loading room…</p>}
      {room && (
        <div className="space-y-6 my-6">
          <header>
            <h2>{room.title}</h2>
            <p role="status">
              {online ? "Room synchronized" : "Trying to reconnect…"}
            </p>
          </header>
          <details open>
            <summary>Members · {room.members.length}</summary>
            <ul>
              {room.members.map((m) => (
                <li
                  key={m.id}
                  className="flex flex-wrap gap-3 items-center py-2"
                >
                  {m.alias}
                  {m.host ? " · host" : ""}
                  {room.host && !m.host && (
                    <button
                      className="link"
                      disabled={busy}
                      onClick={() =>
                        act(async () => {
                          if (!confirm("Remove this member?")) return;
                          await call(path() + "/members/" + m.id, "DELETE");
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
          <div className="flex flex-wrap gap-2">
            {room.host ? (
              <>
                <button
                  className="btn"
                  disabled={busy}
                  onClick={() =>
                    act(async () =>
                      invited(
                        await call<Models["Invite"]>(
                          path() + "/invites",
                          "POST",
                        ),
                      ),
                    )
                  }
                >
                  Create single-use invitation
                </button>
                <button
                  className="btn"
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
                className="btn"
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
          {invite && (
            <div className="space-y-2">
              <p>
                Invitation expires{" "}
                {new Date(invite.expires_at).toLocaleTimeString()}
              </p>
              <code className="break-all">{invite.code}</code>
              <button
                className="link ml-3"
                onClick={() =>
                  void navigator.clipboard
                    .writeText(invite.code)
                    .catch((e) => fail(message(e)))
                }
              >
                Copy code
              </button>
            </div>
          )}
          <RoomAudio
            key={room.id + "/audio"}
            room={room.id}
            account={account.id}
            peers={room.members.filter((m) => m.id !== room.self_id)}
          />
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
          <section>
            <h2>Discussion</h2>
            <ol className="space-y-2 my-4">
              {room.messages.map((m) => (
                <li key={m.id} className="break-words">
                  <strong>{m.alias}</strong> · {m.body}
                </li>
              ))}
            </ol>
            <form
              className="grid gap-2"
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
                Room message
                <input
                  className="field"
                  required
                  value={chat}
                  maxLength={1200}
                  onChange={(e) => compose(e.target.value)}
                />
              </label>
              <button
                className="btn"
                disabled={busy || !online || !chat.trim()}
              >
                Send message
              </button>
            </form>
          </section>
          <button className="btn" onClick={() => preview(!recap)}>
            {recap ? "Hide recap" : "Review room recap"}
          </button>
          {recap && (
            <article>
              <h3>Room recap preview</h3>
              <p className="whitespace-pre-wrap">{recapText}</p>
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
          <p>
            <Link className="link" href="/exam">
              Continue privately in exam practice →
            </Link>
          </p>
        </div>
      )}
    </div>
  );
}
