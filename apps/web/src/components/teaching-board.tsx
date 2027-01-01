"use client";
import { useRef, useState } from "react";
import { api, message, Models } from "@/lib/api";
import { Replay } from "./replay";
import { useStudent } from "./student";

type Element = Models["Element"];
type Card = Element["card"];
type Change = Models["BoardAction"]["change"];
export function TeachingBoard({
  items,
  apply,
  account,
  room,
  host,
}: {
  items: Element[];
  apply: (v: Change) => Promise<boolean>;
  account: string;
  room: string;
  host: boolean;
}) {
  const { catalog, profile } = useStudent();
  const [topic, setTopic] = useState("");
  const [privateQuiz, setQuiz] = useState<Models["Quiz"]>();
  const [choice, choose] = useState<number>();
  const [feedback, grade] = useState<Models["Grade"]>();
  const [note, text] = useState(""),
    [graph, edit] = useState(""),
    [title, name] = useState("Search example");
  const [running, busy] = useState(false),
    [error, fail] = useState(""),
    [trace, show] = useState<Models["Snapshot"]>();
  const [removed, remember] = useState<Card>();
  const [editing, setEditing] = useState<{ id: string; content: string }>();
  const noteVersion = useRef(0),
    graphVersion = useRef(0);
  const adding = useRef(false);
  const [pendingCard, setPendingCard] = useState(false);
  async function add(card: Card) {
    if (adding.current) return;
    adding.current = true;
    setPendingCard(true);
    const submittedNoteVersion = noteVersion.current;
    const submittedGraphVersion = graphVersion.current;
    try {
      if (await apply({ action: "add", card })) {
        // A server acknowledgement must not erase a draft typed while a
        // previous addition was pending (nor an unrelated graph/note draft).
        if (
          card.type === "note" &&
          noteVersion.current === submittedNoteVersion
        )
          text("");
        if (
          card.type === "graph" &&
          graphVersion.current === submittedGraphVersion
        )
          edit("");
      }
    } finally {
      adding.current = false;
      setPendingCard(false);
    }
  }
  async function algorithm(
    card: Extract<Card, { type: "graph" }>,
    method: "BFS" | "A*",
  ) {
    busy(true);
    fail("");
    show(undefined);
    try {
      show(
        await api<Models["Snapshot"]>(
          "/lab/run",
          "POST",
          { mode: "search", algorithm: method, graph: card.graph },
          account,
        ),
      );
    } catch (e) {
      fail(message(e));
    } finally {
      busy(false);
    }
  }
  return (
    <section className="space-y-4 room-board-content">
      <div className="room-board-heading">
        <h2>Teaching board</h2>
        <span>{items.length} cards</span>
      </div>
      <p className="room-board-caption">
        Arrange discussion notes and verified graph inputs. Graph traces come
        from the lab engine.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="room-board-cards" data-empty={items.length === 0}>
        {items.map((item, index) => (
          <article key={item.id} className="room-sticky-card break-words">
            <div className="room-sticky-index">
              <span>
                {String(index + 1).padStart(2, "0")} /{" "}
                {item.card.type === "note"
                  ? "Note"
                  : item.card.type === "graph"
                    ? "Graph"
                    : "Practice"}
              </span>
              <span aria-hidden="true">✳</span>
            </div>
            {item.card.type === "note" ? (
              editing?.id === item.id ? (
                <form
                  className="grid gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (
                      await apply({
                        action: "edit_note",
                        id: item.id,
                        content: editing.content,
                      })
                    )
                      setEditing(undefined);
                  }}
                >
                  <label>
                    Edit teaching note
                    <textarea
                      className="field"
                      required
                      maxLength={1200}
                      value={editing.content}
                      onChange={(e) =>
                        setEditing({ ...editing, content: e.target.value })
                      }
                    />
                  </label>
                  <button className="btn" disabled={!editing.content.trim()}>
                    Save note edit
                  </button>
                  <button
                    className="link"
                    type="button"
                    onClick={() => setEditing(undefined)}
                  >
                    Cancel note edit
                  </button>
                </form>
              ) : (
                <>
                  <p className="whitespace-pre-wrap">{item.card.content}</p>
                  <button
                    className="link"
                    onClick={() => {
                      if (item.card.type === "note")
                        setEditing({ id: item.id, content: item.card.content });
                    }}
                  >
                    Edit note
                  </button>
                </>
              )
            ) : item.card.type === "practice" ? (
              <>
                <h3>{item.card.title}</h3>
                <p>Answer privately using your enrolled course.</p>
                <button
                  className="btn"
                  disabled={running}
                  onClick={async () => {
                    busy(true);
                    fail("");
                    try {
                      setQuiz(
                        await api<Models["Quiz"]>(
                          "/rooms/" + room + "/quiz/" + item.id,
                          "POST",
                          undefined,
                          account,
                        ),
                      );
                      choose(undefined);
                      grade(undefined);
                    } catch (e) {
                      fail(message(e));
                    } finally {
                      busy(false);
                    }
                  }}
                >
                  Start private answer
                </button>
              </>
            ) : (
              <>
                <h3>{item.card.title}</h3>
                <p>
                  {item.card.graph.nodes.map((v) => v.id).join(", ")} ·{" "}
                  {item.card.graph.edges.length} edges
                </p>
                <div className="flex flex-wrap gap-2">
                  {(["BFS", "A*"] as const).map((method) => (
                    <button
                      className="btn"
                      disabled={running}
                      key={method}
                      onClick={() => {
                        const card = item.card;
                        if (card.type === "graph") void algorithm(card, method);
                      }}
                    >
                      Run {method}
                    </button>
                  ))}
                </div>
              </>
            )}
            <div className="flex flex-wrap gap-3 mt-3">
              <button
                className="link"
                disabled={
                  index === 0 || (item.card.type === "practice" && !host)
                }
                onClick={() =>
                  void apply({
                    action: "move",
                    id: item.id,
                    position: index - 1,
                  })
                }
              >
                Move up
              </button>
              <button
                className="link"
                disabled={
                  index === items.length - 1 ||
                  (item.card.type === "practice" && !host)
                }
                onClick={() =>
                  void apply({
                    action: "move",
                    id: item.id,
                    position: index + 1,
                  })
                }
              >
                Move down
              </button>
              <button
                className="link mt-3"
                disabled={item.card.type === "practice" && !host}
                onClick={async () => {
                  if (await apply({ action: "remove", id: item.id }))
                    remember(item.card);
                }}
              >
                Remove card
              </button>
            </div>
          </article>
        ))}
      </div>
      {items.length === 0 && (
        <p className="room-empty-board">
          The board is empty. Pin your first note below.
        </p>
      )}
      {host && (
        <form
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void add({
              type: "practice",
              title:
                "Practice · " +
                (
                  catalog.graph.nodes.find((n) => n.id === topic)?.title ??
                  "Course topic"
                ).slice(0, 57),
              topics: [topic],
            });
          }}
        >
          <label>
            Shared practice topic
            <select
              className="field"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              required
            >
              <option value="">Choose a topic</option>
              {catalog.graph.nodes
                .filter((n) => profile.subjects.includes(n.subject_id))
                .map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title}
                  </option>
                ))}
            </select>
          </label>
          <button className="btn" disabled={!topic || pendingCard}>
            Share practice question
          </button>
        </form>
      )}
      {privateQuiz && !feedback && (
        <form
          className="grid gap-2"
          aria-label="Private room practice"
          onSubmit={async (e) => {
            e.preventDefault();
            if (choice === undefined || running) return;
            busy(true);
            fail("");
            try {
              grade(
                await api<Models["Grade"]>(
                  "/quizzes/" + privateQuiz.id + "/attempts",
                  "POST",
                  { choices: [choice] },
                  account,
                ),
              );
            } catch (e) {
              fail(message(e));
            } finally {
              busy(false);
            }
          }}
        >
          <fieldset>
            <legend>{privateQuiz.questions[0].prompt}</legend>
            {privateQuiz.questions[0].choices.map((v, i) => (
              <label key={i}>
                <input
                  type="radio"
                  name="room-practice"
                  checked={choice === i}
                  onChange={() => choose(i)}
                />
                {v}
              </label>
            ))}
          </fieldset>
          <button className="btn" disabled={running || choice === undefined}>
            Check private answer
          </button>
        </form>
      )}
      {feedback && (
        <div aria-label="Private practice feedback">
          <h3>
            Private score {feedback.score} of {feedback.total}
          </h3>
          {feedback.feedback.map((x) => (
            <p key={x.topic}>
              {x.answer} · {x.explanation}
            </p>
          ))}
        </div>
      )}
      {removed && (
        <button
          className="btn"
          onClick={async () => {
            if (await apply({ action: "add", card: removed }))
              remember(undefined);
          }}
        >
          Restore last removed card
        </button>
      )}
      <form
        className="grid gap-2 room-note-form"
        onSubmit={(e) => {
          e.preventDefault();
          void add({ type: "note", content: note });
        }}
      >
        <h3>Add a card</h3>
        <label>
          Teaching note
          <textarea
            className="field"
            rows={3}
            required
            maxLength={1200}
            value={note}
            onChange={(e) => {
              noteVersion.current++;
              text(e.target.value);
            }}
          />
        </label>
        <button className="btn" disabled={!note.trim() || pendingCard}>
          Add note
        </button>
        {pendingCard && (
          <p className="room-board-caption" role="status">
            Saving card… You can keep editing your next draft.
          </p>
        )}
      </form>
      <details>
        <summary>Add a graph card</summary>
        <form
          className="grid gap-2 mt-3"
          onSubmit={(e) => {
            e.preventDefault();
            try {
              void add({ type: "graph", title, graph: JSON.parse(graph) });
              fail("");
            } catch {
              fail("Enter valid graph JSON first.");
            }
          }}
        >
          <label>
            Graph title
            <input
              className="field"
              required
              maxLength={70}
              value={title}
              onChange={(e) => name(e.target.value)}
            />
          </label>
          <label>
            Graph definition
            <textarea
              className="field font-mono"
              rows={7}
              required
              maxLength={24000}
              value={graph}
              onChange={(e) => {
                graphVersion.current++;
                edit(e.target.value);
              }}
              placeholder="Paste the graph object exported from the AI Lab."
            />
          </label>
          <button className="btn" disabled={!graph.trim() || pendingCard}>
            Add graph
          </button>
        </form>
      </details>
      {trace &&
        (trace.error ? (
          <p role="alert">{trace.error}</p>
        ) : (
          <Replay key={trace.id} r={trace} />
        ))}
    </section>
  );
}
