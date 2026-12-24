# expo-pico-spatial

[![partial](https://img.shields.io/badge/Spatial_SDK_6-partial-946200?style=flat-square)](../../README.md#packages)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](../../docs/FAQ.md)

PICO OS 6 WindowContainers, Full Space, window size, and eye and body tracking over the public PICO Spatial SDK 6.

> Part of the [`expo-pico`](https://github.com/mikevocalz/expo-pico) package family.

## Status

This package is alpha and Android-only.

Every export calls PICO Spatial SDK 6.3.4 (`com.pico.spatial.core:core`, `com.pico.spatial.tracking:tracking`) or reads the runtime. The signatures were read from those artifacts' bytecode and the listener and validation logic is tested with fakes. Nothing in this package has been run on a headset or emulator.

- **WindowContainers:** `openWindowContainer` and `closeWindowContainer` register the container name with the SDK and call `SpatialContainerManager`. They return a result with a reason when unavailable.
- **Full Space:** `requestFullSpace` opens a Stage with `SpatialContainerManager.openStageForResult` and resolves on the OS's answer. `exitFullSpace` closes it. `getSpaceState` reads the live state and `addSpaceStateListener` reports changes. See [Full Space](#full-space).
- **Window properties:** `setWindowContainerProperties` resizes, minimizes and restores the window hosting the app, checked against the OS size limits. See [Window size](#window-size).
- **Tracking:** eye gaze and body tracking streams over `EyeTrackingProvider` and `BodyTrackingProvider`. See [Eye gaze and body tracking](#eye-gaze-and-body-tracking).
- **Diagnostics:** SDK class probes, runtime capability flags, the linked SDK version and native bridge status.

There is no anchor, scene mesh or face tracking API. SDK 6.3.4 has none to call; see [Removed in 3.0](#removed-in-30).

## Install

Install the GitHub release packages and the pinned Nitro peer into an Expo SDK 58 or 59 app:

```bash
npm install "github:mikevocalz/expo-pico#release/core" "github:mikevocalz/expo-pico#release/platform-service-common" "github:mikevocalz/expo-pico#release/spatial" react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887
```

The packages are not published on npm. See [Installing from GitHub](../../docs/INSTALL-FROM-GITHUB.md) for release pins and peer dependencies. Keep the package-manager lockfile.

## Configure

For SDK 6 WindowContainer support on a compatible OS 6 device, add the core and spatial plugins to your existing Expo config:

```ts
plugins: [
  [
    '@expo-pico/core',
    {
      buildVariant: 'pico',
      xrMode: 'pico-swan',
      appType: '2d',
      spatialMode: '2d',
    },
  ],
  ['@expo-pico/spatial', { enableSpatialSdk: true }],
];
```

Use the [Quickstart](../../docs/QUICKSTART.md) for the remaining app config. Then regenerate and build:

```bash
npx expo prebuild --clean --platform android
npx expo run:android --variant picoDebug
```

`enableSpatialSdk` adds the public Maven Spatial SDK dependencies to PICO builds. Prebuild writes their declarations; Gradle resolves them during the Android build. You do not download AARs into `vendor/pico-sdk/`. PICO OS 5 and ordinary Android devices do not provide the required OS 6 spatial platform; inspect bridge status before opening a window.

## Open a WindowContainer

```ts
import {
  getLayoutBridgeStatus,
  openWindowContainer,
  closeWindowContainer,
} from '@expo-pico/spatial';

const status = getLayoutBridgeStatus();
if (status.sdkLinked && status.spatialPlatform) {
  const result = openWindowContainer('tools', { tag: 'main' });
  if (!result.ok) console.warn(result.reason);
} else {
  console.warn(status.reason);
}

// Later, close the same id and tag:
const result = closeWindowContainer('tools', { tag: 'main' });
if (!result.ok) console.warn(result.reason);
```

The window hosts the current activity's class. `{ ok: true }` means the SDK call returned successfully. The SDK provides no completion signal, so this result does not confirm a visible window. Inspect the headset and `ExpoPicoSpatial` logcat output when validating behavior.

## Full Space

```ts
import {
  addSpaceStateListener,
  exitFullSpace,
  getSpaceState,
  requestFullSpace,
} from '@expo-pico/spatial';

getSpaceState(); // 'shared-space' | 'full-space' | 'unknown', read from the OS on every call

const subscription = addSpaceStateListener((state) => {});

await requestFullSpace(); // resolves when the OS answers Allowed
await exitFullSpace();
subscription.remove();
```

`requestFullSpace()` registers a Stage named `expo-pico-full-space` that hosts the app's current activity and opens it. The Stage is there so the app is in Full Space and tracking data flows. Viro and OpenXR stay the renderer and the immersive path.

It rejects with a `PicoServiceError`:

| `code`                  | When                                                                   |
| ----------------------- | ---------------------------------------------------------------------- |
| `PERMISSION_DENIED`     | The OS answered `OpenResult.NotAllowed`.                               |
| `UNKNOWN`               | The OS answered `OpenResult.Failure`. The message has the result code. |
| `CANCELLED`             | A newer `requestFullSpace()` replaced this one before the OS answered. |
| `NOT_SUPPORTED`         | The device is not PICO OS 6.                                           |
| `INITIALIZATION_FAILED` | There is no foreground activity.                                       |
| `SERVICE_UNAVAILABLE`   | The native module or the Spatial SDK is missing (`enableSpatialSdk`).  |

Two limits come from the SDK. It reports the result only when its framework call returns, and swallows a failure of that call, so the promise can stay pending. And it has no space-state callback: `addSpaceStateListener` re-reads the state after `requestFullSpace`, after `exitFullSpace`, and on each state event of the Stage this package opened, and calls you when the value changed. A change from anywhere else shows in `getSpaceState()` only.

`exitFullSpace()` closes the Stage `requestFullSpace()` opened. For a Full Space the app entered another way the SDK returns false and the call rejects with `UNKNOWN`.

## Window size

```ts
import { getWindowContainerConstraints, setWindowContainerProperties } from '@expo-pico/spatial';

const limits = getWindowContainerConstraints();
// { minWidthDp, maxWidthDp, minHeightDp, maxHeightDp } | null

await setWindowContainerProperties({ widthDp: 960, heightDp: 720 });
await setWindowContainerProperties({ minimized: true }); // Full Space only
```

The call acts on the WindowContainer hosting the app's current activity. `widthDp` and `heightDp` go together, have to be whole numbers, and are checked against `getWindowContainerConstraints()` before `SpatialContainerManager.resizeWindowContainer` runs; anything else rejects with `INVALID_ARGUMENT`. The SDK keeps the window's depth. The limits come from the framework in dp; the SDK does not state the unit of the resize call, and this package passes the same numbers.

`minimized` calls `minimizeWindowContainerById` or `restoreWindowContainerById`. The SDK only does that while a Stage is open, so outside Full Space the call rejects with `NOT_SUPPORTED`.

The SDK finds the window through its own container table. When it holds no entry for the activity the call rejects with `NOT_FOUND` and `getWindowContainerConstraints()` returns `null`.

## Eye gaze and body tracking

Both streams need `enableSpatialSdk: true`, a `pico` or `dual` build, PICO OS 6 and the app in Full Space. While `getEyeGazeSupportState()` is `not-in-full-space`, call [`requestFullSpace()`](#full-space), or start the app in Full Space with `spatialMode` in the core plugin. Eye tracking also needs the runtime permission `com.picovr.permission.EYE_TRACKING`: declare it with the core plugin's `eyeTracking` option and request it from the user. Body tracking needs PICO Motion Trackers in Body Tracking mode.

```ts
import {
  addGazeListener,
  addBodyListener,
  getEyeGazeSupportState,
  getGazeSnapshot,
} from '@expo-pico/spatial';

const state = getEyeGazeSupportState();
// 'supported' | 'device-not-supported' | 'not-in-full-space' | 'without-permission'
// | 'sdk-not-linked' | 'not-spatial-platform' | 'native-module-unavailable' | 'unknown'

const gaze = addGazeListener(({ position, rotation, direction, timestamp }) => {});
const body = addBodyListener((joints, timestamp) => {
  const head = joints.find((joint) => joint.name === 'head');
});

const latest = await getGazeSnapshot(); // null until a listener has received a frame

gaze.remove();
body.remove();
```

The first listener starts the SDK provider and removing the last one stops it. You can register before the state is `supported`; the SDK starts delivering once the app is in Full Space with the permission granted. The support state changes while the app runs, so read it when you need it.

Poses are in the coordinate system of the current Stage. `GazePose.direction` is `rotation` applied to (0, 0, -1), following PICO's eye tracking sample, which treats local -Z under the gaze rotation as in front of the gaze. `timestamp` is the SDK's value; PICO does not document its unit. Body joints carry one of the SDK's 24 joint names (`pelvis`, `left-hip`, … `right-hand`). The body provider is started without requesting Motion Tracker calibration.

`getGazeSnapshot()` rejects with `TrackingUnavailableError` when the native module is present and the state is not `supported`. Its `supportState` names the state. Its `code` is `PERMISSION_DENIED` for `without-permission`, `NOT_SUPPORTED` for `not-in-full-space`, `device-not-supported` and `not-spatial-platform`, `SERVICE_UNAVAILABLE` for `sdk-not-linked`, and `UNKNOWN` for `unknown`.

## API

| Function                                                    | Behavior                                                                                                                                   |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `getSpaceState()`                                           | Live `ContextExt.getSelfSpaceState`: `shared-space`, `full-space` or `unknown`.                                                            |
| `addSpaceStateListener(cb)`                                 | Reports space-state changes seen after this package's own calls and its Stage's events. Returns a removable subscription.                  |
| `requestFullSpace()`, `exitFullSpace()`                     | Open and close this package's Stage. See [Full Space](#full-space).                                                                        |
| `getContainerType()`                                        | The container mode the app was built with, or `none`. A build setting, not a live query.                                                   |
| `getSpatialCapabilities()`                                  | `spatialSdkAvailable` (SDK classes linked) and `spaceStates` (linked and `SpatialBuild.isSpatialPlatform()`).                              |
| `getSpatialSdkVersion()`                                    | The linked SDK's `pico.spatial.sdk_version_string` manifest value, for example `6.3.4`, or `null`.                                         |
| `getSpatialSdkProbe()`                                      | SDK class presence by stable diagnostic name. Class presence does not imply method support.                                                |
| `getLayoutBridgeStatus()`                                   | `sdkLinked`, `spatialPlatform`, `reason` and `lastError`. Use this before WindowContainer calls.                                           |
| `openWindowContainer(id, options?)`                         | Registers and opens the container, returning `{ ok: true }` or `{ ok: false, reason }`.                                                    |
| `closeWindowContainer(id, options?)`                        | Closes the window with the same id/tag.                                                                                                    |
| `getWindowContainerConstraints()`                           | OS size limits for the app's window in dp, or `null`.                                                                                      |
| `setWindowContainerProperties(props)`                       | Resize, minimize or restore the app's window. See [Window size](#window-size).                                                             |
| `getEyeGazeSupportState()`, `getBodyTrackingSupportState()` | The SDK provider's support state, or why it could not be asked.                                                                            |
| `isEyeGazeAvailable()`, `isBodyTrackingAvailable()`         | True when the matching support state is `supported`.                                                                                       |
| `addGazeListener(cb)`, `addBodyListener(cb)`                | Start the provider on the first listener and return a removable subscription.                                                              |
| `getGazeSnapshot()`                                         | Latest gaze frame, `null` before the first one or without the native module; rejects with `TrackingUnavailableError` when not `supported`. |

When the native module itself is absent, `requestFullSpace()`, `exitFullSpace()` and `setWindowContainerProperties()` reject with `SERVICE_UNAVAILABLE` and `getGazeSnapshot()` resolves `null`. The getters return `unknown`, `none`, `null`, `{}` or all-false, the two support-state getters return `native-module-unavailable`, the WindowContainer calls return `{ ok: false, reason }`, and listeners return a subscription that never fires.

Types include `PicoSpaceState`, `PicoContainerType`, `SpatialCapabilities`, `WindowContainerProperties`, `WindowContainerConstraints`, `WindowContainerOptions`, `WindowContainerResult`, `PicoSpatialLayoutBridgeStatus`, `TrackingSupportState`, `GazePose`, `BodyJoint`, `BodyJointName`, `ExpoPicoEyeGazeModuleInterface` and `ExpoPicoBodyTrackingModuleInterface`. `TrackingUnavailableError` is exported as a class.

### Layout helpers

These are pure TypeScript, except `getSpatialLayoutReadiness()`, which reads `getSpatialSdkProbe()` and `getLayoutBridgeStatus()`. The shell geometry is described in [ADR 0001](../../docs/adr/0001-spatial-shell-rail-main-detail.md).

| Export                                                                    | What it does                                                                                                        |
| ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `createSpatialShell(tokens)`, `attachedWindowFrame(window)`               | Geometry for the rail, main panel and detail panel.                                                                 |
| `detailPanelCommand(input)`, `detailPanelStatusAfter(event)`              | Whether to open or close the detail panel, and its status after a lifecycle event.                                  |
| `fitMainContent(width, height, aspectRatio)`                              | The largest centred frame of an aspect ratio inside a host, or `null` before the host has a size.                   |
| `resolvePicoLayoutPrimitive(role, placement?)`                            | The Spatial SDK primitive name for a layout role. Only the WindowContainer open and close calls are bound natively. |
| `layoutReadinessFromProbe(probe, bridge?)`, `getSpatialLayoutReadiness()` | Which spatial UI classes are present and whether the WindowContainer bridge can run.                                |
| `ATTACHED_WINDOW_GAP_DP`, `PANEL_WIDTH_RANGE_DP`, `RAIL_WINDOW_LABEL`     | Constants the shell uses.                                                                                           |

Their types: `SpatialShell`, `SpatialShellTokens`, `SpatialWindowSpec`, `SpatialWindowPlacement`, `SpatialAnchorHorizontal`, `SpatialAnchorPoint`, `SpatialOffsetStep`, `DetailPanelStatus`, `DetailPanelEvent`, `MainContentFrame`, `PicoSpatialLayoutRole`, `PicoSpatialLayoutPlacement`, `PicoSpatialLayoutPrimitive` and `PicoSpatialLayoutReadiness`.

The plugin options `anchorPersistence` and `sceneMeshEnabled` only write `<uses-feature>` entries to the manifest. No API in this package depends on them.

## Removed in 3.0

3.0 is the pending major version; see [Migrating to 3.0](../../docs/MIGRATING-TO-3.0.md). These exports had no native code behind them. The 6.3.4 `core`, `foundation` and `tracking` artifacts were searched class by class for face, blend-shape, mesh, plane, scene, anchor and persistence APIs. The tracking artifact has `body`, `controller`, `eye`, `hand`, `hmd` and `motion` packages only, and the matches in `core` are rendering classes (`MeshResource`, `AnchorEntity`, `BlendShapeControllerComponent`).

| Removed API                                                                                                        | Why                                                                              | Use instead                                                                                         |
| ------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `createSpatialAnchor`, `SpatialAnchorHandle`, `SpatialPose`                                                        | SDK 6.3.4 has no anchor API. The call always rejected.                           | Nothing in this package.                                                                            |
| `getSceneMesh`, `addSceneMeshUpdateListener`, `isSceneMeshAvailable`, `SceneMesh`, `SceneMeshRaw`                  | SDK 6.3.4 has no scene mesh API. The call rejected and the listener never fired. | Nothing in this package.                                                                            |
| `addFaceListener`, `isFaceTrackingAvailable`, `FaceBlendShapes`                                                    | SDK 6.3.4 has no face tracking API. The listener never fired.                    | Nothing in this package.                                                                            |
| `SpatialCapabilities.spatialAnchors`, `sceneUnderstanding`, `passthrough`, `handTracking`                          | They were hard-coded `false`.                                                    | Hand tracking and passthrough are `@expo-pico/core` calls.                                          |
| `WindowContainerProperties.width`, `height`, `depthOffset`, `resizable`                                            | The SDK has no runtime setter for depth offset or resizability.                  | `widthDp` and `heightDp`.                                                                           |
| `ExpoPicoSpatialModuleInterface`, `ExpoPicoSceneMeshModuleInterface`, `ExpoPicoFaceTrackingModuleInterface`        | Unused leftovers from the Expo Modules bridge.                                   | Nothing.                                                                                            |
| `getSpatialSdkVersion()` returning `"present"`                                                                     | Replaced by the linked SDK's version string.                                     | The same call. It now returns the version string, for example `6.3.4`.                              |
| `getSpaceState()` returning the configured `spatialMode`                                                           | It returned the build setting, not the live state.                               | The same call for the live state. `getSpatialMode()` in `@expo-pico/core` has the configured value. |
| `PicoSpatialLayoutReadiness.legacySpatialRuntimePresent`, the `legacySpatialAnchors` key of `getSpatialSdkProbe()` | They looked for a pre-OS 6 anchor class that no build of this package links.     | Nothing.                                                                                            |
| `GazePose.valid`                                                                                                   | The SDK has no source for it.                                                    | `GazePose.rotation` and `timestamp`.                                                                |
| Native `eyeGazeAvailable` and `bodyTrackingAvailable` properties                                                   | Replaced by the support-state calls.                                             | `getEyeGazeSupportState()` and `getBodyTrackingSupportState()`.                                     |

If PICO's OpenXR runtime offers anchors, scene meshes or face tracking as extensions, the Viro/OpenXR immersive path is where an app would reach them. This repository does not bind them.

## Native dependencies and diagnostics

Containers, Full Space and window properties use the public Spatial SDK 6 core and foundation libraries, and the tracking streams use its tracking library. They are optional runtime dependencies enabled by this package's plugin. This is separate from PICO Platform Services (PPS); installing an account or purchases package does not enable spatial windows.

- `sdkLinked: false`: enable the spatial plugin's `enableSpatialSdk` option and rebuild the PICO flavor. Check Gradle dependency-resolution errors if needed.
- `sdkLinked: true`, `spatialPlatform: false`: the SDK classes are present, but the device cannot run the OS 6 bridge. Read `reason` for the platform result.
- `getSpaceState()` is `unknown` on a PICO OS 6 headset: read `getLayoutBridgeStatus().lastError` and the `ExpoPicoSpatial` logcat tag.

## Links

- [Package overview](../../README.md)
- [Quickstart](../../docs/QUICKSTART.md)
- [PICO Spatial SDK docs](https://developer.picoxr.com/document/spatial-sdk/)
