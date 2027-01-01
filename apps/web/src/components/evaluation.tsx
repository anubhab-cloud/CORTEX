"use client";
import {
  ClipboardCheck,
  FlaskConical,
  Route,
  ChartNoAxesCombined,
  ArrowDownToLine,
  CircleHelp,
  Play,
} from "lucide-react";
import "./evaluation.css";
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
    let active = true;
    api<Record<string, number>>("/lab/benchmark", "GET", undefined, account.id)
      .then((value) => {
        if (active) record(value);
      })
      .catch((e) => {
        if (active) failBench(message(e));
      });
    return () => {
      active = false;
    };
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
    <div className="content evaluation-board">
      <header className="evaluation-heading">
        <div>
          <p className="evaluation-kicker">
            <ClipboardCheck size={17} aria-hidden="true" /> Tools / Evaluation
          </p>
          <h1>Assistant checks</h1>
          <p className="evaluation-description">
            Inspect real execution results, source retrieval, and open
            verification gates.
          </p>
        </div>
        {status && (
          <div
            className="evaluation-provider"
            role="group"
            aria-label="Provider status"
          >
            <small>Provider / index</small>
            <strong>{status.state}</strong>
            <span>{status.chunks} indexed passages</span>
          </div>
        )}
      </header>
      <div className="evaluation-grid">
        <article className="evaluation-card evaluation-suite">
          <div className="evaluation-card-heading">
            <span className="evaluation-icon evaluation-yellow">
              <ClipboardCheck size={24} aria-hidden="true" />
            </span>
            <div>
              <span className="evaluation-label">01 / Local quality</span>
              <h2>Cross-stage evaluation</h2>
            </div>
          </div>
          <p>
            The local suite runs search, logic and planning cases. Other
            categories show their verification status.
          </p>
          <button
            className="btn evaluation-run"
            disabled={running}
            onClick={runCases}
          >
            <Play size={18} aria-hidden="true" />{" "}
            {running ? "Running cases…" : "Run local evaluation"}
          </button>
          {error && <p role="alert">{error}</p>}
          {report && (
            <>
              <div
                className="evaluation-result-totals"
                role="group"
                aria-label="Case results"
              >
                <span className="evaluation-result-pass">
                  <b>
                    {report.cases.filter((c) => c.status === "pass").length}
                  </b>{" "}
                  passed
                </span>
                {" · "}
                <span className="evaluation-result-fail">
                  <b>
                    {report.cases.filter((c) => c.status === "fail").length}
                  </b>{" "}
                  failed
                </span>
                {" · "}
                <span>
                  <b>
                    {report.cases.filter((c) => c.duration_us == null).length}
                  </b>{" "}
                  without a local run
                </span>
              </div>
              <button className="link" onClick={() => download(report)}>
                <ArrowDownToLine size={16} aria-hidden="true" /> Export case
                results
              </button>
              {Array.from(new Set(report.cases.map((c) => c.category))).map(
                (category) => (
                  <details key={category}>
                    <summary>
                      {category}
                      <span>
                        {
                          report.cases.filter((c) => c.category === category)
                            .length
                        }{" "}
                        cases
                      </span>
                    </summary>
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
                            <p
                              className="evaluation-case-status"
                              data-result={c.status}
                            >
                              {c.status}
                            </p>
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
          <article className="evaluation-card evaluation-benchmark">
            <div className="evaluation-card-heading">
              <span className="evaluation-icon evaluation-lime">
                <FlaskConical size={24} aria-hidden="true" />
              </span>
              <div>
                <span className="evaluation-label">
                  02 / Deterministic tests
                </span>
                <h2>Laboratory · v1</h2>
              </div>
            </div>
            {benchError ? (
              <>
                <p role="alert">Benchmark unavailable: {benchError}</p>
                <button
                  className="link"
                  onClick={() => {
                    failBench("");
                    retryBench((n) => n + 1);
                  }}
                >
                  Retry benchmark
                </button>
              </>
            ) : (
              <p role="status">Running deterministic benchmarks…</p>
            )}
          </article>
        )}
        {bench && (
          <article className="evaluation-card evaluation-benchmark">
            <div className="evaluation-card-heading">
              <span className="evaluation-icon evaluation-lime">
                <FlaskConical size={24} aria-hidden="true" />
              </span>
              <div>
                <span className="evaluation-label">
                  02 / Deterministic tests
                </span>
                <h2>Laboratory · v1</h2>
              </div>
            </div>
            <p className="evaluation-benchmark-time">
              <strong>{(bench.ns / 1e6).toFixed(2)} ms</strong>
              <span>Deterministic examples</span>
            </p>
            <div className="evaluation-benchmark-list">
              {Object.entries(bench)
                .filter(([k]) => k !== "ns")
                .map(([k, v]) => (
                  <p key={k}>
                    <span>{k}</span> <b>{v}/1</b>
                  </p>
                ))}
            </div>
            <button
              className="link"
              onClick={() => download({ version: 1, bench })}
            >
              <ArrowDownToLine size={16} aria-hidden="true" /> Export benchmark
            </button>
          </article>
        )}
        {!data && (
          <article className="evaluation-card evaluation-routing">
            <div className="evaluation-card-heading">
              <span className="evaluation-icon evaluation-lime">
                <Route size={24} aria-hidden="true" />
              </span>
              <div>
                <span className="evaluation-label">03 / Retrieval</span>
                <h2>Assistant activity and routing</h2>
              </div>
            </div>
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
          <article className="evaluation-card evaluation-routing">
            <div className="evaluation-card-heading">
              <span className="evaluation-icon evaluation-lime">
                <Route size={24} aria-hidden="true" />
              </span>
              <div>
                <span className="evaluation-label">03 / Routing checks</span>
                <h2>
                  {score.passed} of {score.total} routing cases passed
                </h2>
              </div>
            </div>
            <p>
              These questions check intent, language and named topics. Answer
              accuracy and translation quality still need live review.
            </p>
            <div className="evaluation-language-chips">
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
          <article className="evaluation-card evaluation-usage">
            <div className="evaluation-card-heading">
              <span className="evaluation-icon evaluation-coral">
                <ChartNoAxesCombined size={24} aria-hidden="true" />
              </span>
              <div>
                <span className="evaluation-label">04 / Account usage</span>
                <h2>Your activity today</h2>
              </div>
            </div>
            <div
              className="evaluation-result-totals"
              role="group"
              aria-label="Daily request totals"
            >
              <span>
                <b>{u.requests}</b> requests
              </span>
              <span className="evaluation-result-fail">
                <b>{u.failures}</b> failures
              </span>
              <span>UTC</span>
            </div>
            <dl className="evaluation-metrics">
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
                <div key={key} className="evaluation-metric">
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
      </div>
      {status && (
        <p className="evaluation-status">
          <CircleHelp size={17} aria-hidden="true" /> {status.model} ·{" "}
          {status.state} · {status.chunks} indexed passages
        </p>
      )}
    </div>
  );
}
