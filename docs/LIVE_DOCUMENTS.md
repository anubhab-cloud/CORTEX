# Phase 6 Voice Studio and private documents

## Local demonstration

Start the PostgreSQL and CORTEX services using the README. Upgrade the database. Sign in with a synthetic account and open /live. With the default configuration, voice is unavailable and the text assistant link remains usable. The web notes library accepts selectable-text PDFs up to 50 MB and 120 pages. Larger files are extracted in the browser; only bounded page text is stored. The server's raw-PDF endpoint remains capped at 2 MB. The private library allows 30 documents, 1,200 pages and 12 MB of extracted text. Use a synthetic two-page document, search for a keyword found on its second page and open the returned citation. Delete the document and verify its page no longer opens.

PDF bytes go to a short-lived subprocess with an eight-second deadline and a restricted environment. The server stores extracted page text and metadata only. It records the measured extraction time. Page search uses the approved retrieval module's term normalization, returns direct excerpts with real document and page identifiers, and never executes embedded instructions. Image-only and encrypted PDFs are unsupported. Search is lexical. A timeout and parser limits bound common failure cases, but the parser has no separate OS memory limit on Windows.

## Optional Gemini Live

The checked provider documentation describes a scoped single-use token and real-time PCM audio. Keep LIVE_ENABLED=false until the owner verifies the project, selects a permitted model and approves audio processing and cost. Then set LIVE_ENABLED=true, GEMINI_LIVE_MODEL (for example gemini-live-1), AI_ENABLED=true, GEMINI_API_KEY and the existing positive text AI budget fields privately in the API environment. The live allowance is three issued sessions per student per rolling day, each capped at five minutes. This is a time and count limit. Live billing remains subject to the provider project budget.

After explicit consent, the browser requests microphone access, acquires a short-lived scoped credential from CORTEX, and connects directly to Gemini. It activates the microphone only after provider setup completes. Pause disables capture and ends the audio stream. End closes the socket, stops tracks and clears active playback. Transcript fragments remain in browser memory and can be cleared. The student can open the captured transcript as an editable draft in the existing assistant. Sending still requires explicit submission in that assistant. The CORTEX database records issuance and end metadata, with no audio or transcript storage. Disconnects require the student to restart the session.

English, Hindi, Hinglish, Kannada and Bengali are selectable requests. Switching language sends a context-preserving instruction on the same socket. Live audio transport and spoken language quality remain unverified against a real provider. The fixture verifies token constraints and authorization only. Voice and uploaded documents currently have separate workflows.

- [Gemini Live overview](https://aistudio.google.com/docs/live-api)
- [Gemini ephemeral token configuration](https://aistudio.google.com/docs/live-api/ephemeral-tokens)
- [Gemini audio format and transcription](https://aistudio.google.com/docs/live-api/capabilities)
- [pypdf text extraction and limits](https://pypdf.readthedocs.io/en/latest/user/extract-text.html)

## Contracts

Under /api/v1, GET /live/status describes configuration, POST /live/session requires consent and returns the scoped credential, and POST /live/{id}/end records session closure. POST and GET /documents upload and list private records. GET /documents/{id}/pages/{page} returns authorized page text. GET /documents/{id}/search returns matching excerpts. DELETE /documents/{id} cascades to page text. All are authenticated. Migrations 0006 and 0007 add document pages and live session metadata.
