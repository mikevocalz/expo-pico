<picture>

For native Viro rendering on PICO, see the [Viro + Expo-PICO integration guide](docs/VIRO-PICO-INTEGRATION.md), including the PICO flavor and PICO CLI workflows.

For device, build, log, screenshot and APK checks from the command line or CI, see [PICO CLI automation](docs/PICO-CLI-AUTOMATION.md).

Coding agents: [docs/PICO-AGENT-SKILLS.md](docs/PICO-AGENT-SKILLS.md) installs and verifies the official PICO agent skills (`yarn pico:skills:install`, `yarn pico:skills:verify`).

Emulator and App Functions: `yarn pico:emulator`, `yarn pico:app-function`, `yarn pico:acceptance:emulator` and `yarn pico:acceptance:device` are described in [docs/PICO-CLI-AUTOMATION.md](docs/PICO-CLI-AUTOMATION.md).

  <source media="(prefers-color-scheme: dark)" srcset="./docs/assets/pico-wordmark-dark.svg">
  <img src="./docs/assets/pico-wordmark-light.svg" alt="PICO" height="34">
</picture>

# expo-pico

**Ship an Expo app to a PICO headset without ejecting to the bare workflow.**

[![Expo SDK 59](https://img.shields.io/badge/Expo_SDK-59-0B0B0C?style=flat-square&logo=expo&logoColor=white)](https://docs.expo.dev/)
[![Nitro Modules](https://img.shields.io/badge/Nitro_Modules-V1-0B0B0C?style=flat-square)](https://nitro.margelo.com)
[![New Architecture](https://img.shields.io/badge/React_Native-New_Architecture-0B0B0C?style=flat-square&logo=react&logoColor=61DAFB)](https://reactnative.dev/architecture/landing-page)
[![Android](https://img.shields.io/badge/platform-Android-3DDC84?style=flat-square&logo=android&logoColor=white)](./docs/FAQ.md#2-why-is-this-android-only)
[![MIT](https://img.shields.io/badge/license-MIT-6B7280?style=flat-square)](./LICENSE)

Expo-native package family for PICO 4 / 4 Ultra (PICO OS 5) and Project Swan (PICO OS 6) XR devices.

Config plugins and Nitro Modules (V1) that teach an Expo Android project how to build, install, and enumerate on PICO 4, 4 Ultra, 4 Ultra Enterprise and Space Pro / Swan headsets without ejecting to the bare workflow. The plugin is renderer-agnostic. It works with `@reactvision/react-viro` (the example app's renderer), Unity-as-a-Library, and any renderer that uses the system OpenXR loader.

> OS note. PICO 4 and PICO 4 Ultra ship on PICO OS 5 (the legacy PVR / current XR runtime), so set `xrMode: 'pico-os5'`. The next-gen Project Swan hardware ships on PICO OS 6, so set `xrMode: 'pico-swan'`.

New here? [docs/QUICKSTART.md](./docs/QUICKSTART.md) walks you from a fresh project to a running PICO app. Common questions live in [docs/FAQ.md](./docs/FAQ.md).

## Packages

| Package                                                         | Status  | PPS 1.x backing                                                                                                                                                                                                                                                                               |
| --------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [`expo-pico-core`](./packages/expo-pico-core)                   | stable  | Build config, flavors, launcher contract, `expo-pico-doctor` CLI. XR runtime: passthrough, hand tracking on/off, foveation and haptics through the Viro renderer, see below                                                                                                                   |
| [`expo-pico-account`](./packages/expo-pico-account)             | live    | `PicoSignInClient.getSignInClient` → `signIn / signOut / getUserInfo / getAccessToken / getIDTokenInfo / isAdult / requestAuthScopes`                                                                                                                                                         |
| [`expo-pico-iap`](./packages/expo-pico-iap)                     | live    | `PicoIapClient.getIapClient` → `getProductList / purchaseProduct / consumeProduct / getPurchasedProductList / queryProductPurchaseStatus`, every page of both lists                                                                                                                           |
| [`expo-pico-subscription`](./packages/expo-pico-subscription)   | live    | `IapClient` (PPS has no separate subscription client): `getProductList / purchaseProduct / queryProductSubscriptionStatus`. Cancelling happens in the PICO Store; open it with `launchStore()` from `expo-pico-social`                                                                        |
| [`expo-pico-achievements`](./packages/expo-pico-achievements)   | live    | `AchievementClient.getArchievementClient` (PICO typo intentional): `unlock / addCount / addFields / getAllDefinitions / getAllProgress / getProgressByName`. The unlocked listener covers unlocks made through this bridge                                                                    |
| [`expo-pico-leaderboards`](./packages/expo-pico-leaderboards)   | live    | `LeaderboardClient.getLeaderboardClient`: `getLeaderboardArray / getEntries / getEntriesByIds / getEntriesAfterRank / writeEntry`                                                                                                                                                             |
| [`expo-pico-social`](./packages/expo-pico-social)               | live    | `PicoFriendClient.getFriendClient` (`getFriends / getNextFriendList / launchFriendRequestFlow / loadAccountInfo`) plus `PicoSocialClient.getSocialClient` (presence, invites, destinations, launch and share calls). Accepting, declining, removing and blocking happen in the PICO system UI |
| [`expo-pico-notifications`](./packages/expo-pico-notifications) | live    | `PPSPushClient.getClientImpl` → `register(appId, IRegisterPPSPushCallback)` with the `pvr.app.id` manifest value. Token delivery is not verified on a headset                                                                                                                                 |
| [`expo-pico-spatial`](./packages/expo-pico-spatial)             | partial | PICO Spatial SDK 6.3.4: WindowContainer open/close, Full Space request/exit with live space state, window resize/minimize/restore, eye gaze and body tracking. No anchor, scene mesh or face API. Not yet run on a headset.                                                                   |
| [`expo-pico-rooms`](./packages/expo-pico-rooms)                 | live    | `PicoFriendClient.getFriendClient`: `getFriendsAndRooms / getNextFriendsAndRooms`. Read-only. PICO publishes no client for creating or joining rooms or for matchmaking, so run those on your own server                                                                                      |
| [`expo-pico-app-kit`](./packages/expo-pico-app-kit)             | n/a     | Orchestration over the siblings: boot probe, capability cache, no-op-safe wrappers. Also the supported path for voice (Fishjam) and device-local storage (MMKV), which PICO publishes no service for                                                                                          |
| [`expo-pico-template`](./packages/expo-pico-template)           | n/a     | Starter app preconfigured for PICO OS 6 / Swan. `npx create-expo-app --template expo-pico-template`                                                                                                                                                                                           |

Every package README carries the same chip, so status travels with the package.

| Chip                                                                              | Meaning                                                                                    |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| ![live](https://img.shields.io/badge/PPS_1.x-live-1F6F3F?style=flat-square)       | The bridge calls the real PPS 1.x SDK and returns real data.                               |
| ![partial](https://img.shields.io/badge/PPS_1.x-partial-946200?style=flat-square) | Some methods wired; the rest reject with a typed error that names what is missing.         |
| ![n/a](https://img.shields.io/badge/PPS_1.x-n%2Fa-0B0B0C?style=flat-square)       | Calls no PPS service directly, so the axis does not apply.                                 |
| ![seam](https://img.shields.io/badge/PPS_1.x-seam-6B7280?style=flat-square)       | The TypeScript and Kotlin surface exists and is typed, but nothing is wired behind it yet. |

> ### What the XR runtime does
>
> `expo-pico-core` exports only XR calls that perform a real operation. They
> call the Viro renderer's OpenXR view inside the immersive scene: passthrough
> and hand tracking on/off with the `@reactvision/react-viro` 3.6.0 renderer and
> the `mikevocalz/virocore` fork, controller haptics and foveation with the fork
> only. Published react-viro 3.6.0 has no haptics or foveation method. None of
> it has been run on a headset yet.
>
> The eye, face, body, motion-tracker, controller-list, refresh-rate, boundary,
> scene and spatial-audio calls were removed: no renderer build has a method
> for them. Hand joints come from react-viro's `onHandUpdate`. The
> [core README](packages/expo-pico-core/README.md#removed-in-30) lists each
> removed export. `expo-pico-spatial` is separate: its calls go to PICO Spatial
> SDK 6.
>
> What does work today is everything PPS-backed (account, IAP, subscription,
> achievements, leaderboards, social, notifications, rooms discovery), plus
> build configuration, the launcher contract, flavors, capability declaration
> and `getPicoRuntimeInfo()` / `getPicoDiagnostics()`, which read `BuildConfig`
> and `PackageManager` rather than the XR SDK.

PICO publishes no service for RTC, player cloud storage, room mutations or
matchmaking, so no package here exposes them. Voice and device-local storage
live in [`expo-pico-app-kit`](./packages/expo-pico-app-kit) on Fishjam and MMKV.

### Activating the platform-service bridges

PICO ships PPS 1.x on the public Volcengine maven (`https://artifact.bytedance.com/repository/Volcengine/`). `expo-pico-core`'s Gradle plugin adds the repo and the 11 `com.pico.pps:platform-service-{auth,iap,achievement,...}` coords automatically, each at its newest stable release (1.1.2 or 1.1.3; 1.0.0 for compliance, entitlement and speech, which have nothing newer). No AAR drop-in, no developer-console login required. Install `@expo-pico/core`, prebuild, and the bridges are live on first launch.

The legacy AAR-drop-in path is still supported for projects on PVR 2.x; see [vendor/pico-sdk/README.md](./vendor/pico-sdk/README.md). (`docs/PLATFORM-SDK.md`, linked here previously, never existed.)

## Quick start

### Option 1: scaffold from the template

Ships with `expo-pico-core` already wired, a runtime diagnostics HUD, and a pre-flight doctor script.

```bash
npx create-expo-app@latest my-pico-app --template https://github.com/mikevocalz/expo-pico/tree/release%2Ftemplate
cd my-pico-app
npm run doctor
npm run pico
```

The starter opens a native React Native panel on PICO 4 / 4 Ultra. Add a
renderer and select `appType: 'vr'` or `'mr'` when you need an immersive scene.
`expo run:android` generates the Android project automatically on first run.
After changing native configuration, `npx expo prebuild --clean --platform android`
recreates it from the plugins.

### Native dependency delivery

Released packages include their compiled Eskiu runtime, config-plugin runtime
dependencies and generated Nitro bindings. Apps use the standard Android
toolchain; no separate Eskiu compiler installation or manual PICO AAR copying
is part of normal setup. PPS libraries are pinned and resolved automatically
from Maven. A new machine may download dependencies; later builds reuse them.

The release check installs the packed packages into an app outside this
monorepo, runs two clean prebuilds, and builds the PICO APK with isolated pnpm
dependencies. See [the installation contract](docs/INSTALL-FROM-GITHUB.md#native-code)
for the distinction between consuming a package and developing its native code.

### Option 2: add to an existing Expo app

The packages install from GitHub release branches, not npm. [docs/INSTALL-FROM-GITHUB.md](./docs/INSTALL-FROM-GITHUB.md) lists the branch for every package, the peers each one needs, and how to pin a commit.

```bash
yarn add "github:mikevocalz/expo-pico#release/core" react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887
# (add siblings as needed, each from its own release/<name> branch)
```

```ts
// app.config.ts
export default {
  expo: {
    name: 'my-pico-app',
    newArchEnabled: true,
    // 'default' — a locked orientation overrides the panel dimensions
    // the plugin writes via defaultWidth/defaultHeight.
    orientation: 'default',
    plugins: [
      [
        '@expo-pico/core',
        {
          // PICO 4 / 4 Ultra (PICO OS 5) → 'pico-os5'
          // PICO Swan      (PICO OS 6) → 'pico-swan'
          xrMode: 'pico-os5',
          appType: 'vr',
          buildVariant: 'pico',
          // Optional for the build: the pico flavor exists without it. PICO OS 5
          // will not launch an immersive app whose ID is not registered for the
          // package (docs/PICO-ENTITLEMENT-BLOCKS-LAUNCH.md), and PPS calls need it.
          picoAppId: process.env.PICO_APP_ID,
          platformService: {
            picoAppId: process.env.PICO_PLATFORM_APP_ID,
            picoAppKey: process.env.PICO_PLATFORM_APP_KEY,
          },
          handTracking: true,
          passthrough: true,
          refreshRates: [72, 90, 120],
        },
      ],
    ],
  },
};
```

```bash
npx expo prebuild --clean
npx expo run:android --variant picoDebug
```

## Supported devices

<table>
<tr>
<td width="200" valign="top">
<img src="./docs/assets/pico-4-ultra.jpg" alt="PICO 4 Ultra headset with two controllers" width="180">
</td>
<td valign="top">

### PICO 4 / PICO 4 Ultra

Ships on **PICO OS 5**, the legacy PVR / current XR runtime.

```ts
xrMode: 'pico-os5';
```

The 16KB-alignment overlay matters most here — PICO OS 5 on Android 14+ refuses
a 4KB-aligned `libopenxr_loader.so`, which is why `expo-pico-core` ships its
own. Verify a build with `./scripts/verify-16kb-alignment.py path/to/app.apk`.

</td>
</tr>
<tr>
<td width="200" valign="top">
<img src="./docs/assets/pico-space-pro-concept.jpg" alt="Concept render of a PICO Space Pro style headset" width="180">
</td>
<td valign="top">

### PICO Space Pro / Project Swan

Ships on **PICO OS 6**, the next-gen runtime.

```ts
xrMode: 'pico-swan';
```

Opt into the Swan runtime subproject with `picoSwan.swanRuntimeProject`, or the
Swan Maven dependency with `picoSwan.swanSdkArtifact`. `isSwanRuntime()` reports
which runtime initialised at runtime.

> The image above is a **concept render, not the shipping device** — it is an
> AI-generated illustration from a blog, kept only as a visual placeholder.
> Do not treat it as a reference for industrial design or optics.

</td>
</tr>
<tr>
<td width="200" valign="top">
<img src="./docs/assets/pico-4-ultra-enterprise.jpg" alt="PICO 4 Ultra Enterprise headset with two controllers" width="180">
</td>
<td valign="top">

### PICO 4 Ultra Enterprise

The managed-deployment variant of the 4 Ultra. Same **PICO OS 5** runtime and
the same `xrMode`:

```ts
xrMode: 'pico-os5';
```

Nothing in this family is consumer-only — `platformService` identity, IAP and
entitlement all work the same under enterprise provisioning. Fleet enrolment
and kiosk policy are handled by PICO Business Suite, outside the app.

</td>
</tr>
</table>

Not supported: iOS (there is no iOS PICO runtime), PICO Neo 3, and PICO 4
Enterprise on PVR 2.x without the legacy AAR drop-in — see
[vendor/pico-sdk/README.md](./vendor/pico-sdk/README.md).

## Compatibility

- Expo SDK 59 (current baseline). React Native 0.89.1. React 19.3. Hermes.
- New Architecture only (Fabric + TurboModules).
- Android only.
- Devices: see [Supported devices](#supported-devices).
- 16KB ELF page-alignment (Android 14+). `expo-pico-core` overlays a Khronos `libopenxr_loader.so` 1.1.65 to satisfy the system loader on PICO OS 5.

## Doctor

Lint your project's PICO plugin config before prebuild:

```bash
npx expo-pico-doctor              # pretty output
npx expo-pico-doctor --json       # machine-readable
npx expo-pico-doctor --fail-on-warning  # CI gate
```

Ships with `expo-pico-core`.

## Shipping

- [Handoff](docs/HANDOFF.md) — current state of the PICO release gates, what to pick up first, and how to resume the device session.

- [docs/QUICKSTART.md](./docs/QUICKSTART.md): bootstrap guide.
- [docs/FAQ.md](./docs/FAQ.md): why Expo, why Android-only, which renderer to use, release versioning.
- [docs/MIGRATING-FROM-VIRO.md](./docs/MIGRATING-FROM-VIRO.md): porting a ReactVision/Viro Quest (`OVR_MOBILE`) app to PICO.
- [docs/EAS.md](./docs/EAS.md): EAS Build profiles, secrets, signing, and PICO Store submission. Ships with a concrete `example/eas.json` you can copy.
- [docs/DEPENDENCY-AUDIT.md](./docs/DEPENDENCY-AUDIT.md): what each dependency is pinned to and why, the native build settings, 16 KB alignment status, and the version constraints that cannot be removed yet.
- [docs/VIRO-PICO-RELEASE-EVIDENCE.md](./docs/VIRO-PICO-RELEASE-EVIDENCE.md): release evidence ledger for the ViroCore / Viro / Expo-PICO pull requests. Gate results, artifact hashes, upstream pin drift, and open risks.

## Development

```bash
yarn install
yarn build      # build all packages (core + plugin + CLI)
yarn typecheck  # turbo run typecheck across the workspace
yarn test
yarn lint
```

## Example app

```bash
cd example
npx expo prebuild --clean
npx expo run:android --variant picoDebug
```

The example opens on a designed home surface — an isometric cube mark, live `getPicoRuntimeInfo()` status chips, and an **Enter XR Scene** call to action — which opens a selector with three immersive scenes on a headset (PICO or Meta Horizon) and an interactive cube in a flat preview on a phone. Targets carry a resting outline that brightens on hover or eye gaze, so they read as pressable on devices that send no hover. A live position caption above the cube confirms the drag is real. `DiagnosticsPanel` (build-time and runtime diagnostics plus the SDK probe) and `ValidationHarness` (exercises every sibling module's public API) are reachable from the home screen.

Layout is breakpoint-driven rather than phone-shaped: PICO renders the 2D activity into a WindowContainer panel roughly 1000-1600dp wide, so the home screen goes two-column above 700dp and caps content width so line length stays readable. Every route stays mounted behind `<Freeze>` — unmounting the Viro navigator while its native session is live is the reliable way to crash the app, so inactive routes suspend instead of tearing down.

The scenes are a layout studio, a 360° video and a floating 16:9 screen you can move and resize ([ADR 0002](docs/adr/0002-scene-selector-and-three-scenes.md)). The two video scenes play from Mux. Set public playback IDs before you build; they ship inside the app, so never use signed ones:

```sh
EXPO_PUBLIC_MUX_360_PLAYBACK_ID=yourPlaybackId
EXPO_PUBLIC_MUX_PLAYLIST="First film=playbackId1;Second film=playbackId2"
```

Viro's OpenXR binding composes with `expo-pico-core`'s launcher contract and the `libopenxr_loader.so` `<uses-native-library>` declaration. On PICO hardware the example runs as an end-to-end immersive XR app; on a non-XR device the same scene renders through the flat navigator.

### Meta Horizon and Meta VR Glasses

The `quest` flavor (`npm run quest` in `example/`) targets Meta Horizon OS: Quest 3, Quest 3S and Meta VR Glasses. Meta VR Glasses run the same OS but ship without controllers and send no hover events; input is look plus pinch.

- `supportedDevices` is `quest3|quest3s|vrglasses`, set twice in `app.config.ts`: on `expo-horizon-core` and as react-viro's `android.questSupportedDevices`. Both plugins write `com.oculus.supportedDevices`, and the manifest merger fails the build when the two values differ. Meta's canonical identifiers are `quest2`, `questpro`, `quest3`, `quest3s` and `vrglasses`.
- The `expo-horizon-core` plugin entry writes `<meta-data android:name="com.meta.store.defaultDeviceTargets" android:value="quest3+"/>` into the quest flavor manifest, which sets the build's initial Device Targeting in the Developer Dashboard. Meta's docs say `quest3+` covers the Quest 3 family, Meta VR Glasses and future devices. The value comes from `storeDeviceTargets` in `app.config.ts`; without it, the oldest family in `supportedDevices` decides: `quest3`, `quest3s` or `vrglasses` alone give `quest3+`, and a list that also names `questpro` or `quest2` gives `questpro+` or `quest2+`. Set `storeDeviceTargets: false` to leave targeting to the Dashboard.
- To override it for one upload, add a suffix to the channel: `ovr-platform-util upload-quest-build ... --channel "alpha:quest3+"`.
- The 2D launcher opens as a 1280x800dp landscape panel (`defaultWidth` / `defaultHeight` in `app.config.ts`). Glasses accept panel widths of 360-1280dp.
- Test on a Quest 3 or 3S with the Glasses field of view simulated and the controllers switched off, so nothing depends on a controller or on hover:

  ```bash
  metavr device fov-sim enable
  ```

At runtime the `quest` flavor reports `xrMode: 'quest'` and `isPicoBuild: false` from `getPicoRuntimeInfo()`, and `enterImmersiveScene()` starts the same VRActivity it uses on PICO.

#### Spatial layout: rail, main panel, detail panel

Every headset build uses one layout ([ADR 0001](docs/adr/0001-spatial-shell-rail-main-detail.md)). The rail holds the destinations a phone shows in its bottom tab bar, in a narrow panel flush against the main panel's left edge. The main panel shows the current destination. A detail panel opens beside the main panel only for detail content, with its title and a Close button; closing it leaves rail and main.

`createSpatialShell` in `@expo-pico/spatial` turns design tokens into that geometry for both headsets. On Meta Horizon OS the rail is the app's one [Meta VR Layout SDK](https://developers.meta.com/horizon/documentation/android-apps/meta-vr-layout-sdk) window, anchored `{ parent: 'left', child: 'right' }` with no offset, and it renders from the app root so presses inside it complete (`example/src/layout/SpatialWindowHost.tsx`). On PICO OS 5, which cannot attach one window to another, the rail draws in a transparent strip of the main window. The detail panel is a second activity on the same React Native runtime on both: set `detailPanel: { defaultWidth, defaultHeight }` on the `expo-horizon-core` entry for quest; the pico flavor declares it by default (`windows.panelActivity`). Open it with `new PicoWindows().createPanelHost()` (`example/src/layout/DetailPanelHost.tsx`).

Setup is `metaLayoutSdk: true` on the `expo-horizon-core` plugin entry plus `@metavr/layout-compat` and `@metavr/layout-window-compat` as direct app dependencies. The plugin writes the MetaVRX BOM and both artifacts as `questImplementation`, which survives `expo prebuild --clean`. Each npm package autolinks a library project that declares its AAR as `api`, and the window AAR adds `horizonos.permission.MANAGE_APP_VOLUMETRIC_WINDOWS`. To keep both out of `pico` and `mobile`, the plugin excludes `com.meta.metavrx.layout` from every non-quest classpath and gives those flavors empty stand-ins for the two `ReactPackage` classes the generated `PackageList` creates. The library projects declare minSdk 29, so the plugin also lists them in the main manifest's `tools:overrideLibrary`; off quest they hold only codegen specs that nothing calls, which keeps the phone flavor at its own minSdk. The library projects stay linked in every flavor because the AAR classes extend their codegen output, so JS must only render Meta's components on Horizon builds. `example/src/layout/metaWindows.ts` checks `isHorizonBuild` and otherwise renders each window's children in place.

### Store submission: review-required permissions

Meta asks submitters to explain each permission on its [review-required list](https://developers.meta.com/horizon/resources/permissions-review-required/). The `quest` flavor of the example keeps six of them. Each is listed below with the package that declares it and its use case:

| Permission               | Declared by                                                                       | Use case                                                                                                                                      |
| ------------------------ | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `RECORD_AUDIO`           | The Viro AARs                                                                     | Microphone for voice channels (`@expo-pico/app-kit` on Fishjam), which Meta lists as a permitted use (VOIP).                                  |
| `BLUETOOTH_CONNECT`      | `androidx.core:core-telecom` via `@fishjam-cloud/react-native-webrtc`             | Routes voice-channel audio to a connected Bluetooth headset.                                                                                  |
| `MODIFY_AUDIO_SETTINGS`  | `androidx.core:core-telecom` via `@fishjam-cloud/react-native-webrtc`             | Call audio routing for voice channels (speaker or Bluetooth headset), managed by `core-telecom`.                                              |
| `POST_NOTIFICATIONS`     | `@expo-pico/notifications` (plus `firebase-messaging`)                            | Shows push notifications after the user grants the Android 13 runtime prompt.                                                                 |
| `RECEIVE_BOOT_COMPLETED` | `@expo-pico/notifications`                                                        | Declared for PICO push. The package ships no boot receiver, so nothing in the app acts on the broadcast; it is the first candidate to strike. |
| `WAKE_LOCK`              | `com.google.firebase:firebase-messaging` via `@fishjam-cloud/react-native-webrtc` | Keeps the CPU awake long enough to deliver an incoming push message.                                                                          |

`@expo-pico/notifications` wraps a PICO Platform Service, which Horizon OS does not provide. On a Meta build its calls return no data, so if your app ships on Meta without another voice or push backend, strike these too.

The `quest` flavor removes these, which other packages add to every flavor (`questRemovePermissions`, `questRemoveFeatures` and `questExcludeDependencies` on the `expo-horizon-core` plugin entry):

- `CAMERA`, the `android.hardware.camera` feature and `horizonos.permission.HEADSET_CAMERA`, from `@reactvision/react-viro`'s plugin. They serve AR, `ViroObjectDetector` and the Passthrough Camera API, none of which the example renders.
- `READ_EXTERNAL_STORAGE` and `WRITE_EXTERNAL_STORAGE`, from the Expo template, `expo-file-system` and the Viro AARs. Nothing reads or writes shared storage.
- `com.google.android.gms:play-services-location`, which Viro adds for ARCore Geospatial. Quest has no ARCore and no Viro class references it.

`pico` and `mobile` keep all of them. `horizonos.permission.MANAGE_APP_VOLUMETRIC_WINDOWS` comes from the Meta VR Layout SDK and is not on Meta's review-required list.

## License

MIT
