# The Android build under Nitro

How each `@expo-pico/*` package's Android module is laid out, linked and built with Nitro Modules V1.

Status as of 2026-12-23: the migration this page first described is finished. All ten packages with an Android module build with `react-native-nitro-modules` and `nitrogen` `1.0.0-nightly.145.g8bde43445887`. CI compiles and links them into the example app for the `mobile`, `quest` and `pico` flavors (`example-android` and `example-android-pico` in `.github/workflows/ci.yml`). Nothing on this page has been run on a PICO headset or the PICO emulator.

## Three fixes the migration needed

**1. Kotlin HybridObjects register through `new X()`.** The first `nitro.json` files declared Kotlin classes under `autolinking.<Name>.all`, which Nitro accepts for C++ only. Under Nitro V1 the `nitro.json` files carry no `autolinking` block. Each spec is a `declare class X extends HybridObject` in `src/*.nitro.ts`, and JS constructs it with `new X()` through `resolveHybridObject()`.

**2. `expo-pico-core` used a reserved namespace.** Its `cxxNamespace` and
`androidNamespace` were `["expopico", "core"]`, and nitrogen rejects
`core`, `nitro` and `NitroModules` as namespace segments. They are now
`["expopico", "picocore"]`, so the generated Kotlin lands in
`com.margelo.nitro.expopico.picocore`.

**3. Four packages had Kotlin but no `android/build.gradle`.** Achievements, leaderboards and social now have one, like the others. The fourth, storage, was removed with `@expo-pico/rtc` in PR #62 (see [Migrating to 3.0](./MIGRATING-TO-3.0.md)).

## What each package's `android/` contains

| File                     | Role                                                                                     |
| ------------------------ | ---------------------------------------------------------------------------------------- |
| `build.gradle`           | AGP library + Kotlin, CMake external build, Nitro autolinking                            |
| `CMakeLists.txt`         | Declares the `SHARED` library, includes the generated `+autolinking.cmake`               |
| `src/main/cpp/<Lib>.cpp` | Anchor TU so CMake can create the target before the generated sources are appended to it |
| `src/nitro/`             | Hand-written Kotlin HybridObject implementations and the package's `ReactPackage`        |

No package applies `expo-module-gradle-plugin`, and the Expo Modules Kotlin that used to sit in `src/main/java/` is gone.

### The source set replaces AGP's default

```gradle
sourceSets {
    main {
        java.srcDirs = ["src/nitro"]
    }
}
```

Assigning with `=` (and not `+=`) drops AGP's default `src/main/java`, so only `src/nitro` and the generated Kotlin compile. Core's set is `["src/nitro", "src/appfunctions"]`.

The nitrogen script applied at the bottom of `build.gradle` appends
`../nitrogen/generated/android/kotlin` to that same source set.

## No cross-package Gradle dependency

Under Nitro each package is a self-contained module with its own uniquely
named JNI library, and nothing references a sibling by Gradle project name.
The PICO Platform Service artifacts a package compiles against are
`compileOnly`; the app module gets the runtime copies from the core config
plugin (see [PPS-ARTIFACTS.md](./PPS-ARTIFACTS.md)).

## Inclusion: React Native autolinking

Every `@expo-pico/*` package with an Android module ships a
`react-native.config.js` and a `ReactPackage`:

- `@expo-pico/core`: `PicoCorePackage`. It loads every installed Nitro
  library and starts the runtime that `BuildConfig.PICO_XR_MODE` names for
  the flavor being built.
- Every other package: `ExpoPico<Name>Package`, whose companion `init` calls
  that package's generated `ExpoPico<Name>OnLoad.initializeNative()`.

React Native autolinking includes each module as `:expo-pico_<name>`, adds
it to the app's dependencies and puts the package in `PackageList`. This
works without the `@expo-pico/core` config plugin, so a mobile or Quest
build with no PICO app ID still links every module.

Autolinking finds the package class with a regex that cannot read a
constructor with a default-value expression. That is why `PicoCorePackage`
takes its no-argument form as a secondary constructor.

Core's `expo-module.config.json` points Expo autolinking at `android-expo`
only, the PICO OS 5 window listener, linked as `:expo-pico-core-window`.
The sibling packages have no `expo-module.config.json`.

Earlier versions included the modules from the config plugin
(`withPicoNitroModules`) and registered `PicoCorePackage` in
`MainApplication`. Both now remove what they used to write: a leftover
`include ':expo-pico-*'` block would compile each module a second time
next to the autolinked `:expo-pico_*` project, and a leftover
`add(PicoCorePackage(...))` would register the package twice.

## Generated output

`nitrogen/generated/` is committed. `yarn nitrogen` in a package regenerates it, and it also runs as the first step of that package's `build` and `prepare` scripts. Each `build.gradle` applies the generated `+autolinking.gradle`, so Gradle stops at configuration if the file is missing. `yarn clean` deletes `nitrogen/generated`; run `yarn build` again before a Gradle sync.

`nitrogen/generated` is listed in each package's `files` array, so the
release branches carry the bindings and consumers never run nitrogen.

## Per-package identifiers

| Package       | `androidCxxLibName`     | Generated Kotlin package  | HybridObjects                                                                 |
| ------------- | ----------------------- | ------------------------- | ----------------------------------------------------------------------------- |
| core          | `ExpoPicoCore`          | `…expopico.picocore`      | `PicoCore`, `PicoRuntime`, `PicoWindows`, `PicoPanelHost`, `PicoAppFunctions` |
| account       | `ExpoPicoAccount`       | `…expopico.account`       | `PicoAccount`                                                                 |
| achievements  | `ExpoPicoAchievements`  | `…expopico.achievements`  | `PicoAchievements`                                                            |
| iap           | `ExpoPicoIap`           | `…expopico.iap`           | `PicoIap`                                                                     |
| leaderboards  | `ExpoPicoLeaderboards`  | `…expopico.leaderboards`  | `PicoLeaderboards`                                                            |
| notifications | `ExpoPicoNotifications` | `…expopico.notifications` | `PicoNotifications`                                                           |
| rooms         | `ExpoPicoRooms`         | `…expopico.rooms`         | `PicoRooms`                                                                   |
| social        | `ExpoPicoSocial`        | `…expopico.social`        | `PicoSocial`                                                                  |
| spatial       | `ExpoPicoSpatial`       | `…expopico.spatial`       | `PicoSpatial`                                                                 |
| subscription  | `ExpoPicoSubscription`  | `…expopico.subscription`  | `PicoSubscription`                                                            |

Generated Kotlin packages are prefixed `com.margelo.nitro.`. The library
names are distinct, so several `@expo-pico/*` packages in one APK produce
several differently named `.so` files.

Each HybridObject has a hand-written `Hybrid<Name>.kt` extending the generated `Hybrid<Name>Spec`. [PPS-API-SURFACE.md](./PPS-API-SURFACE.md) has the `javap` signatures for the PPS calls they make, and [PPS-WIRING-GAPS.md](./PPS-WIRING-GAPS.md) maps each export to its call.

## How it is verified

- `yarn example:assemble:mobile`, `yarn example:assemble:quest` and `yarn example:assemble:pico` compile the Kotlin under `packages/*/android/src/nitro` and link every module. They are the only compile check for that Kotlin, and CI runs them on every pull request.
- `yarn audit:native-bridge:strict` fails on any native bridge that is not Nitro V1.
- `yarn test:scripts` includes `scripts/nitro-peers.test.mjs`, which checks the Nitro peer ranges.
- `yarn test` runs each package's Jest suites over the config plugin and the TypeScript side.

CI builds the Nitro-enabled example. The [headset playback check](./EXAMPLE-APP.md#headset-test-evidence) did not verify individual Nitro bridge calls or emulator behavior.
