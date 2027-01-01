# Persona call setup

This guide sets up the spatial persona call in the example app: two Gaussian avatars in a 360° room, one for you and one for the other participant, with mouths driven by speech and hands driven by tracking or by gestures. It covers every setting the call reads, the three ways to run a call, what moves each avatar, and how to diagnose a call that does not work.

Headset evidence, December 2026: the first mode, [you and an AI avatar with no server](#you-and-an-ai-avatar-no-server), ran on a PICO 4 Ultra (PICO OS 5.15.7). Both avatars drew in the 360° room at 57 to 67 fps after the splat reduction in [Gaussian avatars](GAUSSIAN-AVATARS.md), the AI avatar's mouth followed Gemini's voice, your avatar's mouth followed your mic, and PICO's controller models showed and worked. The runtime reported no tracked hands in those calls, so both avatars used procedural gestures. The two Fishjam modes have not been run on a headset. The [acceptance dashboard](ACCEPTANCE-DASHBOARD.md) records the evidence per item.

Related pages:

- [Experience 04: spatial persona call](EXPERIENCE-04-SPATIAL-PERSONA-CALL.md): the architecture and the motion-packet format
- [Gaussian avatars](GAUSSIAN-AVATARS.md): packaging and loading the avatars
- [Testing on PICO](TESTING-ON-PICO.md): building, installing and reading logs on the emulator and on a headset
- [`server/persona-call/README.md`](../server/persona-call/README.md): the session relay's own reference

## What the call is

The persona call is the fourth scene in the example's scene selector (the "Persona calling" card, `example/src/showcase/SelectorScene.tsx`). The scene itself is `example/src/persona-call/PersonaCallScene.tsx`.

When the scene opens:

- A 360° backdrop (`example/assets/persona/penthouse-salon.jpg`) surrounds you.
- Two avatars stand about 1.5 m in front of you, side by side: the remote participant on your left and your own avatar on your right. Both face a point between you and the other avatar, so they look at each other and at you (`callSeats` in `example/src/persona-call/layout.ts`).
- The pair is world-anchored. The first head pose moves it to your eye height and gaze direction (`driveFrame` in `personaCall.store.ts`). You can drag it with gaze and pinch, or press **Recenter** on the call plate.
- A call plate under the avatars has **Start call**, **Mute**, **Interrupt**, **End call**, **Volume -**, **Volume +**, **Recenter**, **Self-view** and **Hide** (`example/src/persona-call/callPlate.tsx`). It hides itself after 6 seconds without interaction during a call (`CHROME_IDLE_MS` in `PersonaCallScene.tsx`).

Each avatar is a Gaussian splat drawn by the splat pass in `example/modules/splat-pass`. When a GaussianExpo Avatar Bundle is configured, GaussianExpo's driver animates it with idle motion (blinks, saccades, breathing, sway) and the call feeds it what it knows: the mouth from speech, the head and eyes from tracking, and the hands from tracking or procedural gestures (`gaussianPersona.ts`). [Gaussian avatars](GAUSSIAN-AVATARS.md) explains the loading paths.

The other participant is one of two things:

- **An AI participant.** Gemini Live is its voice. Its avatar's mouth follows Gemini's audio, and its hands gesture while it talks.
- **Another person.** Their headset sends their head, hands and a mic-derived mouth 30 times a second over a Fishjam data channel, and your app drives their avatar from that motion.

## Settings

The call reads only `EXPO_PUBLIC_*` variables, all in `example/src/persona-call/env.ts`. Expo writes them into the JavaScript bundle when it is built, so a changed value needs a new bundle: rebuild the APK, or restart Metro if you load the bundle from Metro.

Put them in `example/.env.local` (or `example/.env`; both are gitignored). `example/.env.example` lists the common ones.

> [!WARNING]
> Everything named `EXPO_PUBLIC_*` ships inside the app, where anyone with the APK can read it. Endpoints and asset URLs are fine there. Long-lived credentials are not. The Fishjam management key and the Gemini key for the relay belong in `server/persona-call/.env`, which never ships.

### Call transport

| Variable                          | What it does                                                                                                                                                               | When it is unset                                                                         |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_GEMINI_TOKEN`        | A Gemini Live credential for the direct call, with no server. When set, it wins: the app ignores the session URL and does not use Fishjam (`defaultSession` in the store). | The app uses the Fishjam path below.                                                     |
| `EXPO_PUBLIC_GEMINI_MODEL`        | The Live model for the direct call.                                                                                                                                        | `gemini-3.8-live` (`createGeminiLiveSession` in `geminiLive.ts`).                        |
| `EXPO_PUBLIC_GEMINI_VOICE`        | The prebuilt Gemini voice for the direct call.                                                                                                                             | `Aoede`.                                                                                 |
| `EXPO_PUBLIC_PERSONA_SESSION_URL` | The session endpoint the app POSTs to for a Fishjam ticket, for example the relay's `/sessions`. Must start with `http://` or `https://`.                                  | With no Gemini token either, **Start call** fails with "No session endpoint configured". |
| `EXPO_PUBLIC_PERSONA_AUTOSTART`   | `1` starts the call as soon as the avatars are drawn, retrying a failed start up to 4 times, 3 seconds apart (`PersonaCallScene.tsx`). For development.                    | You press **Start call**.                                                                |

A value that does not parse is treated as unset: the URL variables must start with `http://` or `https://`, and the Gemini variables must be non-empty after trimming.

`example/.env.example` also lists `EXPO_PUBLIC_FISHJAM_APP_ID`. No code in `example/src` reads it; the Fishjam connect URL comes from the session ticket.

### The remote participant's avatar

| Variable                                  | What it does                                                                                                                                                                                | When it is unset                                                                          |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_PERSONA_REMOTE_MANIFEST_URL` | The GaussianExpo Avatar Bundle manifest (`http(s)://`). The scene validates it while the loader is up (`preloadRemoteAsset`), and GaussianExpo animates the avatar from it.                 | No GaussianExpo animation. The plate says "Awaiting avatar asset" until a splat is drawn. |
| `EXPO_PUBLIC_PERSONA_FACE_URL`            | An Audio2Face host that speaks moyolearn's ADR-112 contract, such as GaussianExpo's `sidecar/ace/serve.py`. Only the AI persona's voice is sent there.                                      | The face comes from the on-device visemes and the transcript.                             |
| `EXPO_PUBLIC_PERSONA_FACE_TOKEN`          | Bearer token for that host. It ships in the app bundle, so use it only in development.                                                                                                      | No `authorization` header.                                                                |
| `EXPO_PUBLIC_PERSONA_AVATAR_HOSTS`        | Comma-separated hosts (https only) that callers' announced avatars may load from, besides the hosts of your own manifests.                                                                  | Only your own manifest hosts are trusted.                                                 |
| `EXPO_PUBLIC_PERSONA_SPLAT_URL`           | An `.spz` file for the splat pass: `http(s)://`, `file://` or an absolute device path. Used when there is no manifest, or together with a deform basis.                                     | The bundled placeholder bust, `example/assets/persona/persona.spz`.                       |
| `EXPO_PUBLIC_PERSONA_BASIS_URL`           | An `.spd` deform basis for that `.spz` (`http(s)://`, `file://` or a device path). With a manifest, GaussianExpo's face weights deform the splat. Without one, the speech mouth deforms it. | The splat has no face deformation of its own.                                             |
| `EXPO_PUBLIC_PERSONA_HANDS_URL`           | A `hand-rig.bin` URL (`http(s)://` only), with `hand-rig.json` beside it. Hands are drawn only when GaussianExpo draws the avatar's splats, that is with a manifest and no basis.           | No hands.                                                                                 |

### Your own avatar

| Variable                                | What it does                                                                                                                                                                       | When it is unset                                                                                                       |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_PERSONA_SELF_MANIFEST_URL` | Your Avatar Bundle manifest. In a Fishjam call it is also announced to the room.                                                                                                   | No GaussianExpo animation for your avatar, and no manifest announcement.                                               |
| `EXPO_PUBLIC_SELF_SPLAT_URL`            | Your `.spz` file, for the file-sourced pass.                                                                                                                                       | With no manifest either, you have no avatar. There is no placeholder for you (`attachSelfSplat` in `personaSplat.ts`). |
| `EXPO_PUBLIC_SELF_BASIS_URL`            | Your `.spd` deform basis. With your manifest, GaussianExpo's face weights deform it. Without a manifest, nothing drives it: only the remote avatar gets the speech-mouth fallback. | No face deformation from the file pass.                                                                                |
| `EXPO_PUBLIC_SELF_HANDS_URL`            | Your `hand-rig.bin` (`http(s)://` only). Same rule as the remote hands.                                                                                                            | No hands.                                                                                                              |

### Other settings that matter here

| Variable                     | Where it is read                         | Why it matters for the call                                                                                                                   |
| ---------------------------- | ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `EXPO_PUBLIC_XR_START_SCENE` | `example/src/showcase/showcase.store.ts` | `persona-call` opens the immersive activity straight into the call scene. This is how an emulator without controller input reaches the scene. |
| `PICO_XR_MODE`               | `example/app.config.ts`, at prebuild     | `pico-os5` (default) or `pico-swan`. See [Testing on PICO](TESTING-ON-PICO.md#3-pick-the-target-and-the-xr-mode).                             |

## Before any call

1. Build the example for your target and install it. [Testing on PICO](TESTING-ON-PICO.md) has the commands.
2. Open the app's 2D home screen once and allow the microphone. The home screen asks for `RECORD_AUDIO` when it mounts (`requestMicPermissionEarly` in `geminiLive.ts`, called from `example/src/ui/HomeScreen.tsx`). The code avoids asking inside the immersive activity, because the permission dialog resumes the 2D activity and that tears down the XR scene.
3. Decide which avatar files you have. With no avatar settings at all, the remote side shows the bundled placeholder bust and you have no avatar.
4. Enter XR, open **Persona calling**, and press **Start call**.

## You and an AI avatar, no server

The quickest call. The app opens one WebSocket straight to Gemini Live and needs no relay and no Fishjam (`example/src/persona-call/geminiLive.ts`).

```
headset mic ─ AudioRecorder, pcm16 16 kHz ─▶ Gemini Live WebSocket (BidiGenerateContent)
                                                       │
headset speakers ◀─ PannerNode at the avatar's mouth ◀─┘ pcm16 24 kHz, base64 in JSON
                         │
                         └─▶ speech animator ─▶ the AI avatar's mouth
your mic PCM ─▶ speech animator ─▶ your avatar's mouth
```

> [!CAUTION]
> This mode is for development only. `EXPO_PUBLIC_GEMINI_TOKEN` is compiled into the JavaScript bundle and sent as the `key` query parameter of the WebSocket URL. Anyone with the APK can extract it. Use an ephemeral `AQ.` token, which expires, or a key you can rotate. Never ship a build with a long-lived key. For anything you hand to someone else, use the relay instead.

### Steps

1. Get a Gemini Live credential: an ephemeral token that starts with `AQ.`, or an AI Studio key for development.
2. Add it to `example/.env.local`:

   ```sh
   EXPO_PUBLIC_GEMINI_TOKEN=<your token>
   # optional; these are the defaults
   EXPO_PUBLIC_GEMINI_MODEL=gemini-3.8-live
   EXPO_PUBLIC_GEMINI_VOICE=Aoede
   ```

3. Optionally set the avatar variables from [Settings](#settings).
4. Rebuild and install the app, then start the call.

### What happens

- The app connects to the `v1alpha` endpoint. Ephemeral `AQ.` tokens work only there; a standard key also works on it (`apiVersion` defaults to `'v1alpha'` in `createGeminiLiveSession`). There is no setting to change the API version in the app.
- It sends a setup message with the model, voice and a built-in system prompt, plus input and output transcription so a dev build can log what was said.
- The call counts as joined when Gemini answers `setupComplete`. If that does not arrive within 15 seconds, the join fails.
- About 400 ms after joining, the app sends one text turn asking the AI to greet you.
- The microphone starts after `setupComplete`: 16 kHz mono PCM in 1024-sample buffers, each sent as `realtimeInput.audio`. The same PCM drives your avatar's mouth (`onMicAudio`).
- Gemini's 24 kHz audio is played through a spatial panner at the AI avatar's mouth (`personaAudio.ts`) and fed to the speech animator on the same media clock.
- Barge-in is detected by Gemini. When it sends `interrupted`, the app flushes playback and resets the mouth. The **Interrupt** button does the same locally.
- This session has no motion channel, so the call plate shows phase text ("In call") rather than the motion status strip.

### Logs to look for

`geminiLive.ts` logs with the `[gemini]` prefix: `ws open`, `sending setup`, `setupComplete — starting mic`, `mic started active=true`, `mic peak 0.xxx` about every two seconds, `heard: …` and `said: …` transcripts, and `join timed out — no setupComplete` on failure. [Testing on PICO](TESTING-ON-PICO.md#read-logs) shows how to read them.

## You and an AI avatar over Fishjam

The production shape. A small server, `server/persona-call/relay.mjs`, holds every long-lived credential. The app receives only a short-lived Fishjam peer token and a control-socket URL (`server/persona-call/README.md`).

```
headset mic ─RTC─▶ Fishjam room ─▶ agent peer (pcm16 16 kHz) ─▶ Gemini Live
                                                                    │
headset ◀── control WebSocket: pcm16 24 kHz binary + JSON state ◀───┘
   │
   ├─▶ PannerNode at the AI avatar's mouth (the only playback path)
   └─▶ speech animator ─▶ the AI avatar's mouth
headset mic level (WebRTC audioLevel, 30 Hz) ─▶ your avatar's jaw
```

`POST /sessions` creates, in this order: a Fishjam room with `maxPeers: 2`, the Gemini Live session, the agent peer that listens to the room, and the guest peer for you. It returns `{ url, peerToken, control, personaPeerId }` with HTTP 201.

The relay does not publish the AI's audio into the room by default. The app also disables every remote audio track it receives (`trackReady` in `callTransport.ts`), so the AI's voice plays once, spatialized from the control socket's PCM.

### Steps

1. Install [Bun](https://bun.sh). The relay is a Bun service (`package.json` runs `bun relay.mjs`).
2. Create the relay's environment file and fill it in:

   ```sh
   cd server/persona-call
   cp .env.example .env   # .env is gitignored
   bun install
   ```

   | Variable                | Required | Default              | What it does                                                                                                                                |
   | ----------------------- | -------- | -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
   | `FISHJAM_APP_ID`        | yes      |                      | Your Fishjam app ID.                                                                                                                        |
   | `FISHJAM_API_KEY`       | yes      |                      | The Fishjam management token. Never leaves the relay.                                                                                       |
   | `GOOGLE_GEMINI`         | yes      |                      | A Gemini key or ephemeral token. Never leaves the relay.                                                                                    |
   | `FISHJAM_URL`           | no       | `https://fishjam.io` | The Fishjam base URL. The join URL is built from it with `http` replaced by `ws`, and the app accepts only `wss://`, so keep it `https://`. |
   | `GEMINI_LIVE_MODEL`     | no       | `gemini-3.8-live`    | The Live model.                                                                                                                             |
   | `GEMINI_VOICE`          | no       | `Aoede`              | The prebuilt voice.                                                                                                                         |
   | `GEMINI_API_VERSION`    | no       | `v1alpha`            | Ephemeral `AQ.` tokens need `v1alpha`. A standard AI Studio key also works on `v1beta`.                                                     |
   | `PERSONA_SYSTEM`        | no       | a built-in prompt    | The system instruction for the AI participant. Leave the line out of `.env` to keep the built-in prompt.                                    |
   | `PUBLISH_PERSONA_TRACK` | no       | off                  | `true` also publishes the AI's audio as a room track for other listeners. Barge-in then also flushes that track.                            |
   | `RELAY_TOKEN`           | no       | none                 | When set, `POST /sessions` and `DELETE /sessions/:room` require `Authorization: Bearer <token>`. See the note below.                        |
   | `PORT`                  | no       | `8788`               | The HTTP and WebSocket port.                                                                                                                |

   The relay exits at start with `missing env: need FISHJAM_APP_ID, FISHJAM_API_KEY, GOOGLE_GEMINI` when any of the three is empty.

3. Start it:

   ```sh
   bun run dev     # restarts on file changes
   # or
   bun run start
   ```

   It prints `persona-call session server on :8788`. Check it with `curl http://localhost:8788/health`, which answers `{ "ok": true, "sessions": 0 }`.

4. Point the app at it. A headset cannot reach your computer as `localhost`, so use your computer's LAN IP address:

   ```sh
   # example/.env.local
   EXPO_PUBLIC_PERSONA_SESSION_URL=http://192.168.1.20:8788/sessions
   # leave EXPO_PUBLIC_GEMINI_TOKEN unset, or it takes over
   ```

   The relay builds the control-socket URL from the host the app called, so the control socket uses the same LAN address.

5. Rebuild and install the app, then start the call.

> [!IMPORTANT]
> The example app's `requestSessionTicket` (`callTransport.ts`) sends no `Authorization` header. If you set `RELAY_TOKEN`, the example app's POST gets HTTP 401 and the call fails with "session endpoint answered 401". To use `RELAY_TOKEN`, put the relay behind your own backend that adds the header, or add the header in your app.

### Production

- Put the relay behind HTTPS, so the control URL it returns is `wss://` (it picks `wss` when the request arrived over `https`).
- Require authentication on session creation (`RELAY_TOKEN` or your own gateway).
- The control socket has no token check. Anyone with the room ID can connect while the session exists, so treat room IDs as capability URLs (`server/persona-call/README.md`).
- `DELETE /sessions/:room` disconnects the agent, closes Gemini and deletes the room. The example app does not call it when a call ends (`endCall` in the store leaves Fishjam and closes the control socket only). The relay keeps the session until you delete it or stop the relay with Ctrl-C, which closes every session.

### What the app does with the ticket

`requestSessionTicket` POSTs `{ "name": "guest" }` and rejects a ticket whose `url` is not `wss://`, whose `peerToken` is empty, or whose `control` does not start with `ws`. The Fishjam session then:

- connects with the peer token and reconnects on its own after a drop,
- publishes your mic with echo cancellation, noise suppression and automatic gain control (a denied mic still joins the call, silent),
- treats the peer named by `personaPeerId` as the AI participant,
- opens the control socket. Binary frames are AI PCM; JSON frames are `{ "type": "ai", "state": … }`, `{ "type": "interrupt" }` or `{ "type": "end" }`.

## You and another person over Fishjam

In this mode the other seats hold people: up to three others sit on an arc with you. Each app sends its tracked motion to the others, and each caller's voice plays from their own avatar. Read the [limitations](#what-is-not-finished-in-this-mode) before you try it: the repository has no session server for a call of people only.

```
their headset                                  your headset
  head, hands (Viro tracking)
  mic level ─▶ mouth channels
        │ 319-byte packet, 30 Hz
        └──── Fishjam lossy data channel ────▶ motion buffer (100–250 ms playout)
  join / leave / manifest                        │
        └─── Fishjam reliable data channel ──▶   ▼
                                               their avatar (in your "remote" seat)
your avatar ◀── your head, gaze, hands, mic ── your own tracking
```

### How the app tells a person from the AI

Each app announces itself on the reliable data channel when it sees the room change: a `join` message, then a `manifest` message with its `EXPO_PUBLIC_PERSONA_SELF_MANIFEST_URL` when that is set (`announceSelf` in `personaCall.store.ts`). A peer becomes a human participant when it sends any control message other than `leave`, or any motion packet (`bindMotion`).

A peer counts as the AI when the ticket's `personaPeerId` names it. Without a `personaPeerId`, any peer that has not shown itself to be a person counts as the AI until it does (`isAiPeer`).

The first human participant in room join order becomes `humanPeer`. From then on the remote avatar is driven by that person's motion instead of by speech (`driveGaussianPersonas`).

### What travels on the motion channel

- **Motion packets**, on the lossy channel, 30 times a second (`MOTION_SEND_HZ` in `remoteMotion.ts`). Each is a self-contained 319-byte datagram (`motionPacket.ts`) with:
  - your head pose and both hands (26 joint positions each, plus the wrist rotation), relative to your seat in the call,
  - 68 face weights with a tracked mask. The app has no face tracker, so only the mouth channels derived from your mic are marked tracked (`localFace`).
- **Control messages**, on the reliable channel: `join`, `leave` and `manifest`.

Splats never travel over the call. Each side loads avatars from its own settings.

The motion channel accepts a packet only from a peer that is in the room now, is not you, and is using the session it announced. Sender IDs are not authenticated, so any room member could forge another's packets. The code accepts that for a two-person room the session server controls (`motionChannel.ts`).

### How your app plays their motion

`motionBuffer.ts` turns packets that arrive late, out of order or not at all into one pose per rendered frame:

- Playout runs 100 ms behind the fastest packet to start with, and adapts between 100 ms and 250 ms to the measured jitter.
- Head and hands interpolate between buffered packets; rotations take the shorter arc.
- When packets stop, the last pose holds for 150 ms, then fades to rest over 400 ms. It never freezes on a stale pose past the hold.
- When packets return, the avatar blends back to live motion over 200 ms.

`remoteDriveInput` and `remoteHandPoses` (`remoteMotion.ts`) turn that sample into GaussianExpo driver input and splat hand poses. Their head leads the avatar's head in proportion to how present the head data is; where their hands are missing, the avatar's procedural gestures fill in.

The call plate's status strip reports the motion buffer: **Connecting**, **Live**, **Weak connection** ("Movement may lag"), **Motion paused** ("Holding the last pose") and **Back to live** (`callStatus.ts`). "Weak" waits 700 ms before showing, and a degraded status stays up at least 1.5 seconds.

### What each side needs

Both people run the example app with Fishjam, in the same Fishjam room, each with its own peer token. Each side needs:

| Setting                                    | On your headset                    | On theirs                    |
| ------------------------------------------ | ---------------------------------- | ---------------------------- |
| `EXPO_PUBLIC_PERSONA_SESSION_URL`          | a server that puts you in the room | the same server, same room   |
| `EXPO_PUBLIC_GEMINI_TOKEN`                 | unset                              | unset                        |
| `EXPO_PUBLIC_PERSONA_SELF_MANIFEST_URL`    | your avatar                        | their avatar                 |
| `EXPO_PUBLIC_PERSONA_REMOTE_MANIFEST_URL`  | **their** avatar                   | **your** avatar              |
| `EXPO_PUBLIC_*_HANDS_URL`, splat and basis | to match the manifests above       | to match the manifests above |

Each caller announces their own manifest, and your app shows it in their seat when it is on a trusted host: a host of your own manifests, or one listed in `EXPO_PUBLIC_PERSONA_AVATAR_HOSTS` over https (`trustedAvatar` in `personaSplat.ts`). Otherwise the seat shows the avatar your own settings name. Keep each avatar to about 25–30k splats.

Each caller's voice is tapped from their WebRTC track as 24 kHz PCM and played from their avatar; the track itself stays silent, so nobody is heard twice. The tap needs `@fishjam-cloud/react-native-webrtc` 0.32 or later, which the example pins.

### Session server

The relay in `server/persona-call/` cannot set up this mode. Every `POST /sessions` creates a new room with `maxPeers: 2` and puts the AI agent in it, so a second person can neither join that room nor be the only other peer.

You need a session server that:

1. creates one room,
2. answers each participant's `POST` with `{ "url": "wss://…", "peerToken": "…" }` for that room, and
3. leaves out `control` and `personaPeerId`, since there is no AI.

The ticket contract is `requestSessionTicket` in `callTransport.ts`. No such server is in this repository.

### What is not finished in this mode

Read from the code on this branch; none of it is covered by a headset run:

- **No session server for a call of people only.** See [Session server](#session-server).
- **No face tracking.** Only the mic-derived mouth is sent. The rest of the face comes from the receiving side's idle motion.
- The in-memory fixture room (`createFixtureNetwork` in `motionChannel.ts`) and the tests in `example/src/persona-call/__tests__/motionCall.test.ts` exercise two clients with loss, delay and jitter. That is the only two-person evidence in the repository.

## What moves each avatar

The scene calls `driveFrame` on every rendered frame. Anything a frame does not supply is left untracked, and GaussianExpo's idle motion fills it.

### Tracking sources

`example/src/persona-call/tracking.ts` holds the per-frame inputs outside React state:

| Bus       | Written by                                                                   | Contents                                                         |
| --------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `headBus` | `ShowcaseScene.tsx` (`writeHeadPose`), from the Viro camera transform        | head position, forward and up                                    |
| `handBus` | `VrSceneRoot.tsx` (`writeHandFrame`), from Viro's hand-joint events          | each hand's OpenXR joints, or null when that hand is not tracked |
| `gazeBus` | `PersonaCallScene.tsx` (`recordGazeHit`), where your gaze ray hits the scene | the hit point and when it happened                               |

### Your avatar

| Part  | With tracking                                                                                                                                                                                         | Without tracking                                                   |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| Mouth | Your voice, through the speech animator (below). Gemini mode feeds it your mic PCM; Fishjam mode feeds it the published mic's level at 30 Hz, which moves the jaw only (`pollMicLevel`, `feedLevel`). | Idle motion. Needs a 68-channel rig (GNM Head v4).                 |
| Head  | Your headset pose, converted into your seat's frame (`selfDriveInput` in `selfMotion.ts`).                                                                                                            | Idle head drift and sway.                                          |
| Eyes  | Aimed at your latest gaze hit, if it is less than 0.35 s old (`GAZE_STALE_S`), within ±0.6 rad yaw and ±0.45 rad pitch.                                                                               | Look toward the remote avatar (`lookDirectionTo`).                 |
| Hands | Retargeted from your tracked joints (`trackedHandPose` in `handRig.ts`). Each hand switches on its own. The log prints `[persona] own hands: left=tracked right=gestured` when that changes.          | Procedural gestures that follow your voice (`createHandGestures`). |
| State | "Speaking" while you talk, "listening" while the other side talks.                                                                                                                                    | Idle.                                                              |

### The AI's avatar

| Part  | Source                                                                                                                                                                                                                    |
| ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mouth | Gemini's audio, through the speech animator, sampled at the audio play-head. Needs a 68-channel rig for GaussianExpo; with only a deform basis, the 68 coefficients go straight to the splat pass (`setSplatExpression`). |
| Eyes  | Toward your avatar's seat.                                                                                                                                                                                                |
| State | GaussianExpo's conversation state from the AI presence: speaking, thinking or listening (`conversationOf`).                                                                                                               |
| Hands | Procedural gestures only. Nobody tracks the AI's hands; your hand tracking never moves its body.                                                                                                                          |

### A remote person's avatar

| Part  | Source                                                                                      |
| ----- | ------------------------------------------------------------------------------------------- |
| Face  | Their tracked face channels from the packet (only the mouth is tracked today).              |
| Head  | Their head pose, blended with "look at the other avatar" by how present their head data is. |
| Hands | Their tracked hands, blended over procedural gestures where a hand or joint is missing.     |

### The speech animator

`example/src/persona-call/speechAnim.ts` turns audio into mouth shapes for both avatars:

- **Three bands.** Each 20 ms of audio is split at about 700 Hz and 3 kHz. Low energy reads as a rounded vowel or a nasal (oo, oh, m), high energy as a fricative through nearly closed teeth (s, sh, f), and the middle as an open or wide vowel (ah, ee).
- **Compressed loudness.** A quiet word still opens the mouth; a loud one does not gape.
- **Springs.** Each mouth channel follows its target through a critically damped spring. Opening is faster (30 ms attack) than closing (140 ms release).
- **Look-ahead.** The mouth aims 55 ms ahead of the play-head, because lips start a sound before it is heard.
- **Conversational smile.** With no face tracking, a faint smile stays on, warming as the speaker starts and finishes a turn. A wide jaw or pursed lips flatten it.
- **Blinks** come from a seeded schedule, every 2.5 to 4.5 seconds.
- **Silence.** When the AI's play-head runs dry between sentences, the mouth eases shut on real time instead of freezing open.

The channel map is `GNM68_MOUTH`: jaw 24, lip stretch 42/43, pucker 40/41, upper lip 61/62, lower lip 51/52, smile 32/33, blink 12/13, in `XR_ANDROID_face_tracking` order.

## Troubleshooting

### The call does not start

The plate shows "Call failed" and one of these messages, all from `startCall` in `personaCall.store.ts`, `requestSessionTicket` in `callTransport.ts`, or the browser `fetch`:

| Message                                                                                      | Cause                                                                                                                                             | Fix                                                                                                                                                              |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No session endpoint configured (EXPO_PUBLIC_PERSONA_SESSION_URL or EXPO_PUBLIC_GEMINI_TOKEN) | Neither variable is in the bundle, or the URL does not start with `http(s)://`.                                                                   | Set one, then rebuild the bundle.                                                                                                                                |
| No call transport in this build (Fishjam absent, EXPO_PUBLIC_GEMINI_TOKEN unset)             | A session URL is set but the Fishjam packages could not be loaded.                                                                                | Check `@fishjam-cloud/ts-client` and `@fishjam-cloud/react-native-webrtc` are installed, then rebuild the APK.                                                   |
| Network request failed                                                                       | The headset cannot reach the session URL.                                                                                                         | Use the LAN IP, not `localhost`; check the relay is running and the port is open.                                                                                |
| session endpoint answered 401                                                                | `RELAY_TOKEN` is set; the example app sends no bearer token.                                                                                      | Unset `RELAY_TOKEN` for development. See [the note above](#you-and-an-ai-avatar-over-fishjam).                                                                   |
| session endpoint answered 503                                                                | The relay could not create the room, the agent or the Gemini session. Its JSON body has the error.                                                | Read the relay's console and the response body. Check the Fishjam and Gemini credentials.                                                                        |
| ticket has no wss url                                                                        | `FISHJAM_URL` on the relay is not `https://`.                                                                                                     | Use an `https://` Fishjam URL.                                                                                                                                   |
| ticket has no peer token, bad control url, session endpoint returned a non-object ticket     | The session server does not follow the ticket contract.                                                                                           | Return `{ url, peerToken, control?, personaPeerId? }`.                                                                                                           |
| could not join the Fishjam room                                                              | The Fishjam connect failed. The store shows the same text when the **Gemini** socket fails, because both paths report a failed join the same way. | In Gemini mode, look for `[gemini] join timed out — no setupComplete` or `[gemini] ws error`: an expired `AQ.` token or a wrong model name are the usual causes. |

During a call, "Reconnecting…" with `Connection dropped: disconnected`, `socket closed`, `auth error`, `gemini socket error` or `gemini socket closed <code>` means the transport dropped (`dropped` events). Fishjam reconnects on its own; a dropped Gemini socket does not reconnect.

### The avatars do not appear

The plate's asset line and the logs say why (`describeAsset` in `avatarContract.ts`, `attachAnimated` in `personaSplat.ts`):

- **"Awaiting avatar asset"** and only a floor ring and markers: the splat pass is not in this build. The `@viro-external/splat-pass` config plugin does nothing when no virocore checkout is found, and the published `@reactvision/react-viro` AAR predates the `ViroSplatPass` module. See [Experience 04](EXPERIENCE-04-SPATIAL-PERSONA-CALL.md#splat-rendering-out-of-the-box).
- **"Avatar rejected: …"**: the manifest failed `checkPersonaManifest` (for example "unsupported manifest version", "bad splats payload", "no androidXR target") or could not be fetched ("manifest fetch failed: HTTP 404").
- **`[persona] <name> is not animated by GaussianExpo: …`** in the log (the scene labels the two avatars with fixed names): the avatar is drawn from the `.spz` but GaussianExpo refused the bundle. Common reasons: "GaussianExpo or its splat pass is not in this build", a byte count that does not match the manifest, or "manifest URL … has no folder".
- **Your avatar is missing**: you set neither `EXPO_PUBLIC_PERSONA_SELF_MANIFEST_URL` nor `EXPO_PUBLIC_SELF_SPLAT_URL`. There is no placeholder for you.
- **Hands are missing**: hands need a manifest, a hands URL starting with `http(s)://`, a `hand-rig.json` beside the `.bin`, and no basis URL. Look for `[persona] remote hands unavailable` or `hands refused`.
- **The loader never clears**: it waits up to 20 seconds for the manifest check and the first sorted splat frame, then opens anyway.

### The mouths do not move

- The rig is not a 68-channel GNM Head v4 rig. The speech mouth is only fed to rigs with `expressionCount === 68`.
- No audio reaches the animator: see the next section.
- With a deform basis and no manifest, the log line `[deform] pushed=false` means this splat-pass build cannot take expression weights.
- Your own mouth in Fishjam mode moves the jaw only, from the WebRTC level. If it never moves, the mic permission was denied or the transport returns no level.

### No audio

- **You hear nothing from the AI.** `react-native-audio-api` must be present; without it there is no spatial playback. In Fishjam mode the AI's voice comes only over the control socket. If the plate says "Interrupting is unavailable", the control socket is not open. Check that the ticket has a `control` URL the headset can reach.
- **The AI does not hear you.** Allow the microphone from the 2D home screen before entering XR. In Gemini mode, `[gemini] mic peak 0.000` lines mean the mic delivers silence; `AudioRecorder missing` means the audio module is absent. Check the **Mute** button.
- **Volume -** and **Volume +** do not change the loudness. They update the store's `volume`, but both transports' `setVolume` are empty and the audio graph does not read it (`setVolume` in `callTransport.ts` and `geminiLive.ts`). Use the headset's volume.
- **You hear the AI twice.** You set `PUBLISH_PERSONA_TRACK=true` and something else plays the room track. The example app mutes remote tracks.
- **You do not hear a human participant.** Expected today; see [What is not finished in this mode](#what-is-not-finished-in-this-mode).

## Privacy and credentials

- Keep the Fishjam management key and the relay's Gemini key in `server/persona-call/.env`. It is gitignored and never ships. The relay prints only the first 8 characters of the Fishjam app ID.
- Never ship a long-lived Gemini key in `EXPO_PUBLIC_GEMINI_TOKEN`. It is readable from the APK and is sent in the WebSocket URL.
- Keep `.env` and `.env.local` files out of git, in both `example/` and `server/persona-call/`.
- Keep avatar captures, splat files, deform bases and hand rigs outside the repository. Host them where the headset can fetch them, or push them to the device and use `file://` paths where the variable accepts them. The only avatar asset in the repository is the generated placeholder bust.
- Packets on the motion channel are not authenticated. Use rooms your session server controls, with two participants.
