# CORTEX design specification
Direction: premium academic instrument, not a generic chatbot clone or admin dashboard. Proposed visual direction, not approved final artwork.

## Identity
Warm off-white canvas (#F6F5F0), ink (#151B23), deep teal (#126B68), amber (#C58B38) for warnings; dark live studio optional (#111821). Check contrast before release. Use restrained type hierarchy (system sans, monospace for algorithm traces), 8px spacing system, clear labels, 10–14px corner radii, subtle borders. Avoid gratuitous gradients, oversized headings, excessive cards, fake metrics or constant animation.

## Routes and layout
| Route | Main content | Interaction |
|---|---|---|
| / | Product introduction and example journey | Start learning / demo |
| /workspace | Today queue, progress, upcoming exam | Resume topic; change course |
| /learn/[topic] | Lesson workspace, source drawer, visual canvas | Ask, play trace, practice |
| /assistant | Conversation + artifact canvas + evidence | Tool results, confirm actions |
| /live | Voice session, transcript, visual board | Mic, language, interrupt, end |
| /knowledge | Course graph and document library | Search, node inspect, upload |
| /exam | Plan, quiz, viva and feedback | Preview/confirm plan, attempt |
| /lab | Search, logic, planning tabs | Edit input, step, reset, compare |
| /evaluation | Test evidence, measured metrics, limitations | Filter test results |
| /rooms | Optional group sessions | Invite, consent, captions |
| /settings | Locale, privacy, data controls | Change preference, delete |

Desktop: 240px navigation, fluid workspace, 300–360px optional evidence rail. Assistant is a global command palette/drawer accessible from any route; never obscure active lesson. Mobile: bottom navigation (Learn, AI, Exam, More), single-column panels, evidence as sheet, fullscreen live mode. Avoid horizontal overflow; graph canvas pan/zoom with accessible list alternative.

## Signature interaction
Ask “Explain A* in Kannada and show how it works.” Stream concise answer, render graph alongside it, animate actual backend events with play/pause/step, show source card and event inspector; offer practice. Language changes preserve course and topic. Plan previews use calendar/timeline and explicit confirmation.

## Component states
Each data view supports loading, empty, error, offline, permission denied and recovery. Mic indicator always visible when recording; stop button reachable; captions scroll with pause. Keyboard shortcuts optional and discoverable. Reduced motion disables auto transitions. Screen reader announces run status, not every animation frame. Contrast target WCAG AA; verify with automated and manual checks.

## Acceptance
Check 360, 768, 1440 widths; keyboard all main workflows; no mock success state in live/demo modes; real vs fixture mode visually distinct. Use evidence rather than invented claims on landing page.

## Phase 7 review controls

Use /live to preview a local source, explicitly select a frame and choose analysis. Keep the browser capture status distinct from provider availability. The room prioritizes graph and note cards, with a compact membership list and discussion. Study data remains readable when a service is unavailable.
