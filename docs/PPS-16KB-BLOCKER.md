# PPS ships a 4KB-aligned loader, and PICO needs 16KB

PICO requires 16KB ELF page alignment. One library in a PICO build does not have
it: `libpxrplatformloader4j.so`, from PICO's own Platform Service SDK. It cannot
be fixed here. A second 4KB library from the same artifact,
`libpxrplatformloader.so`, is no longer packaged.

Last checked 2026-12-23 against `https://artifact.bytedance.com/repository/Volcengine/`.

## What ships with 4KB alignment

`com.pico.pps:pps_platform_java_base:0.0.1-rc.0` carries two libraries per ABI.
`PT_LOAD` alignment read from the ELF program headers of the published AAR:

| Library (arm64-v8a)         | `PT_LOAD` p_align | `Java_*` exports | In the pico APK                    |
| --------------------------- | ----------------- | ---------------- | ---------------------------------- |
| `libpxrplatformloader4j.so` | `0x1000`          | 445              | yes, allowlisted in the 16KB check |
| `libpxrplatformloader.so`   | `0x1000`          | 0                | no, excluded by the config plugin  |

The `armeabi-v7a` copies are `0x1000` too. No other AAR in the PPS set
(`pps_sdk_base`, `matrix_psf_api`, `coreservice.library` and the eleven
services) ships a `.so`. Every other library in the APK passes at `0x4000`.

A `PT_LOAD` segment aligned below the device page size fails at `dlopen`, so on
a 16KB-page device the first achievements or leaderboards call would throw
`UnsatisfiedLinkError`. That has not been observed on a device from this
repository.

## Who pulls the artifact in

Only two services declare it, each as a direct POM dependency:

```
platform-service-achievement:1.1.2  -> pps_platform_java_base:0.0.1-rc.0
platform-service-leaderboard:1.1.2  -> pps_platform_java_base:0.0.1-rc.0
```

`auth`, `friend`, `iap`, `push` and `social`, the other services this repo's
packages resolve, do not reach it: their POMs name `pps_sdk_base` (and
`matrix_psf_api` for `iap` and `social`), and neither of those depends on it.
The bytecode agrees. A constant-pool search for `com/bytedance/pico/platformsdk`
finds 585 references in the achievement service, 490 in the leaderboard service
and none in `pps_sdk_base`, `matrix_psf_api`, `coreservice.library` or the other
nine services.

An app that installs neither `@expo-pico/achievements` nor
`@expo-pico/leaderboards` never resolves `pps_platform_java_base` and has no
4KB library at all, provided it does not list `achievement` or `leaderboard` in
`platformService.services`. The example installs both.

## Why `libpxrplatformloader4j.so` has to stay

The artifact has one `System.loadLibrary` call and no `System.load` call:

```
com.bytedance.pico.platformsdk.jni.PicoJNI   static {};
  0: ldc           // String pxrplatformloader4j
  2: invokestatic  // Method java/lang/System.loadLibrary:(Ljava/lang/String;)V
```

`PicoJNI` declares 445 native methods, the same count as the library's `Java_*`
exports. Every achievements and leaderboards call ends there:

```
AchievementClient.getArchievementClient(Context)
  -> PlatformCore.initializePlatformAsynchronous -> jni/Pico.ppf_InitializeAndroidAsynchronous
AchievementClientImpl$unlockRx$1.subscribe
  -> PlatformAchievement.unlock -> jni/Pico.ppf_Achievements_Unlock -> PicoJNI (native)
```

`LeaderboardClient` and `PlatformLeaderboard` follow the same path.
`HybridPicoAchievements.kt` and `HybridPicoLeaderboards.kt` call those two
entry points, and twelve Kotlin files under `packages/expo-pico-achievements`
and `packages/expo-pico-leaderboards` import types from the artifact.

## Why `libpxrplatformloader.so` is excluded

Nothing loads it:

- No class in the fifteen PPS artifacts passes the string `pxrplatformloader`
  to `loadLibrary`. The only loader string is `pxrplatformloader4j`.
- It exports 874 `ppf_*` functions and `JNI_OnLoad` but no `Java_*` symbol, so
  it cannot back a Java `native` method. It is the C entry point for native
  engines.
- `libpxrplatformloader4j.so` does not depend on it. Its `DT_NEEDED` entries
  are `liblog`, `libm`, `libdl` and `libc`, it has no undefined `ppf_*` symbol,
  it does not import `dlopen`, and it carries its own copy of the 874 `ppf_*`
  functions.

`PPS_UNUSED_NATIVE_LIBRARIES` in
`packages/expo-pico-core/plugin/src/ppsArtifacts.ts` names the library, and
`updatePpsNativeLibraryExcludes` in `withPicoGradle.ts` writes a
`variant.packaging.jniLibs.excludes` rule for the pico and dual variants.

The PPS artifacts are not the whole APK, so CI checks the rest. In the
`example-android-pico` job, the step "Excluded PPS loader is absent and nothing
in the APK names it" unzips the built APK and fails when the library is
packaged, when `libpxrplatformloader4j.so` is missing, or when any `classes*.dex`
or `lib/arm64-v8a/*.so` contains the string `pxrplatformloader` or
`libpxrplatformloader.so`.

The exclusion has not been run on a headset. If a later PPS release starts
loading the library, that CI step fails on the new string.

## Why a version bump does not fix it

`0.0.1-rc.0` is the only version of `pps_platform_java_base` in its
`maven-metadata.xml`. The rest of the group is at its newest stable release:
services at 1.1.2 or 1.1.3 (1.0.0 for `compliance`, `entitlement`, `speech`),
`pps_sdk_base` and `matrix_psf_api` at 1.1.3. Only pre-releases sit above a pin
(`platform-service-iap:1.1.3-alpha.0`, `1.0.1-alpha.*` for the three 1.0.0
services), and none of them changes which artifact ships the loader.

`developer.pico-interactive.com/maven` no longer serves Maven metadata. It
redirects to the developer site's home page.

## What has to happen

PICO republishes `pps_platform_java_base` built with
`-Wl,-z,max-page-size=16384`. Until then achievements and leaderboards are not
shippable to a 16KB-page PICO device, and no change in this repository alters
that.

Report it against the Platform Service SDK, quoting the library name, the
artifact coordinate and version, and the measured `PT_LOAD` alignment above.

## What CI enforces

`scripts/verify-16kb-alignment.py` runs on every pico and quest APK CI builds:

| Check                                   | Where                                        | Allowlist                   |
| --------------------------------------- | -------------------------------------------- | --------------------------- |
| `yarn verify:apk:quest`                 | `example-android` (`example:assemble:quest`) | none                        |
| `yarn verify:apk:pico`                  | both Android jobs (`example:assemble:pico`)  | `libpxrplatformloader4j.so` |
| `yarn pico:artifact` (`16kb-alignment`) | `example-android-pico`                       | `libpxrplatformloader4j.so` |

The allowance covers one basename. A library this repo builds that regresses
to 4KB still fails. So does `libpxrplatformloader.so` if it is packaged again,
because it is under-aligned and no longer allowed.

The allowance also reports itself when it stops being needed. An `--allow` that
matches no under-aligned library is a failure, so the day PICO republishes
`pps_platform_java_base` with an aligned loader, the next build fails with
`unused --allow` and names the entry to delete.

Do not add to this list casually. One entry with a written reason and an
upstream owner is a deferral; a growing list is how a check stops meaning
anything.
