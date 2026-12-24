---
'@expo-pico/core': patch
---

The PICO flavor manifest now carries the `<application>` meta-data PICO's own SDKs write next to each capability, all with the value `1`: `handtracking` and `controller` for `handTracking`, `picovr.software.eye_tracking` for `eyeTracking`, `PICO.swift.feature` for `bodyTracking`, `enable_spatial_anchor` for `spatialData`, `enable_scene_anchor` for `sceneUnderstanding` and `enable_mesh_anchor` for `sceneMesh`. Before this the plugin wrote the permissions without them. `withPicoOpenXrLoader` also adds the two `<queries>` intents from the Khronos loader manifest, `org.khronos.openxr.OpenXRRuntimeService` and `org.khronos.openxr.OpenXRApiLayerService`. Not yet run on a headset.
