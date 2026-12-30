# Nova, the CORTEX journey guide

Nova is a local, constrained navigation chatbot. It uses an original, responsive
SVG mascot and a short conversational interface. It does not impersonate a
generative model or run paid API calls.

| Actual application stage | Available guide context |
| --- | --- |
| Landing and public demos | Product capabilities, public demo, account entry |
| Account registration / sign-in / recovery | The active account form only; never ask for secrets |
| Onboarding | Current setup step; no study history or personal metrics |
| Signed-in workspace | Current workspace section, authorized topic completion, study target, and the next incomplete enrolled topic |

The existing account gate is authoritative. The visitor guide is not passed
student data, does not request protected endpoints, and resets when navigation,
authentication, or the setup step changes. The signed-in guide uses only the
minimal aggregate already loaded by the authenticated workspace. Full tutoring
continues in the existing Study assistant. No private messages are sent to an
external provider from Nova.

## Voice input

Design reference supplied by the user: **Glyph Mound Voice Input** by
@kedhareswer, https://21st.dev/@kedhareswer/components/glyph-mound-voice-input.
The CORTEX adaptation uses its glyph field / transcript card motif in Live
Studio, with an original renderer driven by the existing microphone volume
and session state. There is no autoplay, staged phrase, or fabricated
transcript. The existing consent, provider checks, token flow and microphone
controls remain unchanged. When the provider is disabled, the visual shows
that voice is unavailable. Text and document features still work.

The new browser suite covers public access limits, registration and onboarding,
signed-in context, stage resets, responsive layouts, keyboard dismissal,
accessibility, and disabled voice behavior.
