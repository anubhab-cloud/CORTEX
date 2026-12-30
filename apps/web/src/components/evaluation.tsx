"use client";
import { ClipboardCheck as HeadingIcon } from "lucide-react";
import { WorkspaceHeading } from "./workspace-heading";
import { useState, useEffect } from "react";
import { Models, api, message } from "@/lib/api";
import { download } from "./replay";
import { useStudent } from "./student";
export function Evaluation() {
  const { account } = useStudent();
  const [error, fail] = useState("");
  const [bench, record] = useState<Record<string, number>>();
  const [benchError, failBench] = useState("");
  const [benchRetry, retryBench] = useState(0);
  const [report, setReport] = useState<Models["Report"]>();
  const [running, setRunning] = useState(false);
  const [statsError, setStatsError] = useState("");
  const [statsRetry, retryStats] = useState(0);
  async function runCases() {
    setRunning(true);
    fail("");
    setReport(undefined);
    try {
      setReport(
        await api<Models["Report"]>(
          "/evaluation/cases",
          "GET",
          undefined,
          account.id,
        ),
      );
    } catch (e) {
      fail(message(e));
    } finally {
      setRunning(false);
    }
  }
  useEffect(() => {
    let active=true;
    api<Record<string, number>>("/lab/benchmark", "GET", undefined, account.id)
      .then((value) => { if(active) record(value); })
      .catch((e) => { if(active) failBench(message(e)); });
    return () => {active=false;};
  }, [account.id, benchRetry]);
  const [data, set] =
    useState<[Models["Evaluation"], Models["Usage"], Models["Availability"]]>();

  useEffect(() => {
    let active = true;
    const get = <T,>(path: string) =>
      api<T>("/ai/" + path, "GET", undefined, account.id);
    Promise.all([
      get<Models["Evaluation"]>("evaluation"),
      get<Models["Usage"]>("usage"),
      get<Models["Availability"]>("status"),
    ])
      .then((value) => {
        if (active) {
          set(value);
          setStatsError("");
        }
      })
      .catch((e) => {
        if (active) setStatsError(message(e));
      });
    return () => {
      active = false;
    };
  }, [account.id, statsRetry]);
  const score = data?.[0],
    u = data?.[1],
    status = data?.[2];
  return (
    <div className="content">
      <WorkspaceHeading icon={HeadingIcon} section="Tools / Evaluation" title="Assistant checks" description="Inspect real execution results, source retrieval, and open verification gates."/>
      <article>
        <h2>Cross-stage evaluation</h2>
        <p>
          The local suite runs search, logic and planning cases. Other
          categories show their verification status.
        </p>
        <button className="btn" disabled={running} onClick={runCases}>
          {running ? "Running cases…" : "Run local evaluation"}
        </button>
        {error && <p role="alert">{error}</p>}
        {report && (
          <>
            <p>
              {report.cases.filter((c) => c.status === "pass").length} passed ·{" "}
              {report.cases.filter((c) => c.status === "fail").length} failed ·{" "}
              {report.cases.filter((c) => c.duration_us == null).length} without
              a local run
            </p>
            <button className="link" onClick={() => download(report)}>
              Export case results
            </button>
            {Array.from(new Set(report.cases.map((c) => c.category))).map(
              (category) => (
                <details key={category}>
                  <summary>{category}</summary>
                  <ul className="space-y-3">
                    {report.cases
                      .filter((c) => c.category === category)
                      .map((c, i) => (
                        <li key={i}>
                          <strong>{c.name}</strong>
                          <p>{c.input}</p>
                          <p>Expected · {c.expected}</p>
                          {c.actual != null && (
                            <p>
                              Observed · {c.actual} · {c.duration_us} µs
                            </p>
                          )}
                          <p>{c.status}</p>
                        </li>
                      ))}
                  </ul>
                </details>
              ),
            )}
          </>
        )}
      </article>
      {!bench && (
        <article>
          <h2>Laboratory · v1</h2>
          {benchError ? <><p role="alert">Benchmark unavailable: {benchError}</p><button className="link" onClick={() => { failBench(""); retryBench((n) => n+1); }}>Retry benchmark</button></> : <p role="status">Running deterministic benchmarks…</p>}
        </article>
      )}
      {bench && (
        <article>
          <h2>Laboratory · v1</h2>
          <p>Deterministic examples · {(bench.ns / 1e6).toFixed(2)} ms</p>
          {Object.entries(bench)
            .filter(([k]) => k !== "ns")
            .map(([k, v]) => (
              <p key={k}>
                {k} · {v}/1
              </p>
            ))}
          <button
            className="link"
            onClick={() => download({ version: 1, bench })}
          >
            Export benchmark
          </button>
        </article>
      )}
      {!data && (
        <article>
          <h2>Assistant activity and routing</h2>
          <p role="status">
            {statsError || "Loading optional assistant statistics…"}
          </p>
          {statsError && (
            <button
              className="link"
              onClick={() => {
                setStatsError("");
                retryStats((n) => n + 1);
              }}
            >
              Retry statistics
            </button>
          )}
        </article>
      )}
      {score && (
        <article>
          <h2>
            {score.passed} of {score.total} routing cases passed
          </h2>
          <p>
            These questions check intent, language and named topics. Answer
            accuracy and translation quality still need live review.
          </p>
          <div className="flex flex-wrap gap-4 my-4">
            {Object.entries(score.languages).map(([k, v]) => (
              <span key={k}>
                <b>{k.toUpperCase()}</b> · {v}
              </span>
            ))}
          </div>
          {score.failures.length > 0 && (
            <p>Failed cases {score.failures.join(", ")}</p>
          )}
        </article>
      )}
      {u && (
        <article>
          <h2>Your activity today</h2>
          <p>
            {u.requests} requests · {u.failures} failures · UTC
          </p>
          <dl className="my-4">
            {Object.entries({
              "Input tokens": u.input_tokens,
              "Output tokens": u.output_tokens,
              "Embedding tokens": u.embedding_tokens,
              "Reserved tokens": u.reserved_tokens,
              "Estimated cost": "$" + u.estimated_usd.toFixed(6),
              "First answer (ms)": u.average_first_ms,
              "Retrieval (ms)": u.average_retrieval_ms,
              "Tool calls (ms)": u.average_tool_ms,
              "Total (ms)": u.average_total_ms,
            }).map(([key, value]) => (
              <div
                key={key}
                className="flex justify-between border-b border-[var(--line)] py-2"
              >
                <dt>{key}</dt>
                <dd>{value ?? "—"}</dd>
              </div>
            ))}
          </dl>
          <p>
            Times are averages. A dash means no measurement. Estimates exclude
            indexing and may differ from billing.
          </p>
        </article>
      )}
      {status && (
        <p className="py-4">
          {status.model} · {status.state} · {status.chunks} indexed passages
        </p>
      )}
    </div>
  );
}
