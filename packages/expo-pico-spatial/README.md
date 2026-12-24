# expo-pico-spatial

[![partial](https://img.shields.io/badge/Spatial_SDK_6-partial-946200?style=flat-square)](../../README.md#packages)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](../../docs/FAQ.md)

PICO OS 6 WindowContainer support, configuration diagnostics and typed spatial API contracts.

> Part of the [`expo-pico`](https://github.com/mikevocalz/expo-pico) package family.

## Status

This package is alpha and Android-only.

- **Implemented:** WindowContainer open/close through the public Spatial SDK 6, with checks for SDK linkage and a compatible spatial platform. Calls return a result with a reason when unavailable.
- **Implemented diagnostics:** configured starting space/container values, SDK class probes, capability flags and native bridge status. Configured values are not observations of live space transitions.
- **Implemented, not run on a headset or emulator:** eye gaze and body tracking streams over `com.pico.spatial.tracking:tracking:6.3.4` (`EyeTrackingProvider`, `BodyTrackingProvider`). The code compiles against that artifact and its listener bookkeeping is tested with fakes. No frame has been observed on a device. See [Eye gaze and body tracking](#eye-gaze-and-body-tracking).
- **Unimplemented:** anchors, changing container properties, full-space transitions, face tracking and scene mesh retrieval/streaming. The native bridge rejects the asynchronous methods with `NOT_IMPLEMENTED` and does not advertise these capabilities. Scene-mesh and face listener registration does not produce frames.

Installing an SDK archive or enabling capability declarations does not implement the unfinished APIs. The WindowContainer bridge is independent of those methods.

## Install

Install the GitHub release packages and the pinned Nitro peer into an Expo SDK 59 app:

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

## Eye gaze and body tracking

Both streams need `enableSpatialSdk: true`, a pico or dual build, PICO OS 6 and the app in Full Space. `requestFullSpace()` is not implemented here, so the app has to start in Full Space (`spatialMode` in the core plugin). Eye tracking also needs the runtime permission `com.picovr.permission.EYE_TRACKING`: declare it with the core plugin's `eyeTracking` option and request it from the user. Body tracking needs PICO Motion Trackers in Body Tracking mode.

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

`getGazeSnapshot()` rejects with `TrackingUnavailableError` when the native module is present and the state is not `supported`. Its `supportState` names the state. Its `code` is `PERMISSION_DENIED` for `without-permission`, `NOT_SUPPORTED` for `not-in-full-space`, `device-not-supported` and `not-spatial-platform`, and `SERVICE_UNAVAILABLE` for `sdk-not-linked`.

## API

| Function                                                    | Current behavior                                                                                                                                 |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `getSpaceState()`                                           | Configured starting space: `shared-space`, `full-space` or `unknown`; not a live transition query.                                               |
| `getContainerType()`                                        | Configured container type, or `none`; not a live window query.                                                                                   |
| `getSpatialCapabilities()`                                  | False for unfinished spatial/tracking methods; reports SDK availability separately.                                                              |
| `getSpatialSdkVersion()`                                    | Compatibility presence marker `"present"` when the SDK 6 bridge classes are linked, otherwise `null`. It does not report a semantic SDK version. |
| `getSpatialSdkProbe()`                                      | SDK class presence by stable diagnostic name. Class presence does not imply method support.                                                      |
| `getLayoutBridgeStatus()`                                   | `sdkLinked`, `spatialPlatform`, `reason` and `lastError`. Use this before WindowContainer calls.                                                 |
| `openWindowContainer(id, options?)`                         | Calls the SDK 6 bridge, returning `{ ok: true }` or `{ ok: false, reason }`.                                                                     |
| `closeWindowContainer(id, options?)`                        | Closes the window with the same id/tag through the SDK 6 bridge.                                                                                 |
| `createSpatialAnchor(pose)`                                 | Rejects with `NOT_IMPLEMENTED` in this release.                                                                                                  |
| `setWindowContainerProperties(props)`                       | Rejects with `NOT_IMPLEMENTED` in this release.                                                                                                  |
| `requestFullSpace()`                                        | Rejects with `NOT_IMPLEMENTED` in this release.                                                                                                  |
| `getSceneMesh()`                                            | Rejects with `NOT_IMPLEMENTED` in this release.                                                                                                  |
| `getEyeGazeSupportState()`, `getBodyTrackingSupportState()` | The SDK provider's support state, or why it could not be asked.                                                                                  |
| `isEyeGazeAvailable()`, `isBodyTrackingAvailable()`         | True when the matching support state is `supported`.                                                                                             |
| `addGazeListener(cb)`, `addBodyListener(cb)`                | Start the provider on the first listener and return a removable subscription. Not run on a headset.                                              |
| `getGazeSnapshot()`                                         | Latest gaze frame, `null` before the first one or without the native module; rejects with `TrackingUnavailableError` when not `supported`.       |
| Scene-mesh and face listener APIs                           | Return removable subscriptions; native frame delivery is not implemented.                                                                        |

When the native module itself is absent, the throwing asynchronous wrappers retain `SERVICE_UNAVAILABLE`. This differs from an installed module whose method rejects with `NOT_IMPLEMENTED`.

Types include `PicoSpaceState`, `PicoContainerType`, `SpatialCapabilities`, `SpatialPose`, `SpatialAnchorHandle`, `WindowContainerProperties`, `WindowContainerResult`, `PicoSpatialLayoutBridgeStatus`, `TrackingSupportState`, `GazePose`, `BodyJoint` and `BodyJointName`.

## Native dependencies and diagnostics

The WindowContainer bridge uses the public Spatial SDK 6 core and foundation libraries, and the tracking streams use its tracking library. They are optional runtime dependencies enabled by this package's plugin. This is separate from PICO Platform Services (PPS); installing an account or purchases package does not enable spatial windows.

- `sdkLinked: false`: enable the spatial plugin's `enableSpatialSdk` option and rebuild the PICO flavor. Check Gradle dependency-resolution errors if needed.
- `sdkLinked: true`, `spatialPlatform: false`: the SDK classes are present, but the device cannot run the OS 6 bridge. Read `reason` for the platform result.
- `NOT_IMPLEMENTED` from an anchor, transition or scene method: native wiring is unfinished. Reinstalling SDKs or changing manifest flags will not enable it.

## Links

- [Package overview](../../README.md)
- [Quickstart](../../docs/QUICKSTART.md)
- [PICO Spatial SDK docs](https://developer.picoxr.com/document/spatial-sdk/)

## License

MIT
