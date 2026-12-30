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

## Provider-independent input

Nova uses a compact version of the same glyph field in its text composer.
The visual is driven by the draft length rather than pretend audio. Browser
dictation is offered in Nova, the text assistant, and Live Studio when the
browser exposes speech recognition. It requires a user action and an explicit
notice that the browser may send microphone audio to its own speech service.
Recognized final words are inserted into an editable draft; they are never
auto-sent. Unsupported engines, denied permissions, errors, and cancelled
recognition retain the text path. Device-local speech synthesis can optionally
read answers aloud when a local voice is available. Gemini Live remains a
separate provider-backed realtime conversation mode; this fallback is not a
replacement for full realtime Gemini audio.

Nova is hidden on the full-screen Study assistant and while its dock is open
so the floating control cannot obscure the composer. Its authenticated
personalization is optional and safely falls back to navigation guidance
when aggregate data is unavailable.

## Nova's 3D mascot and workspace visual language

Nova is rendered from an authored 3D mesh, with depth-tested WebGL geometry,
material lighting, a gentle hover/yaw, and occasional blink. The render loop
pauses on hidden/offscreen surfaces and respects reduced-motion. Unsupported
WebGL uses a single depth-tested CPU projection of the same mesh rather than
an external avatar image. The launcher and opened guide mount just one scene
at a time.

Live Studio leads with the browser dictation workflow, then optional, separate
Gemini Live controls are disclosed only when requested or configured. The
text draft and compact glyph preview are driven by actual recognized or typed
text, not mock microphone animation. Study-tool, public demo, and assistant
icons use original task-specific diagrams with purposeful interaction states.

The signed-in desktop rail defaults to compact icons, expands when hovered or
keyboard-focused and can be pinned open. Its real flex width changes the main
pane's available container size. Mobile navigation stays touch-accessible;
the expansion respects reduced-motion and does not cover page content.

Sidebar interaction uses a short hover intent delay and collapse grace period.
Labels now fade without changing the vertical layout, keeping icons and click
targets aligned across expansion; the compact assistant action uses the same
glyph vocabulary. The workspace width still genuinely reflows, and the user can
pin the rail open. Fine-pointer and keyboard interactions receive subtle,
tool-specific animation while reduced-motion stays static.

Browser voice controls now expose live final/interim text, actual recognition
start/speech states, elapsed recording time and an explicit stop/add or cancel
workflow. Glyph visualization indicates real recognized draft text and activity,
not invented amplitude. Nova and the study assistant can opt into speaking
newly submitted and completed answers through device-local voices only. That
consent is ephemeral and can be disabled or stopped without auto-submitting
a question. Provider-backed full duplex audio remains separate.

The avatar now uses the exact existing TerraSentinel Loki GLB and visual
interaction patterns: head tracking, blinking, drag, cape/leg motion and
tap-to-hop. The covered fallback is a render of the same model. The port is
presentation-only: no TerraSentinel chat routes, prompts, accounts or providers
are imported, and Nova's journey scope, voice and answer controls remain intact.
