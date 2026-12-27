# Local performance evidence

Compared the previous Phase 7 production build with the Phase 8 build on the same Windows workstation. Requested the unauthenticated /workspace HTML on loopback and summed each unique referenced JavaScript file's uncompressed response length.

| Build | Script files | Bytes |
|---|---:|---:|
| Phase 7 shell | 11 | 822,343 |
| Phase 8 route splitting | 10 | 745,114 |

The initial referenced scripts shrank by 77,229 bytes, or 9.4%. Lab, graph, lesson, exam, evaluation, live and room components load by section. The measure excludes CSS, compression, post-auth requests, route transition latency and Web Vitals.

The local evaluation register's 32 executed cases averaged 141 µs per case and maxed at 574 µs in one run. The Phase 7 WebRTC test recorded 3,829 ms from starting a call to receipt of an unmuted remote track on one workstation. Neither figure represents production latency. Live provider first-token and voice response timing, cross-network ICE success, cold starts and concurrent load remain to be measured in approved staging. [Case data](phase8-evaluation.json) · [Evidence](EVIDENCE.md#phase-8).

The all-section Chromium foundation scenarios took about 9–10 seconds in the Phase 8 regression run versus about 4–5 seconds in a prior run. The suite and browser load were different, so this is a regression signal rather than an isolated navigation benchmark. Keep compressed transfer, first protected-render time and first-use section latency as separate staging measures.

## Repeatable release candidate measurements

With a production Next server running (not the development server), run:

```sh
node scripts/measure-web.mjs
# Set CORTEX_WEB_ORIGIN to an approved origin if not running on loopback port 3000.
```

The script measures `/`, `/workspace`, `/assistant` and `/demo`: five unauthenticated HTTP samples per route, HTML bytes and the decoded bytes of unique same-origin referenced Next static JavaScript files. It avoids external scripts and credentials. The configurable `CORTEX_WORKSPACE_JS_BUDGET` defaults to 1,250,000 decoded bytes; exceeding it fails the check. This is a regression guard, not a measured latency target. The quality workflow saves `web-performance.json` along with browser diagnostics. Compare only equivalent builds and environments.

Current reliability changes group rapid assistant stream events into one React update per animation frame, finish on a verified terminal event without waiting for the network connection to close, and cancel/release streams on interruption. Room polling retains identical snapshots and discards reads superseded by writes; visible rooms poll every 2 s, background room views every 15 s, and visible failures back off. Background system-status polling pauses until the view is visible again. Direct call signaling remains independent. These are implementation changes, not measured end-to-end latency improvements.

Staging still needs authenticated route hydration, representative interactions and actual device/network testing. Capture Web Vitals and provider first-token/audio quality only with real consented sessions and sample counts; do not substitute shell HTTP timings for them.
