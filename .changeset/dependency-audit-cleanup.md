---
'@expo-pico/app-kit': patch
'@expo-pico/template': patch
---

`@expo-pico/app-kit` now declares `@expo/config-plugins`, which its `plugins/withPicoCompat` and `plugins/withPicoPostpatch` entry points require. Under an isolated install (pnpm) the plugins could fail to load without it.

`@expo-pico/template` no longer depends on `expo-status-bar` or `expo-modules-core`. The template imports `StatusBar` from `react-native` and never imported either package; `expo` supplies `expo-modules-core` itself.
