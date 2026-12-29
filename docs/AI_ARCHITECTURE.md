# Stage 3 architecture

```mermaid
flowchart TD
    UI[Dock or full screen] --> Auth[Cookie and origin verification]
    Auth --> Route[Validate Ask and authorize thread]
    Route --> Context[Page, enrolled topic and bounded history]
    Context --> Policy{Intent and scope}
    Policy -->|Workspace| Tools[Read or preview]
    Policy -->|Course| Search[Authorized course retrieval]
    Policy -->|Unsupported| Refuse[Scope response]
    Search -->|Opt in and budget| Gemini[Structured Gemini stream]
    Search -->|Local| Cards[Course passages]
    Gemini --> Verify[Validate schema, markup and IDs]
    Tools --> Writer[(Owner-scoped run and events)]
    Refuse --> Writer
    Cards --> Writer
    Verify --> Writer
    Writer -->|Ordered SSE| UI
    UI -->|Explicit decision| Confirm[Recheck owner, expiry and target]
    Confirm --> Study[(Stage 2 academic records)]
```

The [runtime roles](../AGENT.md) share one FastAPI process. The authenticated API prepares the run before streaming. Each emitted event checks the session and locks the active run. Sequence numbers are per run. Clients ignore duplicates and reject gaps, mixed IDs and missing terminal states. The inspector displays observable work. The client chooses a random run/request ID, replays persisted events after a disconnect, and does not silently resubmit a turn. Optional operator-configured lifecycle deliveries use a separate transactional, metadata-only signed webhook queue; see [webhook setup](CHAT_WEBHOOKS.md).

The writer commits messages and final status together. A cancel request transitions only a running turn. Disconnect cleanup attempts cancellation. A blocking SDK operation can finish before cancellation takes effect. Runs older than five minutes are cancelled on the owner's next request. Session expiry stops further emission. A closed socket cannot receive a terminal event.

A named topic takes priority over the open lesson, previous conversation topic or last accessed lesson. The server checks enrollment. The provider receives question, language, style, scoped subject/module/topic IDs, approved text and for recognized follow-ups up to six prior Gemini-mode message fragments of 400 characters each. The prompt limit is 19,000 UTF-8 bytes. Workspace reads stay local. Script detection and simple Hinglish patterns give way to explicit requests. Interface locale is independent. Local passages retain the course language. Free-form translation, transliteration and explanation quality require a live review.

See [tools](TOOL_REGISTRY.md), [retrieval](RAG_PIPELINE.md), [configuration](AI_PROVIDER_SETUP.md), [results](AI_EVALUATION_RESULTS.md) and [contracts](../TRD.md#stage-3-assistant-api).
