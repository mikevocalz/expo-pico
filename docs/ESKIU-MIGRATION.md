# Expo PICO: Eskiu runtime

Where the Eskiu-compiled C ABI sits next to the Nitro modules in `@expo-pico/core`, and which parts of the plan exist today.

## Target architecture

TypeScript/React Native -> Nitro Modules V1 HybridObjects (Kotlin) -> either PICO Java/Kotlin SDKs
or the Eskiu C ABI. ViroCore consumes the same Eskiu C ABI directly for hot XR paths.

An earlier plan replaced Nitro with Expo Modules v2. The project kept Nitro instead and moved every
package to Nitro V1; the Eskiu pieces below are unchanged by that decision.

### Move to Eskiu

This is the planned scope. What exists today is listed under [Status](#status).

- capability bitsets and runtime state snapshots
- pose/quaternion/vector transforms
- eye/face/body/hand frame normalization
- scene mesh filtering/index transforms and plane processing
- passthrough/foveation/refresh-rate state calculations
- haptic parameter normalization
- fixed-layout packets shared with ViroCore

### Keep in Kotlin

PICO Platform Service SDKs are AAR/Java APIs. Account, IAP, achievements, leaderboards, rooms,
social, subscription and notifications call them from their Nitro HybridObjects.

### Android linking

The pinned compiler is Eskiu 0.17.0 (`packages/internal/pico-eskiu-runtime/cmake/eskiu-version.txt`,
installed by `scripts/install-eskiuc.sh`). Expo PICO uses `eskiuc` as the object compiler for
arm64 and lets CMake/NDK clang link the final shared library. Consuming apps do not need the
compiler: the release package carries the compiled object under `android/eskiu-runtime/`.

## Status

As of 2026-12-23:

- Eskiu doctor (`yarn eskiu:doctor`), the arm64 object helper and the C ABI header
  (`packages/internal/pico-eskiu-runtime/include/expo_pico_eskiu.h`) are in place. The header
  declares clamp, capability-bit, haptic-amplitude and passthrough-level helpers, the Viro ABI
  version and negotiation calls, pose, plane and scene-mesh packet validators, and the icon mesher.
  The eye, face, body and hand frame normalization in the list above is not in the header.
- Core links the Eskiu runtime into `libExpoPicoCore.so` next to its Nitro sources and exposes
  icon meshes through `PicoRuntime.getIconMesh`.
- `yarn audit:native-bridge:strict` fails on any native bridge that is not Nitro V1.
- CI's `eskiu` job runs the host tests, the scripts behind `yarn test:eskiu` and
  `yarn test:eskiu:pin`. The runtime has not been run on a headset.

## Guardrails

- Preserve the public TypeScript API while internals move.
- Never redistribute PICO SDK AARs.
- Mobile and other non-PICO builds do not require Eskiu.
- PICO builds target arm64.
- Require size and native-heap comparisons before removing the old path for each slice.
