#!/usr/bin/env node
// Measures public response bodies only: no browser, client hydration, or protected data.
// Run against the production Next server, not next dev.
const origin = new URL(process.env.CORTEX_WEB_ORIGIN ?? "http://127.0.0.1:3000");
const sampleCount = 5;
const routes = ["/", "/workspace", "/assistant", "/demo"];
const timeoutMs = 12_000;
const workspaceBudget = Number(process.env.CORTEX_WORKSPACE_JS_BUDGET ?? 1_250_000);
if (!["http:", "https:"].includes(origin.protocol) || origin.username || origin.password)
  throw new Error("Provide an HTTP(S) origin without credentials");
if (!Number.isInteger(workspaceBudget) || workspaceBudget <= 0)
  throw new Error("CORTEX_WORKSPACE_JS_BUDGET must be a positive integer");

async function request(url) {
  const start = performance.now();
  const response = await fetch(url, {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  const headerMs = performance.now() - start;
  if (!response.ok) throw new Error(`${url.pathname}: HTTP ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  return { bytes, headerMs, totalMs: performance.now() - start };
}
function percentile(values, p) {
  const sorted = [...values].sort((a, b) => a - b);
  return Number(sorted[Math.ceil(p * sorted.length) - 1].toFixed(2));
}

const scriptCache = new Map();
const results = [];
for (const route of routes) {
  const url = new URL(route, origin);
  const samples = [];
  let html = "";
  for (let i = 0; i < sampleCount; i++) {
    const response = await request(url);
    html = new TextDecoder().decode(response.bytes);
    samples.push({
      headerMs: response.headerMs,
      totalMs: response.totalMs,
      bytes: response.bytes.byteLength,
    });
  }
  const scriptURLs = new Set();
  for (const match of html.matchAll(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>/gi)) {
    const scriptURL = new URL(match[1].replaceAll("&amp;", "&"), url);
    // Exclude third-party resources; never fetch links supplied by rendered content.
    if (scriptURL.origin === origin.origin && scriptURL.pathname.startsWith("/_next/static/"))
      scriptURLs.add(scriptURL.href);
  }
  if (scriptURLs.size === 0) throw new Error(`${route}: no Next.js static script references`);
  let jsBytes = 0;
  for (const href of scriptURLs) {
    if (!scriptCache.has(href)) {
      scriptCache.set(href, (await request(new URL(href))).bytes.byteLength);
    }
    jsBytes += scriptCache.get(href);
  }
  results.push({
    route,
    samples: sampleCount,
    htmlBytes: samples[0].bytes,
    initialReferencedScriptCount: scriptURLs.size,
    initialReferencedScriptBytes: jsBytes,
    httpHeadersP50Ms: percentile(samples.map((s) => s.headerMs), 0.5),
    httpHeadersP95Ms: percentile(samples.map((s) => s.headerMs), 0.95),
    httpBodyP50Ms: percentile(samples.map((s) => s.totalMs), 0.5),
    httpBodyP95Ms: percentile(samples.map((s) => s.totalMs), 0.95),
  });
}

const workspace = results.find((result) => result.route === "/workspace");
const budgetPassed = workspace.initialReferencedScriptBytes <= workspaceBudget;
console.log(JSON.stringify({
  origin: origin.origin,
  timestamp: new Date().toISOString(),
  measurementScope: "Unauthenticated HTML and unique referenced same-origin Next static JS; decoded response bytes and loopback HTTP timings only",
  excludes: ["compression", "CSS", "hydration", "protected data", "Web Vitals", "provider latency"],
  budget: { route: "/workspace", initialReferencedScriptBytes: workspaceBudget, passed: budgetPassed },
  results,
}, null, 2));
if (!budgetPassed) process.exitCode = 1;
