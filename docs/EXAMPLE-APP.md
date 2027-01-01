# Example app

The app in `example/` exercises every package and builds for three flavors: `pico`, `quest` and `mobile`.

CI builds all three flavors. [Main CI for the merged example](https://github.com/mikevocalz/expo-pico/actions/runs/52472011077) passed all nine jobs. Build success does not establish runtime behavior; see the [headset test evidence](#headset-test-evidence) below.

## Run it

```bash
cd example
npx expo prebuild --clean
npx expo run:android --variant picoDebug
```

The home screen shows an isometric cube mark, live `getPicoRuntimeInfo()` status chips and an **Enter XR Scene** button. The button opens a selector with four immersive scenes in a headset build (PICO or Meta Horizon) and an interactive cube in a flat preview on a phone. Targets carry a resting outline that brightens on hover or eye gaze, so they read as pressable on devices that send no hover. A caption above the cube shows its live position during a drag. `DiagnosticsPanel` (build-time and runtime diagnostics plus the SDK probe) and `ValidationHarness` (exercises every sibling module's public API) are reachable from the home screen.

The scenes are a layout studio, a 360° video, a floating 16:9 screen you can move and resize ([ADR 0002](adr/0002-scene-selector-and-three-scenes.md)) and Spatial Persona Calling — a Vision Pro-style spatial call with a GaussianExpo persona ([ADR 0003](adr/0003-spatial-persona-call.md), [experience doc](EXPERIENCE-04-SPATIAL-PERSONA-CALL.md)). The call needs a session server; `EXPO_PUBLIC_PERSONA_SESSION_URL` points at it, and the experience says so when it is unset. The remote persona's final avatar asset is pending, so until it lands the scene renders an explicit presence anchor, never a substitute character. The two video scenes play from Mux. Set public playback IDs before you build. They ship inside the app, so never use signed ones:

```sh
EXPO_PUBLIC_MUX_360_PLAYBACK_ID=yourPlaybackId
EXPO_PUBLIC_MUX_PLAYLIST="First film=playbackId1;Second film=playbackId2"
```

Put these in an uncommitted `.env.local` under `example/`, or export them in the environment before Expo bundles the app. Use raw alphanumeric playback IDs, not full URLs or signing tokens. The 360° input should be an equirectangular video. The playlist is a semicolon-separated list of `Title=playbackId` pairs; malformed entries are ignored. If a scene is missing its source, it shows the setting to supply.

| Scene          | Controls in the immersive example                                                                                                                                                                                                                      |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Layout studio  | Gallery filters and image lightbox, panel distance and angle, and a draggable, resizable cube. The lightbox has Previous, Next and Close.                                                                                                              |
| 360° video     | Play/pause, seek, skip, volume and Recenter. Hide the controls and look down to bring them back.                                                                                                                                                       |
| Spatial screen | Drag the bar to snap left, center or right. Resize from a corner; the opposite corner stays fixed and the screen stays 16:9. Up Next switches videos in place. View selects City, Dark cinema or My room; My room depends on passthrough availability. |

Use **Scenes** or hardware Back to return to the selector; Back there exits the immersive activity. Gaze focuses a control; pinch, trigger or press activates it. A live Rive loading animation falls back to a GIF when the native surface is unavailable.

### YouTube playlist on the spatial screen

The spatial screen can also play a YouTube playlist through the authorized media gateway in `mikevocalz/mux-react-native-player` (`rust/media-gateway`, branch `feat/gateway-playlists`). The gateway lists only playlists its operator approved, signs a four-hour stream URL per video (`ViroVideo` cannot send an `Authorization` header) and streams progressive MP4 with range forwarding. Approve only playlists whose videos you have the rights to stream this way.

```sh
EXPO_PUBLIC_YOUTUBE_PLAYLIST_ID=PLxxxxxxxxxxxxxxxx   # or a youtube.com link with list=
EXPO_PUBLIC_MEDIA_GATEWAY_URL=http://10.0.2.2:8080   # emulator; a LAN address or HTTPS for a headset
EXPO_PUBLIC_MEDIA_GATEWAY_TOKEN=yourGatewayToken
```

All three are required; keep them in `.env.local`, never in git. The token ships inside the bundle, so use it only against your own development gateway. Plain HTTP is accepted only for `localhost`, `10.0.2.2` and private LAN addresses; anything else needs HTTPS. With the playlist configured the screen opens on it; **Play Mux videos** in the list card switches to the Mux list, and the dock's **Previous** and **Next** step through whichever list is playing.

## Persona call demo

The fourth scene is a demo built on top of expo-pico, not part of the library: a spatial call with GaussianExpo avatars, a voice from Gemini Live or Fishjam, and YouTube on the spatial screen. Its guides stay in the repository:

| Guide                                                                        | What it covers                                                                     |
| ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| [Persona call setup](PERSONA-CALL-SETUP.md)                                  | Settings and the three ways to run a call: AI direct, AI over Fishjam, two people. |
| [Gaussian avatars](GAUSSIAN-AVATARS.md)                                      | Avatar files, how they load and render through Viro, and the splat budget.         |
| [YouTube in the spatial screen](YOUTUBE-IN-THE-SPATIAL-SCREEN.md)            | Playing a YouTube playlist through the Mux media gateway.                          |
| [Experience 04: spatial persona call](EXPERIENCE-04-SPATIAL-PERSONA-CALL.md) | The call's architecture, server contract and motion-packet format.                 |
| [ADR 0003](adr/0003-spatial-persona-call.md)                                 | Why the call is built the way it is.                                               |

Its unit tests run with `cd example && yarn test src/persona-call`. They use fakes and fixtures, and they are the only evidence for the two-person motion channel today (`example/src/persona-call/__tests__/motionCall.test.ts`).

The call's relay is reached over the LAN by IP address, not through `adb reverse` ([Persona call setup](PERSONA-CALL-SETUP.md#you-and-an-ai-avatar-over-fishjam)). The YouTube media gateway needs its own port forward ([YouTube in the spatial screen](YOUTUBE-IN-THE-SPATIAL-SCREEN.md#reach-the-gateway-from-the-device)).

The call prefixes its logcat lines:

| Prefix      | From                                                                                     | Look for                                                                                                                    |
| ----------- | ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `[gemini]`  | `geminiLive.ts`                                                                          | `setupComplete — starting mic`, `mic peak …`, `heard: …`, `said: …`, `join timed out`                                       |
| `[persona]` | `personaCall.store.ts`, `gaussianPersona.ts`, `PersonaCallScene.tsx`, `callTransport.ts` | `own hands: …`, `… is not animated by GaussianExpo: …`, `hands unavailable`, `motion channels unavailable`, `frame skipped` |
| `[deform]`  | `personaCall.store.ts`                                                                   | `pushed=true jaw=… blink=…` once a second while a deform basis is driven                                                    |

The splat pass logs native lines through Viro's logger, tagged `Viro` and prefixed `SplatPass:` (`example/modules/splat-pass/CLAUDE.md`).

## Headset test evidence

The maintainer confirmed that both the 360° video and floating screen played real Mux streams on a headset in [PR #72](https://github.com/mikevocalz/expo-pico/pull/72#device--hardware-evidence). No device model, build identifier or separate results were recorded for seek/resume/advance, the live Rive surface, resize and dragging, recenter, passthrough, vibration, frame rate or eye gaze. This is not a PICO OS 5 or OS 6 acceptance report. See [Emulator and acceptance runs](EMULATOR-AND-ACCEPTANCE.md) to run and record those checks.

## Launcher and routes

Layout follows breakpoints (`example/src/ui/useLayout.ts`). The code expects PICO to render the 2D activity into a WindowContainer panel roughly 1000-1600dp wide, so the 2D screens change layout at 700dp and 1100dp and cap content width to keep lines readable. Routes are an expo-router `Stack` in `example/app/_layout.tsx`.

Viro's OpenXR binding relies on the launcher contract and the `libopenxr_loader.so` `<uses-native-library>` declaration that `@expo-pico/core` writes. A `pico` build enters the immersive scene through that binding. On a phone, the `xr` route renders `XrScreen` as the fallback.

## Meta Horizon and Meta VR Glasses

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

### Spatial layout: rail, main panel, detail panel

Every headset build uses one layout ([ADR 0001](adr/0001-spatial-shell-rail-main-detail.md)). The rail holds the destinations a phone shows in its bottom tab bar, in a narrow panel flush against the main panel's left edge. The main panel shows the current destination. A detail panel opens beside the main panel only for detail content, with its title and a Close button; closing it leaves rail and main.

`createSpatialShell` in `@expo-pico/spatial` turns design tokens into that geometry for both headsets. On Meta Horizon OS the rail is the app's one [Meta VR Layout SDK](https://developers.meta.com/horizon/documentation/android-apps/meta-vr-layout-sdk) window, anchored `{ parent: 'left', child: 'right' }` with no offset, and it renders from the app root so presses inside it complete (`example/src/layout/SpatialWindowHost.tsx`). On PICO OS 5, which cannot attach one window to another, the rail draws in a transparent strip of the main window. The detail panel is a second activity on the same React Native runtime on both: set `detailPanel: { defaultWidth, defaultHeight }` on the `expo-horizon-core` entry for quest; the pico flavor declares it by default (`windows.panelActivity`). Open it with `new PicoWindows().createPanelHost()` (`example/src/layout/DetailPanelHost.tsx`).

Setup is `metaLayoutSdk: true` on the `expo-horizon-core` plugin entry plus `@metavr/layout-compat` and `@metavr/layout-window-compat` as direct app dependencies. The plugin writes the MetaVRX BOM and both artifacts as `questImplementation`, which survives `expo prebuild --clean`. Each npm package autolinks a library project that declares its AAR as `api`, and the window AAR adds `horizonos.permission.MANAGE_APP_VOLUMETRIC_WINDOWS`. To keep both out of `pico` and `mobile`, the plugin excludes `com.meta.metavrx.layout` from every non-quest classpath and gives those flavors empty stand-ins for the two `ReactPackage` classes the generated `PackageList` creates. The library projects declare minSdk 29, so the plugin also lists them in the main manifest's `tools:overrideLibrary`; off quest they hold only codegen specs that nothing calls, which keeps the phone flavor at its own minSdk. The library projects stay linked in every flavor because the AAR classes extend their codegen output, so JS must only render Meta's components on Horizon builds. `example/src/layout/metaWindows.ts` checks `isHorizonBuild` and otherwise renders each window's children in place.

## Store submission: review-required permissions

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
