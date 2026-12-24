# PICO Spatial SDK 6 layout bridge

What `@expo-pico/spatial` binds from PICO Spatial SDK 6.3.4, and how an app tells a linked SDK from a working bridge.

Status as of 2026-12-23: the SDK is linked through the config plugin and the window container and Full Space calls are bound. CI compiles them. None of it has been run on a PICO OS 6 device or the PICO emulator.

## Why this bridge exists

The original `@expo-pico/spatial` bridge was scaffolded around the earlier PVR-era Spatial SDK. One probe of that family remains (`com.picovr.spatial.SpatialAnchorManager`), reported as `legacySpatialRuntimePresent`.

PICO's current public Spatial SDK 6.3.4 documents the newer `com.pico.spatial.*` API family, including:

- `WindowContainer` (planar or volumetric);
- `Subwindow`;
- `Augment`;
- `Toolbar`;
- `SpatialPopup`;
- `Stage`;
- `AttachmentPanelComponent` for Android View content;
- `SpatialNavigator` for container lifecycle.

The package has a runtime probe for these classes and a JavaScript layout contract that reports which native operations are bound.

## Readiness model

`getSpatialLayoutReadiness()` separates two questions:

1. Is the PICO Spatial SDK 6 runtime present on the classpath and the headset?
2. Has `@expo-pico/spatial` bound the corresponding native call?

`nativeLayoutBridgeBound` is `true` only when all three hold:

- the WindowContainer open/close bridge is compiled into `HybridPicoSpatial`;
- the PICO Spatial SDK (`com.pico.spatial.core:core:6.3.4`) is in the APK, via `enableSpatialSdk: true` on the `@expo-pico/spatial` plugin;
- `SpatialBuild.isSpatialPlatform()` returns `true` at runtime.

`getLayoutBridgeStatus()` returns `{ sdkLinked, spatialPlatform, reason, lastError }` so an app can show why the bridge is off. The `*RuntimePresent` flags also require `spatialPlatform`. Linking the SDK puts `AttachmentPanelComponent` on the classpath of a PICO OS 5 build, and class presence alone reported OS 6 there.

Subwindow, Augment, Toolbar and SpatialPopup are `@Composable`-only in the SDK and stay unbound when `nativeLayoutBridgeBound` is `true`. Stage is unbound too.

Keeping the two questions apart stops "SDK class exists" from being read as "feature works".

## Shared layout roles

The contract mirrors the portable Viro workspace:

| Role      | PICO target                |
| --------- | -------------------------- |
| master    | start/end Subwindow        |
| content   | planar WindowContainer     |
| inspector | start/end Subwindow        |
| accessory | Toolbar                    |
| popup     | SpatialPopup               |
| volume    | volumetric WindowContainer |
| immersive | Stage                      |

`Augment` and `AttachmentPanelComponent` are adapter-level alternatives for surfaces that need more flexible placement or React Native Android View hosting.

## What is bound

- The SDK is linked when the `@expo-pico/spatial` plugin has `enableSpatialSdk: true`. It adds `com.pico.spatial.core:core:6.3.4` and `com.pico.spatial.tracking:tracking:6.3.4`.
- `openWindowContainer`, `closeWindowContainer`, `getWindowContainerConstraints` and `setWindowContainerProperties`.
- `requestFullSpace` and `exitFullSpace`.

## What is not bound

1. Subwindow, Augment, Toolbar and SpatialPopup presentation.
2. A Fabric/Android View host through AttachmentPanelComponent.
3. Stage lifecycle mapped to the existing Viro/OpenXR launcher.
4. A device or emulator run of the bound calls above.

The existing PICO OS 5 OpenXR path must remain available for PICO 4-class headsets.
