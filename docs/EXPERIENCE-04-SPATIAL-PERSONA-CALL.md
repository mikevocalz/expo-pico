# Experience 04 — Spatial Persona Calling

A Vision Pro-style spatial call inside the Expo Pico example: the remote
GaussianExpo persona is anchored in your space ahead of you, voiced from
her mouth in 3D, and animated by live speech and tracking. Fishjam is the
call transport, a server-side Gemini Live session is the remote
participant's voice and mind, and Viro stays the only tracking and
OpenXR layer.

**Her final avatar asset is still in production.** Everything else —
calling, placement, audio, animation contract, controls, tests — is built
and works today against the nonvisual fixture the spec allows. No
substitute character is rendered; while the asset is pending the scene
draws a presence anchor that is honest about being a marker.

To set up and run a call, start with [Persona call setup](PERSONA-CALL-SETUP.md). It covers every
setting, the three call modes (an AI participant with no server, an AI participant over Fishjam,
and another person over Fishjam), and troubleshooting. [Gaussian avatars](GAUSSIAN-AVATARS.md)
covers the avatar files and the splat budget, and [Testing on PICO](TESTING-ON-PICO.md) covers the
emulator and headset runs. Some sections below predate the direct Gemini Live path and the
GaussianExpo-placed avatars; where they disagree, the setup guide follows the current code.

## Architecture

```
            ┌────────────── Expo Pico example (headset JS) ──────────────┐
            │                                                            │
  camera ──▶ headBus ─┐              ┌─ personaCall.store (Zustand) ──┐   │
  (Viro)              │              │  phase · ai · placement · caps │   │
  hands ──▶ handBus ──┤              └──────┬──────────────┬──────────┘   │
  (Viro)              │                     │ driveFrame    │ controls    │
            ┌─────────▼─────────┐   ┌───────▼────────┐  ┌───▼─────────┐   │
            │ PersonaAnimator   │◀──│ speechAnim     │  │  CallPlate  │   │
            │ (contract;        │   │ ExpressionTimeline│ (ViroUICard)│   │
            │  fixture → splat) │   │ energy→GNM expr│  └─────────────┘   │
            └───────────────────┘   └───────▲────────┘                  │
            ┌───────────────────┐   ┌───────┴────────┐                  │
            │ personaAudio      │──▶│ AudioTimeline  │  shared media     │
            │ PCM → PannerNode  │   │ (media clock)  │  clock            │
            │   at her mouth    │   └───────▲────────┘                  │
            └───────▲───────────┘           │                           │
            └───────┬───────────────────────┴───────────────────────────┘
                    │ PCM (binary) + control (JSON)
            ┌───────▼───────────────────────────────────────────────────┐
            │ Session server  (yours — see "Server contract")           │
            │  · mints Fishjam peer tokens (management key stays here)  │
            │  · runs the Gemini Live session (API key stays here)      │
            │  · relays persona PCM + interrupt/state on `control`      │
            └───────────────────────────────────────────────────────────┘
                    ▲
            Fishjam room: your mic track out, peer lifecycle
```

## Repository resources used

| Repo                     | What this experience reuses                                                                                                                                                                   |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `expo-pico`              | `picoRtc`'s optional-driver pattern, `layout.ts`/`parts.tsx` primitives, `@expo-pico/core` + `@expo-pico/spatial` capability probes, the showcase registration contract                       |
| `viro` 3.6.0             | `ViroScene` camera transform, `ViroVRSceneNavigator.onHandUpdate` (25-joint OpenXR frames with orientations from viro#104), `onHover`/`onGaze`/`onClickState`/`onDrag` on nodes, `ViroUI` kit |
| `gaussianexpo`           | The contract mirrors `ExpressionTimeline`, `SpatialFrame`, `createSpatialPersonaDriver` and the avatar-bundle manifest shape so a bound rig drops in without the scene changing               |
| `evolvewh`               | The Fishjam session pattern: server-owned room/peers, client gets only a peer token, delayed upstream admission, `Promise.allSettled` cleanup                                                 |
| `react-native-audio-api` | `PannerNode` emitter + smoothed listener (equal-power; HRTF via ConvolverNode is a documented next step)                                                                                      |

## Files

```
example/src/persona-call/
  PersonaCallScene.tsx   the scene: world anchor, drag, chrome, self-view
  callPlate.tsx          the control card + status strip
  personaCall.store.ts   Zustand session state + orchestration
  layout.ts              spawn/clamp/recenter/mouth/self-preview maths (pure)
  tracking.ts            head + hand buses (per-frame, non-React)
  callTransport.ts       session ticket, Fishjam session, control channel
  personaAudio.ts        PCM sink → PannerNode → listener (spatial audio)
  mediaClock.ts          media clock + jitter-buffered timeline (pure)
  speechAnim.ts          audio → GNM expression timeline (pure)
  avatarContract.ts      manifest check + PersonaAnimator port + fixture
  env.ts                 EXPO_PUBLIC_* wiring
  __tests__/             47 unit tests
```

## Environment variables

All `EXPO_PUBLIC_` values ship inside the app — endpoints and asset URLs
only, never keys.

This table lists the first three. The full list, including the Gemini, splat, basis and hand
settings, is in [Persona call setup](PERSONA-CALL-SETUP.md#settings).

| Variable                                  | Purpose                                                                                                                                                |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `EXPO_PUBLIC_PERSONA_SESSION_URL`         | `POST {name}` → `{url, peerToken, control?, personaPeerId?}`. Unset → the call controls report "no session endpoint".                                  |
| `EXPO_PUBLIC_PERSONA_REMOTE_MANIFEST_URL` | Manifest JSON for her bundle, when it exists. Fetched + validated while the scene loader is up (`preloadRemoteAsset`), before the scene reports ready. |
| `EXPO_PUBLIC_PERSONA_SELF_MANIFEST_URL`   | Same, for your own avatar (self-view / remote rendering).                                                                                              |

## Server contract

The session server lives at `server/persona-call/` (Bun; same shape as
Evolve's `consultation-avatar` relay, minus anything healthcare):

1. `POST /sessions {name}` → creates a Fishjam room, a guest peer, and an
   **agent peer** (`createAgent`, `subscribeMode: 'auto'`, pcm16/16 kHz
   out), then returns `{url, peerToken, control, personaPeerId}` — the
   management token never leaves.
2. The agent's inbound `trackData` (the guest's mic PCM) is piped to
   Gemini Live (native-audio model, default `gemini-3.8-live`, female
   voice via `GEMINI_VOICE`). Gemini's 24 kHz audio is relayed to
   `control` as binary little-endian int16 mono PCM for client-side
   spatialized playback — it is not republished to the room unless
   `PUBLISH_PERSONA_TRACK=true`.
3. `control` also carries JSON: `{type:'ai', state:'listening'|'thinking'|'speaking'|'idle'}`,
   `{type:'interrupt'}`, `{type:'end'}`. The client may send
   `{type:'interrupt'}` for barge-in — the server flushes the room-side
   track (`agent.interruptTrack`) when publishing and the client flushes
   its own playback on the same message.
4. `DELETE /sessions/:id` tears down room + agent + Gemini, `allSettled`.

Validated live: `POST /sessions` created a real Fishjam room, agent peer
and Gemini Live session with the deployment credentials (`HTTP 201`).
Ephemeral Gemini tokens (`AQ.…`) require `GEMINI_API_VERSION=v1alpha`
and expire — mint per deploy or use a standard AI Studio key. See
`server/persona-call/README.md` for endpoints, auth and env vars.

## Spatial placement

- Spawns at **1.5 m** along your horizontal gaze, eyes at your eye
  height, already facing you (falls back to the composition eye height
  1.35 m until the first camera pose).
- World-anchored: walking around gives correct parallax; she never rides
  the headset.
- Drag with gaze + pinch (or a controller ray) over her volume —
  `ReportOnly` drags feed `placePersona`, which clamps to **0.8–3 m**
  distance and **0.9–2.2 m** eye height.
- Recenter returns her to conversational distance wherever you face.
- Gaze eye contact: her `gaze` frame points at your head each frame,
  clamped to the Body-v4 eye limits — presence, not face-tracking.
- Self-view is off by default; the toggle shows a small near-field
  marker for your own persona (splat pixels pending the same bridge
  workstream as hers).

## Motion channel: call space

`example/src/persona-call/motionPacket.ts` carries one participant's
tracked face, head and hands as a fixed 319-byte, self-contained packet
(layout table in the file's header). Head and hand poses travel in one
shared **call space**, the sender's seat frame:

- **Origin:** the sender's viewer seat, `viewerSeat(anchor)`: the eye point
  `callSeats` puts the viewer at, 1.5 m in front of the group centre at its
  eye height.
- **Axes:** +Z is the way the seat faces (toward the call), +Y is world up,
  +X is the sender's left. These are the axes of a persona's eye frame in
  `handRig.ts`, whose right is -X.
- **Units:** metres at life size; quaternions (x, y, z, w). The receiver's
  renderer applies `PERSONA_SCALE`.

The sender converts with `headToCall`/`handToCall` against its own viewer
seat. The receiver places the result with `headFromCall`/`handFromCall`
against the seat the sender's persona occupies on its device. A right hand
raised in front of the sender becomes the persona's right hand raised in
front of the persona.

Finger joints carry position only (1 mm). Only the wrist carries a rotation,
because 26 rotations a hand cannot fit the 320-byte budget, and
`trackedHandPose` retargets from positions alone. Without face tracking,
`speechOnlyFace` marks only the audio-derived mouth channels as tracked.

## Splat rendering (out of the box)

Her visible body is a Gaussian splat rendered by the vendored
`@viro-external/splat-pass` (`example/modules/splat-pass`) — a native
`VROSplatRenderPass` inserted into `VROChoreographer` via
`setCustomPostOpaquePass()` (after opaque geometry, before post-process,
per eye; GPU compute decode + bitonic sort). Wiring:

- The `splat-pass` config plugin (auto-applied from `example/app.config.ts`)
  writes `android/app/src/main/jni/CMakeLists.txt` — RN `appmodules` +
  `@viro-external/render-passes` (the choreographer-slot multiplex) +
  `splat-pass` via `add_subdirectory` — injects the
  `externalNativeBuild` + `-DVIROCORE_*` block into `app/build.gradle`,
  and extracts `libviro_renderer.so` from the installed react-viro AAR
  for linking. It needs a virocore checkout for headers (default
  `../../virocore`, override with `virocoreRoot` or `VIROCORE_ROOT`) and
  **no-ops when absent**, so CI and header-less machines build an APK
  where the pass reports `unavailable` and the placeholder anchor shows.
- The published `@reactvision/react-viro` 3.6.0 AAR predates the
  `ViroSplatPass` Java module — a locally rebuilt `react_viro` +
  `viro_renderer` AAR (viro main) is required for the pass to attach;
  without it the JS falls back gracefully.
- Source: `EXPO_PUBLIC_PERSONA_SPLAT_URL` (http(s):// or file://)
  overrides the bundled `assets/persona/persona.spz` — a deterministic
  placeholder bust (37k splats, `scripts/gen-persona-spz.mjs`) copied to
  `file://` through expo-asset, so splats render with no server or
  manifest.
- Attach path: `VrSceneRoot` captures the navigator's
  `VRT3DSceneNavigator` tag (`navigator._component` + `findNodeHandle`)
  into `sceneNav.ts`; `PersonaCallScene` calls `attachPersonaSplat`,
  retrying while the choreographer is still being built (transient
  "renderer has no choreographer"), and releases on unmount.
- The pass renders authored world coordinates — it has no transform —
  so the .spz is authored at the persona anchor `[0, ~1.0–1.5, -1.5]`.
  Dragging the anchor moves the plate and hit volume but not her body;
  a movable splat needs a transform on the pass (viro-external follow-up).

## Audio and lip sync

- One media clock: chunks queue on the audio context clock through a
  jitter buffer (`leadTime` 80 ms), and the expression sampler reads the
  play head's media position — not arrival time. Barge-in flushes the
  buffer and resets the mouth on the same frame (target < 200 ms; the
  mechanism is immediate, the number needs hardware measurement).
- The emitter sits at her mouth (eye point −12 cm); the listener is the
  Viro camera pose, smoothed at ~12 ms per `setTargetAtTime`.
- Equal-power panning + inverse distance today; `react-native-audio-api`
  1.0 has no HRTF flag — a ConvolverNode HRIR bank (the
  `@gaussianexpo/avatar-audio` package already ships KEMAR tables) is the
  documented upgrade.

## Known limitations (honest list)

- **Static splats only.** `registerSplatPass` renders a .spz at authored
  world coordinates — no transform (the bust doesn't follow a dragged
  anchor) and no temporal/4D playback. The animated GaussianExpo rig is
  the follow-up path for a talking, movable persona.
- **Requires the rebuilt react-viro AAR.** npm 3.6.0 predates the
  `ViroSplatPass` module; without a locally built AAR the scene shows
  the placeholder anchor (verified fallback, not a crash).
- **The remote asset is pending**; `checkPersonaManifest` validates what
  the contract needs, `PersonaAnimator` is bound to the fixture.
- **Speech animation is energy-driven**, not phoneme/viseme inference;
  `face_tracks.bin` bundles carry aligned tracks when available.
- **Equal-power, not HRTF** panning.
- **Tracking on PICO OS 5** reports capability states through
  `@expo-pico/spatial`; nothing simulates eye/body tracking the hardware
  does not provide.
- The 30-minute continuous session, FPS/memory/thermal targets, and the
  two-avatar visual acceptance are physical-device gates — not claimed
  until run on hardware.

## Testing

```sh
cd example && yarn jest src/persona-call   # 47 unit tests
```

Coverage: spawn/clamp/recenter/mouth/self-preview geometry; media clock
jitter, underrun and interrupt; speech envelope determinism and decay;
manifest validation; fixture animator gating; the full store lifecycle
(ticket → join → PCM → interrupt → end) against fakes; plus the existing
104-test suite as the three-scene regression.

Physical-device validation (PICO 4 Ultra or Swan, Fishjam session server
running):

1. `yarn pico:build && yarn pico:install --device <serial>`.
2. Enter XR, open the "Persona calling" card, Start call.
3. Verify room join, persona presence anchor at ~1.5 m, drag inside the
   comfort band, recenter, mute/volume, auto-hide controls, end call.
4. With the relay up: bidirectional speech, spatial voice while rotating
   and while dragging her, interruption, 30-minute session, FPS/memory/
   thermal capture via `yarn pico:perf`.

## Face, emotion and calls of up to four

**The face.** `personaFace.ts` merges speech, emotion and emphasis into one set
of GNM weights, the way Natalie's face bus does. The lips come from
`visemes.ts` (a small network over the audio) and, for the AI persona,
`transcriptLips.ts`, which corrects them with the live transcript. Its emotion
comes from the AI's own words. Nobody's feelings are guessed from their voice.

**Audio2Face (optional).** Set `EXPO_PUBLIC_PERSONA_FACE_URL` to a host that
speaks moyolearn's ADR-112 contract, for example GaussianExpo's
`sidecar/ace/serve.py`. The AI persona's voice is sent there in stretches, and
its frames take over the face when they arrive in time. Anything `EXPO_PUBLIC_`
ships in the app, so outside development point it at your session server and
keep the host's token there. `EXPO_PUBLIC_PERSONA_FACE_TOKEN` is for
development only.

**Four people.** Up to three others sit on an arc with you, each with their own
avatar and their own voice from their own place. A caller's avatar loads only
from the hosts your own manifests are on, or from
`EXPO_PUBLIC_PERSONA_AVATAR_HOSTS` (comma separated, https). Keep each avatar
to about 25-30k splats. When the session server returns `personaPeerId`, the AI
keeps the first seat and two people join it.
