# PICO OS terminates the app at launch without a registered app id

On a PICO 4 Ultra, an immersive PICO OS 5 build with no `picoAppId` registered for its package was closed by the headset's entitlement service before any app code ran.

This is a dated hardware observation of one build. That build was made from this repository in September 2026 (Expo 57, React Native 0.86, the paired Viro fork). The current Expo 59 example has [limited headset playback evidence](./EXAMPLE-APP.md#headset-test-evidence), but that test did not recheck launch with an unregistered ID.

Observed on hardware 2026-09-18: PICO 4 Ultra (model A9210), Android 14,
SDK 34. The build under test was the paired fork APK, sha256
`0dd44afdbc3906c0a54092a5d0d19d921f4ed2ec91c40968ba63504e8552b9f8`, installed
after uninstalling the previous copy.

## What happens

`am start -n com.example.expopico/.MainActivity` brings up the activity, then
PICO's entitlement service puts a system dialog over it:

```
com.bytedance.pico.matrix.entitlement.ui.EntitlementDialogWithConfirmBtn
  "expo-pico-example"
  "No entitlement info in the local cache, make sure you are connected to the Internet"
  [ Confirm ]
```

The app is then removed. From one `dispatchRunningAppState` to the next, about
40 ms apart, `com.example.expopico` disappears from the running list while the
dialog stays:

```
... {"clientId":113, ... "cmp":"...EntitlementDialogWithConfirmBtn"},
    {"clientId":112, ... "pkg":"com.example.expopico","cmp":"...MainActivity"}]

... {"clientId":113, ... "cmp":"...EntitlementDialogWithConfirmBtn"}]
```

Afterwards `pidof com.example.expopico` returns nothing and the foreground is
`com.pvr.vrshell`. There is no `FATAL EXCEPTION` and no `AndroidRuntime` entry,
so the OS took the process down and the app did not crash.

Reproduced twice, including once where the dialog was dismissed with the
controller: Confirm closes the dialog and the app does not come back.

## Why the dialog cannot be dismissed over adb

It is an XRShell system panel on its own display, not part of the app's window.
`dumpsys window` reports `mCurrentFocus=null`, so `input tap` and
`input keyevent` do not reach it. A tap sent at the button's coordinates lands
on the app surface underneath. Only the headset controller can press it, and
pressing it does not let the app run.

## What `entitlementCheck: false` does

It does not affect this check. The plugin writes the
`pvr.app.entitlement.check` meta-data only when the option is true (the
`options.entitlementCheck` branch in `withPicoAndroidManifest.ts`). With it
false the key is absent, and it was absent from the built manifest. The option
only controls whether the app declares a check. PICO OS runs its own either way.

## What unblocks it

A `picoAppId` registered in the PICO Developer Console, supplied at build time.
At the time, the plugin warned about this during prebuild:

> xrMode 'pico-os5' is an immersive build but picoAppId is empty. Every PPS call
> will fail at runtime with PICO error 100008 "appkey is empty".

That warning understated it. PPS calls fail, and the OS also ends the process
before any app code runs, so nothing could be tested on the headset. The plugin
now reports this as the `identity.missing` finding (severity `info`), whose text
says that PICO OS 5 entitlement can block an immersive launch without an app ID
registered for the Android package. Set `PICO_APP_ID` in the environment before
prebuild, then rebuild.

## Effect on the device runbook

Every case in `docs/pico/g5-runbook.md` (a file in the Viro fork repository)
is blocked behind this. None of them can start, including the ones that have nothing to do with platform services: the
interaction profile read, the plane-detection capability transitions, scene
push and pop, `onExitViro`, suspend and resume, recentre, and passthrough.

## The app id is bound to the package

Tested by taking a working app id from another app installed on the same
headset and building the example with it. The behaviour changed measurably but
the app still did not run:

| Build                            | Entitlement dialogs | Process                         |
| -------------------------------- | ------------------- | ------------------------------- |
| No `picoAppId`                   | 37                  | killed immediately              |
| Borrowed id from another package | 4                   | survived about 8 s, then killed |

Logcat shows the kill (`hide app panel before kill app process
AppRecord ... pkg:com.example.expopico`), and PICO's service logs no reason for
it either way. The id was issued for `com.dvntproject2.decax9` and was applied
to `com.example.expopico`.

Dropping from 37 dialogs to 4 shows the id is read rather than ignored, and the
package names differing is the most consistent explanation for it still being
rejected. That is an inference. No rejection reason appears in any log.

Either way, an id has to be issued for the
package being built, so a `picoAppId` cannot be borrowed from another app to get
a test build running. Register `com.example.expopico` in the PICO Developer
Console, or build the example under an applicationId that is already registered.

Another app on this headset launches with the literal placeholder
`REPLACE_WITH_PICO_APP_ID` in its manifest and shows no entitlement dialog. Its
manifest declares none of the PICO OS 5 metadata this plugin emits:
`com.pico.xrMode`, `com.pico.spatial.mode`, `com.pico.targetProfile` and
`com.pico.supportedDevices` are all absent. That points to what a PICO OS 5
build declares, and away from sideloading, as the trigger for the entitlement
path. A plain VR build avoids it and gives up the PICO OS 5 capabilities.

A `targetProfile` mismatch was tested and ruled out: pinning it from `auto`
(which resolved to `swan`) to `pico4ultra`, matching the actual device, made no
difference: 37 dialogs and the same kill.
