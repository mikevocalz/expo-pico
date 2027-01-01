# App Functions

Declare Android App Functions in app config, answer them in JavaScript with `@expo-pico/core`, and list, validate and invoke them on a device with `yarn pico:app-function`.

App Functions are an Android 16 platform feature (`android.app.appfunctions`). An app declares an
`AppFunctionService` and a metadata asset, the platform indexes the functions, and a caller with the
right permission runs them. The platform can start the app only to run a function, with no screen on
display. A plain Android app can declare them, so this Expo + Viro/OpenXR app does, with no PICO
Spatial SDK involved.

## What is verified

Nothing on this page has been run on a PICO headset or on the PICO emulator. No App Function has
been registered or invoked on a ROM.

| Part                                             | Evidence                                                                                                                                                           |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Plugin option, manifest entry and metadata asset | unit-tested: `packages/expo-pico-core/__tests__/withPicoAppFunctions.test.ts`                                                                                      |
| JS handlers and failure codes                    | unit-tested: `packages/expo-pico-core/src/__tests__/app-function-handlers.test.ts`                                                                                 |
| `yarn pico:app-function`                         | unit-tested against a mocked device: `scripts/pico/app-function.test.mjs`                                                                                          |
| The CLI subcommands and flags the script passes  | `scripts/pico/contract.test.mjs` runs the real pinned CLI in the `pico-cli-contract` CI job                                                                        |
| Kotlin service and Nitro object                  | CI builds it: the `example-android` and `example-android-pico` jobs compile and link it into the APK                                                               |
| Kotlin call settling and listener queue          | unit-tested on the JVM: `PicoAppFunctionCallTest` and `PicoAppFunctionDispatcherTest` in `packages/expo-pico-core/android/src/test`, run by `example-android-pico` |
| Registration, indexing and a real call           | not verified; needs a PICO OS 6 target                                                                                                                             |

The JVM tests cover `PicoAppFunctionCall` (a call settles once) and `PicoAppFunctionDispatcher`
(a call queued before any listener is delivered once, a settled call is skipped, a removed listener
stops receiving). `PicoAppFunctionService` and the Nitro object need the Android runtime and have
no unit test. The metadata asset format, the indexer picking it up and the `cmd app_function` shell output are
all untested against a real platform.

## Requirements

- Android 16 (API 36) on the target, which means PICO OS 6. The automation checks the API level
  that `pico-cli device info` reports and refuses anything lower.
- PICO OS 5 headsets run an older Android release. They ignore the declaration, and
  `yarn pico:app-function` exits 6 `unsupported-on-this-rom` on them before it lists or invokes
  anything.
- The PICO OS 6 emulator and PICO OS 6 hardware are separate targets. A result from the emulator is
  emulator evidence only; see
  [Emulator and acceptance runs](./EMULATOR-AND-ACCEPTANCE.md#why-emulator-and-hardware-results-are-kept-apart).
- `buildVariant` `pico` or `dual`. The plugin writes nothing for the `mobile` variant.

## Declare functions

Add `appFunctions` to the `@expo-pico/core` config plugin options. This is the example app's entry, from
`example/app.config.ts`:

```ts
appFunctions: [{ id: 'getRuntimeInfo' }],
```

Each entry is a `PicoAppFunctionDeclaration`:

| Key                | Type      | Default  | Meaning                                                                                                       |
| ------------------ | --------- | -------- | ------------------------------------------------------------------------------------------------------------- |
| `id`               | `string`  | required | The id callers use. Starts with a letter, then letters, digits, `_`, `.`, `#` or `-`; at most 128 characters. |
| `enabledByDefault` | `boolean` | `true`   | Whether the function is callable before the app enables it with `AppFunctionManager.setAppFunctionEnabled`.   |

Prebuild fails with an `[expo-pico-core] appFunctions ...` error when the option is not an array,
an entry has an unknown key, an id is malformed or repeated, `enabledByDefault` is not a boolean, or
more than 100 functions are declared.

### What prebuild writes

With at least one function declared, `yarn example:prebuild:android` (or `npx expo prebuild` in your
app) writes two things into the `pico` source set, and into `dual` as well when `buildVariant` is
`dual`:

1. `android/app/src/pico/assets/pico_app_functions.xml`, the asset the platform indexer reads:

   ```xml
   <?xml version="1.0" encoding="utf-8"?>
   <appfunctions>
     <appfunction>
       <function_id>getRuntimeInfo</function_id>
       <enabled_by_default>true</enabled_by_default>
       <id>getRuntimeInfo</id>
       <enabledByDefault>true</enabledByDefault>
     </appfunction>
   </appfunctions>
   ```

   Each function carries both spellings of the two fields. `function_id` and `enabled_by_default`
   are the tags the Android 16 indexer reads; `id` and `enabledByDefault` are the names in the
   API 37 reference.

2. One `<service>` in that flavor's `AndroidManifest.xml`:
   - `android:name="expo.modules.pico.appfunctions.PicoAppFunctionService"`
   - `android:exported="true"`
   - `android:permission="android.permission.BIND_APP_FUNCTION_SERVICE"`, so only the system can
     bind it
   - a `<property>` named `android.app.appfunctions` with the value `pico_app_functions.xml`
   - an intent filter for the action `android.app.appfunctions.AppFunctionService`

Emptying the option removes the asset and the service entry on the next prebuild and leaves other
services alone. The plugin adds no Gradle dependency: the service and its Nitro object are compiled
from `packages/expo-pico-core/android/src/appfunctions`, which is part of the core module's `main`
source set.

## Answer functions in JS

`@expo-pico/core` exports:

```ts
function addAppFunctionHandlers(
  handlers: Readonly<Record<string, AppFunctionHandler>>
): ListenerSubscription; // { remove: () => void }

type AppFunctionHandler = (parameters: Record<string, unknown>) => unknown;

type AppFunctionFailureCode = 'INVALID_ARGUMENT' | 'NOT_FOUND' | 'UNKNOWN';

interface AppFunctionInvocation {
  functionId: string;
  parametersJson: string;
  callingPackage: string;
  respond: (resultJson: string) => void;
  fail: (code: AppFunctionFailureCode, message: string) => void;
}

class PicoAppFunctions extends HybridObject {
  constructor();
  readonly isSupported: boolean;
  addOnInvocationListener(
    listener: (invocation: AppFunctionInvocation) => void
  ): ListenerSubscription;
}
```

Use `addAppFunctionHandlers`. Call it at module scope in the app entry file, because no screen
mounts when the platform starts the process only to run a function. The example app does this in
`example/src/appFunctions.ts`, called from `example/index.js`:

```ts
import {
  addAppFunctionHandlers,
  getPicoRuntimeInfo,
  type AppFunctionHandler,
} from '@expo-pico/core';

export const APP_FUNCTION_HANDLERS: Readonly<Record<string, AppFunctionHandler>> = {
  /** What this build targets and what it runs on. Leaves out the app id and key. */
  getRuntimeInfo: () => {
    const info = getPicoRuntimeInfo();
    return {
      xrMode: info.xrMode,
      appType: info.appType,
      spatialMode: info.spatialMode,
      targetProfile: info.targetProfile,
      isPicoDevice: info.isPicoDevice,
      picoOsVersion: info.picoOsVersion,
      deviceModel: info.deviceModel,
    };
  },
};

/** Starts answering App Function calls. Called once from index.js. */
export function registerAppFunctions(): void {
  addAppFunctionHandlers(APP_FUNCTION_HANDLERS);
}
```

How a call is settled:

- The handler receives the caller's parameters, parsed from JSON. It may be async.
- The return value goes back through `JSON.stringify`. A handler that returns `undefined` answers
  `null`.
- An error whose message starts with `INVALID_ARGUMENT:` reaches the caller as
  `AppFunctionException` code 1001.
- An id with no handler fails with `NOT_FOUND`, code 1003.
- Any other thrown error is `UNKNOWN`, code 3000.
- A call that nothing answers within 30 seconds fails on the native side with code 3000.
- On a build without the native library (iOS, web), `addAppFunctionHandlers` returns a subscription
  that does nothing.

### The example's `runXrChecks`

The example app declares a second function, `runXrChecks`, for device and emulator runs without a
controller. It calls the renderer's passthrough, haptics and foveation methods on the live immersive
view and returns each result separately, so one failure does not hide the others:

```sh
yarn pico:app-function invoke --device SERIAL --function runXrChecks \
  --params '{"passthrough":true,"foveation":"high"}' --json
```

`passthrough` (default `true`) turns passthrough on or off. `foveation` is one of `off`, `low`,
`medium`, `high` and `dynamic` (default `high`); any other value is `INVALID_ARGUMENT`. Called from
the 2D panel, every check answers `SERVICE_UNAVAILABLE: no immersive Viro view right now`. A
result says the renderer took the request. Whether the headset composited passthrough, or the
controller vibrated, shows only in the runtime log or on the headset itself.

`PicoAppFunctions` is the Nitro object underneath. Its constructor throws outside Android.
`isSupported` is true on API 36 or later; on older releases listeners are valid and never fire.
Calls that arrive before the first listener is added are delivered to it when it is added. Every
listener receives every call, and the first one to call `respond` or `fail` settles it.

## Call functions from the CLI

```sh
yarn pico:app-function list --device SERIAL --json
yarn pico:app-function validate --device SERIAL
yarn pico:app-function invoke --device SERIAL --function getRuntimeInfo --params '{}' --json
```

Every subcommand needs `--device SERIAL` and a target on API 36 or later. `--package ID` defaults
to `com.example.expopico`.

| Subcommand        | What it does                                                                                                                                                                             | Flags                                                                   |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| `list`            | Runs `pico-cli app-function list <package> --device S` and prints the functions the package has registered.                                                                              | `--package`                                                             |
| `validate`        | Compares the registered ids with the declared ids. Declared ids come from `--expect`, or from the asset prebuild wrote (`example/android/app/src/pico/assets/pico_app_functions.xml`).   | `--expect ID` (repeatable), `--declared FILE`, `--package`              |
| `invoke`          | Checks the id is registered, then runs `cmd app_function execute-app-function` on the device through `pico-cli shell --command-file`, with the package, id and parameters single-quoted. | `--function ID`, `--params JSON` or `--params-file FILE`, `--timeout-s` |
| `agent`, `system` | Refused. Calling other apps' functions as an agent, and the headset functions served by `com.pico.assistant`, are not functions of this app.                                             | none                                                                    |

The pinned CLI has no subcommand that invokes an arbitrary app's function, which is why `invoke`
goes through the platform's own shell command. `--params` must be a JSON object and defaults to
`{}`. `--timeout-s` runs from 1 to 600 and defaults to 30. For the headset's own functions (battery,
display, recenter, clipboard) run `yarn pico:cli app-function --help`; they need a physical headset.

### JSON output

With `--json` each subcommand prints the envelope described in
[PICO-CLI-AUTOMATION.md](./PICO-CLI-AUTOMATION.md#json-output). The `data` field holds:

| Subcommand | `data`                                                                                       |
| ---------- | -------------------------------------------------------------------------------------------- |
| `list`     | `serial`, `package`, `registered` (an array of `{ "id", "enabledByDefault" }`)               |
| `validate` | the `list` fields plus `declared` and `missing` (arrays of ids)                              |
| `invoke`   | `serial`, `package`, `function`, `parameters`, and `result` on success or `error` on failure |

The shape of a successful `invoke`, with the values from the mocked-device test in
`scripts/pico/app-function.test.mjs` and the `summary` and `cli` fields left out. It is not output
from a device:

```json
{
  "schema": "expo-pico/pico-automation@1",
  "command": "app-function",
  "ok": true,
  "status": "ok",
  "exitCode": 0,
  "data": {
    "serial": "SERIAL",
    "package": "com.example.expopico",
    "function": "getRuntimeInfo",
    "parameters": { "note": "it's" },
    "result": { "xrMode": "pico-os5", "immersive": false }
  }
}
```

### Exit codes

| Exit | `status`                    | When                                                                                                               |
| ---- | --------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 0    | `ok`                        | listed, every declared function is registered, or the function returned                                            |
| 1    | `not-registered`            | `validate`: a declared function is not registered on the target                                                    |
| 1    | `nothing-declared`          | `validate`: the asset holds no function id                                                                         |
| 1    | `function-not-registered`   | `invoke`: the package has not registered that id; nothing is sent to the shell                                     |
| 1    | `app-function-error`        | `invoke`: the function failed; the platform's message is in `data.error`                                           |
| 1    | `app-function-timeout`      | `invoke`: the platform reported a timeout                                                                          |
| 2    | `usage`                     | bad id, parameters that are not a JSON object, a missing `--device`, or `validate` with no asset and no `--expect` |
| 4    | `device-not-found`          | the serial is not online                                                                                           |
| 5    | `cli-failed`                | the PICO CLI failed for another reason                                                                             |
| 6    | `unsupported-on-this-rom`   | the target is below API 36, or has no `app_function` shell service                                                 |
| 6    | `unsupported-for-expo-viro` | `agent` or `system`                                                                                                |

## Tests

| Test file                                                             | What it covers                                                                                                                                                  | Runs in                                               |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| `packages/expo-pico-core/__tests__/withPicoAppFunctions.test.ts`      | option defaults and validation, the service entry, the asset tags, writing and deleting the asset                                                               | `yarn test`, CI job `verify`                          |
| `packages/expo-pico-core/src/__tests__/app-function-handlers.test.ts` | handler results (sync and async), `NOT_FOUND`, `INVALID_ARGUMENT`, `UNKNOWN`, `remove()`, and the no-native-library case                                        | `yarn test`, CI job `verify`                          |
| `scripts/pico/app-function.test.mjs`                                  | usage errors, the `agent` and `system` refusal, the API 36 gate, a ROM with no shell service, `list`, `validate`, the quoted `invoke` command, failure, timeout | `yarn test:scripts`, CI job `verify`                  |
| `scripts/pico/contract.test.mjs`                                      | the pinned CLI still has `app-function list` and `shell --command-file`; an offline serial maps to exit 4 through the real CLI                                  | `yarn test:pico-contract`, CI job `pico-cli-contract` |

## Verify it on a target

Nobody has done this yet. On a PICO OS 6 emulator or headset:

```sh
yarn pico:build --prebuild
yarn pico:install --device SERIAL
yarn pico:app-function validate --device SERIAL --json
yarn pico:app-function invoke --device SERIAL --function getRuntimeInfo --json
```

If `validate` exits 1 right after an install, wait a few seconds and run it again: registration
happens in the platform's indexer after the install. How long that takes on PICO OS 6 has not been
measured. Record the result as described in
[Emulator and acceptance runs](./EMULATOR-AND-ACCEPTANCE.md#record-a-result).
