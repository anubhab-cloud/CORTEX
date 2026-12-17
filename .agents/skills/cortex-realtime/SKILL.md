---
name: cortex-realtime
description: Implement live voice, multilingual captions and optional collaborative sessions.
---
Read SECURITY and TRD. Verify live transport and language support. Request mic/camera only after user action; show capture indicator and stop. Use scoped credentials, handle interruption and reconnect if supported, cap sessions, do not retain raw audio by default. Test denied permission, provider disconnect, locale switch, duplicate transcript and text fallback. Group rooms invite-only with per-participant caption consent.
