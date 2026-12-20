# Phase 7 local collaboration and visual studio

After starting PostgreSQL, apply migrations through 0010 and start the API and web app. Sign into two separate browser profiles with synthetic students.

## Selected visual input

Open /live and allow camera capture or pick a shared screen. A capture indicator labels the local preview. Select a frame, review it, and stop capture when finished. An image file is an alternate source. Only a manual analysis click sends the reviewed JPEG. Capture uses no microphone. CORTEX neither retains frames nor grants the model tools to act on the computer.

Visual extraction is disabled by default. With project approval, enable VISION_ENABLED and configure the existing Gemini text provider and budget settings privately. The documented default model gemini-3.5-flash-lite accepts an inline image and supports structured output. Its voice capability is separate. CORTEX applies JPEG envelope checks and byte limits before sending, rate limits the provider adapter to three attempts per account and twelve per server process per hour, and checks the returned schema. There is no distributed rate limiter or measured provider cost. A canceled browser request may already have reached the provider. [Google model reference](https://aistudio.google.com/docs/models/gemini-3.5-flash-lite) · [Inline image input](https://aistudio.google.com/docs/image-understanding) · [Browser screen capture permissions](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia)

Review any extracted graph and uncertainty notes before pressing a run button. Without a provider, paste a synthetic graph in the editor. The existing lab validates graph topology and executes BFS or A*. Provider calls receive image data and the supplied question, with no database, command or tool access. The five selectable languages are requests for explanation and do not represent verified translation.

## Room and teaching board

Open /rooms. Create a room, issue one invitation and redeem it from the second profile. Post a note, enter a graph or paste the graph object from an AI Lab export. Both views receive the same validated inputs. Run BFS or A* to play an actual result. Participants can edit the board through bounded add and remove commands. A stale revision rejects the operation so it cannot overwrite someone else's change. Reloading or reopening reads the persisted board. Restore restores the last removed card in the current view by submitting a new add.

The collaboration channel polls every two seconds while the room is open. It uses server revisions and authenticated snapshots. Membership is checked for every room operation. A room supports eight members, twenty cards and the most recent 200 messages. Only the host can create fifteen-minute single-use invitations, revoke membership or close a room. Codes are stored as digests. Closing a room deletes invites, membership, discussion and board. The view shows membership, not a claim that every member is online.

The recap previews shared teaching cards and recent message counts. An explicit confirmation saves that exact bounded preview as a note on the shared board. The host can publish a one-topic practice card. Each member opens an individual quiz under their own enrollment, and the existing assessment endpoint grades it privately. Members can revise notes and move cards using keyboard-accessible controls. A stale edit returns a conflict and reloads the board.

## Direct room audio

Choose another member and start audio. The other student explicitly accepts before their microphone is requested. Each browser can mute or end the call. The application shows a connected state only after the WebRTC peer connects. This feature supports one audio pair per room. It exchanges audio-only SDP with the two authorized participants and requires a direct path between browsers. There are no STUN or TURN services configured. Different networks may require managed relay infrastructure. [WebRTC connection and ICE reference](https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Connectivity)

Migration 0010 stores the pending offer and answer with a 15-minute expiry. An ended call deletes the row. A membership deletion cascades to the associated call, and the next poll ends local capture. Expired rows cannot be read and are replaced on the next call. The service stores no audio. Room video, translated captions, timed group progression and context-scoped AI tutoring remain open.

## API and data

| Route under /api/v1 | Purpose |
|---|---|
| GET /vision/status | Configuration only |
| POST /vision/analyze | Explicit inline JPEG, question and language to structured extraction |
| GET, POST /rooms | List authorized rooms and create a room |
| GET, DELETE /rooms/{id} | Room view and host close |
| POST /rooms/{id}/invites, POST /rooms/join | Issue or redeem an invitation |
| POST /rooms/{id}/board | Apply a typed command against a known revision |
| POST /rooms/{id}/messages | Post shared plaintext |
| GET, POST /rooms/{id}/call | Read an authorized offer or start a direct audio call |
| POST /rooms/{id}/call/{call}/answer | Recipient accepts and posts the audio answer |
| DELETE /rooms/{id}/call/{call} | Either participant ends the call |
| POST /rooms/{id}/quiz/{card} | Start an enrolled student's private quiz from the shared card |
| POST /rooms/{id}/leave | Guest leaves |
| DELETE /rooms/{id}/members/{uuid} | Host revokes access |

Migration 0009 adds four room-scoped tables. Study room and board writes share a row lock. User emails, private notes, assessments and assistant conversations are outside the shared schema. Raw video is absent from room state.

Before Phase 8, verify room audio across separate devices and networks, validate authorized vision with a real project, implement and verify captions and exercise reconnection, group quiz progression and the combined faculty demonstration. [Local demonstration](DEMO.md#phase-7-local-faculty-demo) · [Evidence](EVIDENCE.md#phase-7).

The board uses typed cards and revision checks. It does not synchronize drag positions, freehand strokes or participant cursors. The recorder does not perform continuous frame analysis. The Phase 7 gate remains open until those planned interactions and the complete media demonstration are verified.
