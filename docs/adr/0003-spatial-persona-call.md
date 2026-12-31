# ADR 0003: Experience 04 — Spatial Persona Calling

**Status:** Proposed
**Date:** 2026-12-30
**Deciders:** Mike Allen

## Context

The example needed a fourth experience: a Vision Pro-style spatial call with a GaussianExpo persona — the remote participant world-anchored in front of the viewer, spoken through a spatial audio emitter, driven by live tracking and speech. The remote persona's final GaussianExpo asset is still being produced, and the spec explicitly forbids a substitute character.

## Decision

- A fourth selector card opens `persona-call`, a `React.lazy` scene under `src/persona-call/` like the other three. Registration is the same five touch points: `SceneId`, `CARDS`, `SCENES`, `LABELS`, thumbnail.
- The remote persona is a world-anchored `ViroNode` at an eye point spawned 1.5 m along the viewer's horizontal gaze, clamped to a 0.8–3 m comfort band and a 0.9–2.2 m eye band (`layout.ts`). `dragType="ReportOnly"` reports the drag target; the store clamps and the node follows — the same controlled-drag pattern as the spatial screen.
- State is one Zustand store, `personaCall.store.ts`. Transport, audio graph and the animator are module refs, and per-frame camera/hand feeds are module buses (`tracking.ts`) — not React state.
- Fishjam is the call transport (`callTransport.ts`), reusing the Evolve pattern: a session endpoint keeps the management token, creates the room and peers, and returns only `{url, peerToken, control}`. The app mints nothing.
- The AI persona's voice arrives as decoded 24 kHz PCM over a narrow control WebSocket, not as an RTC audio track. Remote tracks are muted at the track level, so nothing plays flat through the OS — the only playback path is the spatial one.
- `personaAudio.ts` schedules PCM chunks on the audio context's clock behind a `PannerNode` at her mouth; the listener follows the Viro camera pose with ~12 ms smoothing. One `AudioTimeline` (`mediaClock.ts`) is the lip-sync master — the mouth samples media position, never packet arrival.
- `speechAnim.ts` implements GaussianExpo's `ExpressionTimeline` (RMS energy + zero-crossing blend across jaw/spread/pucker/upper/lower channels) and merges under tracked channels exactly the way `createSpatialPersonaDriver` does.
- `avatarContract.ts` is the integration contract: manifest validation, the `PersonaAnimator` port, and the nonvisual fixture the spec allows while her asset is pending. While no asset is bound the scene draws a presence anchor — a floor ring and a dot — that is honest about not being a person.
- The controls are a `ViroUICard` plate under the persona (start/end, mute, volume, recenter, self-view, interrupt, status), auto-hidden after 6 s idle and re-shown on any interaction. `@nyc-tron/ui` is not used inside the scene: its components render RN views, which cannot mount in the Viro scene graph; the shared ViroUI theme carries the look.

## What it needs from outside this repository

- **Session server** (`EXPO_PUBLIC_PERSONA_SESSION_URL`): mints the Fishjam peer token, runs the Gemini Live session server-side, and relays its PCM + control messages on the `control` socket. Same split as Evolve's `consultation-avatar` relay; nothing healthcare is reused.
- **Stereoscopic splat pixels** need Viro's spatial avatar pass bridged to JS/native. The native `VROSpatialAvatarPass` exists in virocore (PR #137) but `viro_bridge` exposes no surface for it. Until it does, `PersonaAnimator.visual` reports `none` and the presence anchor stands.
- **The remote asset** itself: `reportRemoteManifest` validates what the contract needs before a native load; `EXPO_PUBLIC_PERSONA_REMOTE_MANIFEST_URL` names it when it exists.

## Consequences

- `example/package.json` gains `react-native-audio-api@1.0.3` (equal-power panning; HRTF via ConvolverNode later).
- `VrSceneRoot` forwards `onHandUpdate` into the hand bus; `ShowcaseScene`'s camera handler feeds the head bus. No new navigator or tracking layer — Viro remains the only OpenXR source.
- Lip-sync drift is bounded by construction (shared media clock); the 40 ms budget still needs hardware measurement.
- Phone/web builds report `fishjam`/`audioApi`/`gaussian` capability flags instead of simulating them.
