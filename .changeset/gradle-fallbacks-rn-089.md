---
'@expo-pico/core': patch
'@expo-pico/spatial': patch
'@expo-pico/account': patch
'@expo-pico/iap': patch
'@expo-pico/notifications': patch
'@expo-pico/rooms': patch
'@expo-pico/subscription': patch
'@expo-pico/social': patch
'@expo-pico/achievements': patch
'@expo-pico/leaderboards': patch
---

The Gradle fallbacks in `android/build.gradle` now match React Native 0.89.1's version catalog: AGP 9.2.1, Kotlin 2.3.21, compileSdk 37 and NDK 28.2.13676358 (were 8.9.1, 2.1.20, 36 and 27.1.12297006). An Expo 59 app already overrides all four through `rootProject.ext`, so its build does not change. The fallbacks only apply to a project that sets none of them.
