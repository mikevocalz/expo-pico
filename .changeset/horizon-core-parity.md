---
'@expo-pico/core': minor
---

Capability checks no longer report features that have no native code. `spatialAudio` and `foveatedRendering` came back `fullyAvailable: true` whenever they were declared, although their calls reject with `NOT_IMPLEMENTED`. The snapshot now also asks the device for the feature names the plugin writes (`pico.hardware.handtracking` and so on), with the older `picovr.software.*` names still accepted.

New options that match `expo-horizon-core`: `minWidth`, `minHeight` and `allowBackup`. New `getPicoOsVersion()` and `isPicoOsVersionAtLeast()`. `defaultWidth`, `defaultHeight` and the two minimums must be positive dp strings; prebuild now stops on anything else.
