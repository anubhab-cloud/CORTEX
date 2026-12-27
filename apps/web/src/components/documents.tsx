"use client";
import { useCallback, useEffect, useState } from "react";
import { api, base, message, Models } from "@/lib/api";
import { useStudent } from "./student";
type Doc = Models["Document"];
type Citation = Models["Citation"];

export function Documents() {
  const { account } = useStudent();
  const [docs, setDocs] = useState<Doc[]>([]),
    [selected, select] = useState<Doc>();
  const [page, setPage] = useState<Citation>(),
    [hits, results] = useState<Citation[]>();
  const [query, update] = useState(""),
    [error, fail] = useState(""),
    [file, choose] = useState<File>(),
    [busy, wait] = useState(false);
  const read = useCallback(
    <T,>(path: string) =>
      api<T>("/documents" + path, "GET", undefined, account.id),
    [account.id],
  );
  useEffect(() => {
    let active = true;
    read<Doc[]>("")
      .then((v) => {
        if (active) setDocs(v);
      })
      .catch((e) => {
        if (active) fail(message(e));
      });
    return () => {
      active = false;
    };
  }, [read]);
  async function act(work: () => Promise<void>) {
    wait(true);
    fail("");
    try {
      await work();
    } catch (e) {
      fail(message(e));
    } finally {
      wait(false);
    }
  }
  function open(d: Doc, n: number) {
    void act(async () => {
      const v = await read<Citation>("/" + d.id + "/pages/" + n);
      if (selected?.id !== d.id) results(undefined);
      select(d);
      setPage(v);
    });
  }
  return (
    <section className="my-8" id="documents">
      <h2>Private notes library</h2>
      <p>
        Upload a text-based PDF up to 2 MB and 30 pages. Extracted text stays in
        your CORTEX account.
      </p>
      <form
        className="my-4 space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void act(async () => {
            if (!file) return;
            if (file.size > 2_000_000) {
              fail("The PDF exceeds 2 MB.");
              return;
            }
            const response = await fetch(
              base +
                "/documents?name=" +
                encodeURIComponent(file.name.slice(0, 100)),
              {
                credentials: "include",
                method: "POST",
                headers: {
                  "Content-Type": "application/pdf",
                  "X-Cortex": "web",
                  "X-Account": account.id,
                },
                body: file,
                signal: AbortSignal.timeout(15000),
              },
            );
            if (!response.ok) {
              fail(
                response.status === 409
                  ? "Document limit reached. Delete a document before uploading."
                  : "This PDF could not be processed. Check its size, page count and text layer.",
              );
              return;
            }
            const d: Doc = await response.json();
            const first = await read<Citation>("/" + d.id + "/pages/1");
            setDocs((previous) => [d, ...previous]);
            select(d);
            setPage(first);
            results(undefined);
          });
        }}
      >
        <label>
          PDF{" "}
          <input
            aria-label="PDF file"
            type="file"
            accept=".pdf,application/pdf"
            onChange={(e) => choose(e.target.files?.[0])}
          />
        </label>
        <button className="btn" disabled={!file || busy}>
          Upload PDF
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      <p>
        Saved assistant replies may still contain excerpts from deleted PDFs.
      </p>
      <button
        className="btn secondary"
        disabled={busy}
        onClick={() => {
          if (
            confirm(
              "Remove PDF excerpts from all saved private-source assistant replies?",
            )
          ) {
            void act(() =>
              api<void>(
                "/conversations/private-source-replies",
                "DELETE",
                undefined,
                account.id,
              ),
            );
          }
        }}
      >
        Remove saved PDF excerpts
      </button>
      {busy && <p role="status">Working with your documents…</p>}
      {docs.length === 0 && <p>No uploaded documents.</p>}
      <ul>
        {docs.map((d) => (
          <li className="flex flex-wrap items-center gap-3 py-2" key={d.id}>
            <button className="link" disabled={busy} onClick={() => open(d, 1)}>
              {d.name} · {d.pages} pages
            </button>
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                act(async () => {
                  if (!confirm("Delete this document and its extracted text?"))
                    return;
                  await api(
                    "/documents/" + d.id,
                    "DELETE",
                    undefined,
                    account.id,
                  );
                  setDocs(docs.filter((item) => item.id !== d.id));
                  if (selected?.id === d.id) {
                    select(undefined);
                    setPage(undefined);
                    results(undefined);
                  }
                })
              }
            >
              Delete
            </button>
          </li>
        ))}
      </ul>
      {selected && page && (
        <article className="my-4">
          <h3>{selected.name}</h3>
          <p>
            Page {page.page} of {selected.pages} · processed in{" "}
            {selected.duration_ms} ms
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              className="btn"
              disabled={page.page <= 1 || busy}
              onClick={() => open(selected, page.page - 1)}
            >
              Previous page
            </button>
            <button
              className="btn"
              disabled={page.page >= selected.pages || busy}
              onClick={() => open(selected, page.page + 1)}
            >
              Next page
            </button>
          </div>
          <p className="whitespace-pre-wrap break-words py-4">
            {page.excerpt || "No extractable text on this page."}
          </p>
          <form
            className="grid gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void act(async () =>
                results(
                  await read<Citation[]>(
                    "/" +
                      selected.id +
                      "/search?q=" +
                      encodeURIComponent(query),
                  ),
                ),
              );
            }}
          >
            <label>
              Find evidence{" "}
              <input
                className="field"
                required
                maxLength={250}
                value={query}
                onChange={(e) => update(e.target.value)}
              />
            </label>
            <button className="btn" disabled={busy}>
              Find passages
            </button>
          </form>
          {hits && (
            <div className="py-3">
              {hits.length === 0 ? (
                <p>No matching evidence in this document.</p>
              ) : (
                hits.map((h, i) => (
                  <blockquote className="my-4" key={i}>
                    <button
                      className="link"
                      disabled={busy}
                      onClick={() => open(selected, h.page)}
                    >
                      {h.name} · page {h.page}
                    </button>
                    <p className="break-words">{h.excerpt}</p>
                  </blockquote>
                ))
              )}
            </div>
          )}
        </article>
      )}
    </section>
  );
}
