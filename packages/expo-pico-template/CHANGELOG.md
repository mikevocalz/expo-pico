# @expo-pico/template

## 0.3.0

### Minor Changes

- 616b8e5: Build against `react-native-nitro-modules@1.0.0-nightly.145.g8bde43445887`. The Nitro peer floor moves to that release, so apps on an older Nitro nightly must upgrade `react-native-nitro-modules` and `nitro-core` together. The generated bindings are unchanged from nightly.141.

### Patch Changes

- ceb526b: `@expo-pico/app-kit` now declares `@expo/config-plugins`, which its `plugins/withPicoCompat` and `plugins/withPicoPostpatch` entry points require. Under an isolated install (pnpm) the plugins could fail to load without it.

  `@expo-pico/template` no longer depends on `expo-status-bar` or `expo-modules-core`. The template imports `StatusBar` from `react-native` and never imported either package; `expo` supplies `expo-modules-core` itself.

- c302b8a: Move to the current Expo SDK 59 patch set: `expo` 59.0.7, `expo-modules-core` 59.0.6 and `@expo/config-plugins` 59.0.4. The config plugins now depend on `@expo/config-plugins@~59.0.4`. The template pins `expo@~59.0.7`.
- Updated dependencies [627ce68]
- Updated dependencies [9127dce]
- Updated dependencies [f87a072]
- Updated dependencies [c302b8a]
- Updated dependencies [d955bea]
- Updated dependencies [a9efd0e]
- Updated dependencies [616b8e5]
- Updated dependencies [4ad12b3]
- Updated dependencies [ee548bc]
- Updated dependencies [3e3fc5c]
  - @expo-pico/core@3.0.0

## 0.2.0

### Minor Changes

- b30f82c: Update the PICO packages and template for Expo SDK 59, React Native 0.89.1 and Nitro v1. Use PICO Spatial SDK 6.3.4 and Eskiu 0.17.0. Disable the legacy renderer overlay before upgrading from Viro 3.0.2 on PICO or Quest.

### Patch Changes

- eae9f76: Make installed PICO packages self-contained for normal Android builds: release
  the compiled Eskiu runtime, declare config-plugin runtime dependencies, align
  sibling Core peer ranges with the shipped version, and resolve the doctor's
  Expo configuration loader through the consuming app.

  Preserve starter app commands and development dependencies in release branches.
  Start the renderer-free template as a native panel, with an explicit immersive
  configuration recipe and registered PICO app identity. Verify packed packages
  in fresh npm and isolated pnpm projects, including repeated clean prebuilds and
  a native PICO APK build without a custom compiler or local AAR provisioning.

  Check installed Viro native archives before Gradle starts, including hash
  verification when the renderer release supplies a paired-artifact manifest.
  Report unimplemented XR methods accurately instead of asking for SDK archives
  that cannot enable them.

- Updated dependencies [5965882]
- Updated dependencies [53f12cb]
- Updated dependencies [5cda191]
- Updated dependencies [dbbc8a7]
- Updated dependencies [f3a9511]
- Updated dependencies [53cc87a]
- Updated dependencies [d44e9fb]
- Updated dependencies [f63977a]
- Updated dependencies [c32621e]
- Updated dependencies [5965882]
- Updated dependencies [b1dcf09]
- Updated dependencies [5965882]
- Updated dependencies [9787b69]
- Updated dependencies [e962042]
- Updated dependencies [905365c]
- Updated dependencies [f304f15]
- Updated dependencies [110feca]
- Updated dependencies [38f5356]
- Updated dependencies [16f6c92]
- Updated dependencies [32ed3d5]
- Updated dependencies [0cea78f]
- Updated dependencies [29c4a8a]
- Updated dependencies [6a079be]
- Updated dependencies [a6423a2]
- Updated dependencies [0fad7d5]
- Updated dependencies [eae9f76]
- Updated dependencies [b30f82c]
- Updated dependencies [a12c25c]
  - @expo-pico/core@2.0.0

## 0.1.1

### Patch Changes

- Updated dependencies [f410e49]
  - @expo-pico/core@1.0.0
