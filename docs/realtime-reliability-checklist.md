# Realtime messaging reliability checklist

Use this checklist when testing CORTEX messaging changes. These are proposed checks, not verified test results.

- [ ] Verify reconnect behavior after a temporary network outage.
- [ ] Prevent duplicate messages using stable message IDs.
- [ ] Validate conversation membership before accepting messages.
- [ ] Preserve message ordering when reconnecting.
- [ ] Test multilingual text and Unicode rendering.
- [ ] Apply rate limits and avoid logging sensitive message content.
- [ ] Measure delivery latency and document observed failures.
