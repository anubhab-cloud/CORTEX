"use client";
import { Component as Boundary, useEffect, useRef } from "react";
import { Replay } from "./replay";
import Link from "next/link";
import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";
import highlight from "rehype-highlight";
import katex from "katex";
import "katex/dist/katex.min.css";
import "highlight.js/styles/github.css";
import { ArrowUpRight, ChevronDown, Columns2, LibraryBig } from "lucide-react";
import { Models } from "@/lib/api";
import { ids } from "@/lib/sections";

function Formula({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (ref.current)
      katex.render(text.slice(0, 1500), ref.current, {
        throwOnError: false,
        trust: false,
        maxSize: 10,
        maxExpand: 100,
        strict: "error",
      });
  }, [text]);
  return <span className="formula" ref={ref} />;
}
export function Rich({ text }: { text: string }) {
  return (
    <div className="rich">
      <Markdown
        skipHtml
        disallowedElements={[
          "img",
          "a",
          "input",
          "video",
          "audio",
          "iframe",
          "script",
          "style",
        ]}
        unwrapDisallowed
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[highlight]}
        components={{
          code({ className, children }) {
            return className?.includes("language-math") ? (
              <Formula text={String(children)} />
            ) : (
              <code className={className}>{children}</code>
            );
          },
          table({ children }) {
            return (
              <div className="overflow-auto">
                <table>{children}</table>
              </div>
            );
          },
        }}
      >
        {text}
      </Markdown>
    </div>
  );
}
type Component = Models["Message"]["components"][number];
class SafeCard extends Boundary<{ children: React.ReactNode }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <p>Card unavailable.</p> : this.props.children;
  }
}
export function Card(props: Parameters<typeof RenderCard>[0]) {
  return (
    <SafeCard>
      <RenderCard {...props} />
    </SafeCard>
  );
}
function RenderCard({
  block,
  decide,
  busy,
  navigate,
}: {
  block: Component;
  decide: (id: string, action: string) => void;
  busy: boolean;
  navigate: () => void;
}) {
  if (block.schema_version !== 1) return <p>Unsupported card version.</p>;
  if (block.type === "laboratory")
    return (
      <>
        <Replay r={block.snapshot} />
        <Link
          className="resultLink"
          href={"/lab?trace=" + block.run}
          onClick={navigate}
        >
          Open in laboratory →
        </Link>
      </>
    );
  if (block.type === "sources")
    return (
      <section className="evidence-index" aria-label="Source passages">
        <header className="response-section-heading"><LibraryBig size={16} aria-hidden="true"/><strong>Source passages</strong><span>{block.sources.length}</span></header>
        {!block.sources.length && <p>Sources no longer available.</p>}
        {block.sources.map((s, i) => {
          const [first, ...rest] = s.excerpt.split("\n");
          const excerpt = rest.length && first.endsWith("• " + s.section) ? rest.join("\n") : s.excerpt;
          return <details className="source evidence-entry" key={s.id} open={i === 0}>
            <summary>
              <span className="evidence-number" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
              <span className="evidence-name">{s.title} <span>· {s.section}</span></span>
              <ChevronDown size={16} aria-hidden="true"/>
            </summary>
            <div className="evidence-body">
              <blockquote>{excerpt}</blockquote>
              <div className="evidence-foot"><small>{s.subject_id} · Synthetic course · v{s.version}{s.page != null ? " · p. " + s.page : ""}</small>
                <Link onClick={navigate} className="link" href={"/learn?topic=" + encodeURIComponent(s.topic_id)}>
                  Open lesson <ArrowUpRight size={14} aria-hidden="true"/>
                </Link>
              </div>
            </div>
          </details>;
        })}
      </section>
    );
  if (block.type === "comparison")
    return (
      <section className="answer-comparison" aria-label="Topic comparison">
        <header className="response-section-heading"><Columns2 size={16} aria-hidden="true"/><strong>Side by side</strong></header>
        <dl className="comparison-pairs">
          {block.rows.map(([a, b], i) => (
            <div key={i}><dt><span aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>{a}</dt><dd>{b}</dd></div>
          ))}
        </dl>
      </section>
    );
  if (block.type === "confirmation")
    return (
      <section className="source">
        <strong>{block.label}</strong>
        {block.status === "pending" ? (
          <>
            <p>Expires at {new Date(block.expires_at).toLocaleTimeString()}</p>
            <div className="flex flex-wrap gap-2">
              <button
                className="btn"
                disabled={busy}
                onClick={() => decide(block.id, "confirm")}
              >
                Confirm
              </button>
              <button
                className="btn secondary"
                disabled={busy}
                onClick={() => decide(block.id, "cancel")}
              >
                Cancel
              </button>
            </div>
          </>
        ) : (
          <p>Action {block.status}</p>
        )}
      </section>
    );
  if (
    [
      "topic",
      "subject",
      "navigation",
      "graph",
      "revision",
      "progress",
    ].includes(block.type) &&
    "page" in block &&
    [...ids, "assistant"].some((id) => id === block.page)
  )
    return (
      <Link
        className="resultLink"
        onClick={navigate}
        href={
          "/" +
          block.page +
          (block.topic
            ? "?topic=" + encodeURIComponent(block.topic)
            : block.subject
              ? "?subject=" + encodeURIComponent(block.subject)
              : "")
        }
      >
        {block.label} <ArrowUpRight size={16} />
      </Link>
    );
  if ("text" in block) {
    if (block.type === "math") return <Formula text={block.text} />;
    if (block.type === "code") return <pre>{block.text}</pre>;
    return <Rich text={block.text} />;
  }
  return <p>Card unavailable.</p>;
}
