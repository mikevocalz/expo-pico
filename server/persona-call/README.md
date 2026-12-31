# Persona-call session relay

Server half of **Experience 04 — Spatial Persona Calling**. A small Bun
service that keeps every long-lived credential off the headset:

- `FISHJAM_APP_ID` + `FISHJAM_API_KEY` (Fishjam management token)
- `GOOGLE_GEMINI` (Gemini Live key or ephemeral token)

The app only ever receives a **short-lived peer token**, the Fishjam join
URL, and a control-socket URL.

## Endpoints

| Method | Path              | Purpose                                                                                                          |
| ------ | ----------------- | ---------------------------------------------------------------------------------------------------------------- |
| POST   | `/sessions`       | Create room + guest peer + persona agent + Gemini session. Returns `{ url, peerToken, control, personaPeerId }`. |
| WS     | `/control/:room`  | Persona PCM out (binary frames, pcm16/24 kHz) and call control (JSON: `ai`, `interrupt`).                        |
| DELETE | `/sessions/:room` | Disconnect agent, close Gemini session, delete the room.                                                         |
| GET    | `/health`         | `{ ok, sessions }`                                                                                               |

Set `RELAY_TOKEN` to require `Authorization: Bearer <token>` on the HTTP
endpoints. The control socket is reachable by URL only — treat room IDs as
capability URLs.

## Media path

```
headset mic ──RTC──▶ Fishjam room ──▶ agent peer (pcm16/16 kHz) ──▶ Gemini Live
headset     ◀── control WS (pcm16/24 kHz, spatialized locally) ◀── Gemini Live
```

The persona's audio is **not** published back into the room by default —
the client gets exactly one playback path through
`SpatialPcmPlayer`. Set `PUBLISH_PERSONA_TRACK=true` if other listeners
should hear her over RTC; barge-in then also flushes the room-side buffer
via `agent.interruptTrack`.

## Setup

```sh
cd server/persona-call
cp .env.example .env   # fill in real values — .env is gitignored
bun install
bun run dev            # or: bun run start
```

Point the example app at it via `EXPO_PUBLIC_PERSONA_SESSION_URL`:

```
EXPO_PUBLIC_PERSONA_SESSION_URL=http://<host>:8788/sessions
```

For a headset on the same LAN use the machine's LAN IP, not `localhost`;
for production, put the relay behind HTTPS/WSS and set `RELAY_TOKEN`.

## Gemini notes

- Model and voice: `GEMINI_LIVE_MODEL` (default `gemini-3.8-live`),
  `GEMINI_VOICE` (default `Aoede`, a female HD voice — audition Google's
  list before locking).
- Ephemeral Live tokens (`AQ.…`) require `GEMINI_API_VERSION=v1alpha`
  (the default here) and **expire** — mint a fresh one per deploy or use a
  standard AI Studio key, which also works on `v1beta`.
