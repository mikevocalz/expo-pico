# Native SDK dependencies

**Normal app builds do not require placing AAR files in this directory.**
Install the [GitHub release packages](../../docs/INSTALL-FROM-GITHUB.md), keep
your lockfile, and use Expo prebuild followed by the Android Gradle build.

## Dependencies resolved automatically

| Dependency | How it reaches the app |
| --- | --- |
| Core Nitro bindings and Eskiu runtime | Included in the `@expo-pico/core` release package. The release producer builds the runtime; consuming apps do not need the Eskiu compiler. |
| PICO Platform Services (PPS) | The core plugin selects Maven dependencies for installed service packages and registers PICO's public repository. Gradle resolves them during the Android build. |
| PICO Spatial SDK 6 WindowContainer support | Opt in with `enableSpatialSdk: true` on the `@expo-pico/spatial` plugin. The plugin adds the public Maven SDK dependencies for PICO builds. A compatible OS 6 device is also required. |
| An immersive renderer, such as Viro | Install a renderer release containing its matching native artifacts. Those libraries are separate from the Platform Services SDK. |

PICO's Maven repository is
[https://artifact.bytedance.com/repository/Volcengine/](https://artifact.bytedance.com/repository/Volcengine/).
Prebuild generates the Gradle configuration. The Android build resolves the
libraries and reuses the Gradle cache on later builds. A clean prebuild does
not require downloading or rebuilding AARs manually.

## Missing implementation is different from a missing dependency

An API this project does not have stays absent when you add an SDK archive.
Spatial anchors, scene mesh retrieval and face tracking have no export in
`@expo-pico/spatial`, and `@expo-pico/core` has no eye, face or body tracking
calls. Capability declarations in `app.config.ts` write manifest entries; they
do not add an implementation either.

What is implemented: passthrough, hand tracking, foveation and controller
haptics in `@expo-pico/core` call the Viro renderer's OpenXR view, and each
needs a renderer build that has the call. `@expo-pico/spatial` bridges Spatial
SDK 6 window, Full Space, eye gaze and body tracking calls. Use
`getLayoutBridgeStatus()` to distinguish an unlinked SDK from an unsupported
device. `getSpatialSdkProbe()` only reports class presence; it is not proof
that every API is implemented.

Any legacy local AAR lookup retained in development Gradle files is an
extension point for custom native integrations, not a required install step.
A custom integration needs its own native implementation and dependency
configuration. This project does not provide an automatic download or
redistribution path for arbitrary vendor SDKs.
