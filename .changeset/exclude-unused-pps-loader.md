---
'@expo-pico/core': patch
---

The pico and dual variants no longer package `libpxrplatformloader.so`. It comes from `com.pico.pps:pps_platform_java_base` with 4 KB `PT_LOAD` alignment and nothing loads it: the artifact's only `System.loadLibrary` call is for `pxrplatformloader4j`, and that library does not depend on this one. `libpxrplatformloader4j.so` is still packaged and still 4 KB aligned; see `docs/PPS-16KB-BLOCKER.md`. Run `npx expo prebuild` to pick up the Gradle rule.
