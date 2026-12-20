# Local performance evidence

Compared the previous Phase 7 production build with the Phase 8 build on the same Windows workstation. Requested the unauthenticated /workspace HTML on loopback and summed each unique referenced JavaScript file's uncompressed response length.

| Build | Script files | Bytes |
|---|---:|---:|
| Phase 7 shell | 11 | 822,343 |
| Phase 8 route splitting | 10 | 745,114 |

The initial referenced scripts shrank by 77,229 bytes, or 9.4%. Lab, graph, lesson, exam, evaluation, live and room components load by section. The measure excludes CSS, compression, post-auth requests, route transition latency and Web Vitals.

The local evaluation register's 32 executed cases averaged 141 µs per case and maxed at 574 µs in one run. The Phase 7 WebRTC test recorded 3,829 ms from starting a call to receipt of an unmuted remote track on one workstation. Neither figure represents production latency. Live provider first-token and voice response timing, cross-network ICE success, cold starts and concurrent load remain to be measured in approved staging. [Case data](phase8-evaluation.json) · [Evidence](EVIDENCE.md#phase-8).

The all-section Chromium foundation scenarios took about 9–10 seconds in the Phase 8 regression run versus about 4–5 seconds in a prior run. The suite and browser load were different, so this is a regression signal rather than an isolated navigation benchmark. Keep compressed transfer, first protected-render time and first-use section latency as separate staging measures.
