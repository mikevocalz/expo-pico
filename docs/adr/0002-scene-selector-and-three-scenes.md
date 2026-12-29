# ADR 0002: The immersive app opens on a scene selector with three scenes

**Status:** Accepted and implemented in [PR #72](https://github.com/mikevocalz/expo-pico/pull/72)
**Date:** 2026-12-24
**Deciders:** Mike Allen

## Context

`VRActivity` mounted one fixed scene, `SpatialWorkspaceScene`. The example needs to show three things in a headset: spatial layout, 360° video and a floating 2D video screen. The immersive activity is its own React root, so Expo Router routes in the 2D panel cannot switch what it shows.

## Decision

- The first thing in the headset is a selector with three panes: Layout studio, 360° video, Spatial screen. Choosing one opens it.
- Scenes have no selector or rail inside them. A small Scenes button and hardware back return to the selector. Back on the selector leaves the immersive activity.
- `showcase.store.ts` (Zustand) holds the destination. `ShowcaseScene` is the only `ViroScene` and mounts one destination at a time, so leaving a video releases its decoder. Layout, position in the video and volume survive the trip.
- Each scene is a `React.lazy` import. Its loader stays up until the scene reports it is ready, which for a video is its first playback report or an error.
- The spatial screen stores only its width. Height is always `width / (16 / 9)`, so no drag can change its shape. The corner opposite the dragged one stays put.
- Everything runs on the published `@reactvision/react-viro` 3.6.0, with no Expo Module added.
- The loader is a live Rive file. `example/modules/viro-rive`, a Nitro module private to the example, gives the surface of Viro's `AndroidViewTexture` to Rive's Android runtime. A GIF of the same animation stands in when that is not available.

## What PICO features show, and where

| Feature                 | Where                                                                                | Needs                                                          |
| ----------------------- | ------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Eye-gaze ray            | Focus on every pane, tile and handle; the studio's object says when eyes are on it   | A headset and runtime that give Viro an `EYE_GAZE` source      |
| Passthrough             | "Show my room" in the studio, "My room" on the spatial screen                        | `isPassthroughAvailable()`                                     |
| Controller vibration    | Opening a scene, choosing a video, grabbing and settling the screen, Pulse in studio | `isHapticsAvailable()`, so the mikevocalz/virocore renderer    |
| Eye tracking data, body | The studio's PICO tab shows the support state                                        | PICO OS 6 Full Space. The streams are not used by these scenes |

Gaze only focuses. A pinch, trigger or press selects.

## Not done

- The gaze and body streams in `@expo-pico/spatial` need a Full Space container. Nobody has shown that working beside Viro's immersive activity, so the studio reports support and does not draw a skeleton.
- The studio's object is a cube. `GltfModel.tsx` records a Viro GLB crash on PICO 4 Ultra that has not been retested on 3.6.0.
- Panels use Viro's own UI kit with a neon palette. `@nyc-tron` renders React Native views, and its Viro adapter needs the Viro fork.

## Verification

See the [example app guide](../EXAMPLE-APP.md#headset-test-evidence) for the maintainer’s Mux playback confirmation and the remaining device checks.

## Consequences

- `viro-rive` compiles against Viro's Android classes and reaches two package-private members, so a Viro update has to rebuild and recheck it.
- The example APK gains Rive's native runtime.
- `SpatialWorkspaceScene` and `sceneSurfaces.ts` are gone. The phone preview keeps `InteractiveCubeScene`.
- Videos come from `EXPO_PUBLIC_MUX_360_PLAYBACK_ID` and `EXPO_PUBLIC_MUX_PLAYLIST`. Without them the scene says which one is missing. These values ship in the app, so only public Mux playback IDs belong there.
