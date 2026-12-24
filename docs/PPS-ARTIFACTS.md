# One copy of the PICO SDK, however many packages you install

How the config plugin keeps one copy of the PICO Platform Service SDK on the Android classpath when an app installs several `@expo-pico/*` packages.

Installing `@expo-pico/account`, `@expo-pico/social`, `@expo-pico/iap` and
`@expo-pico/rooms` in the same app must not put four copies of the SDK on
the classpath.

## The rule

`expo-pico-core`'s config plugin declares every `com.pico.pps` coordinate
that is packaged into the APK, in the app module, once. The other packages
declare theirs `compileOnly`.

You can check it:

```console
$ rg 'com\.pico\.pps:' packages/*/android/build.gradle
packages/expo-pico-account/android/build.gradle:    compileOnly "com.pico.pps:platform-service-auth:1.1.2"
packages/expo-pico-account/android/build.gradle:    compileOnly "com.pico.pps:pps_sdk_base:1.1.3"
...
```

Every match is `compileOnly`. A sibling package compiles against the service
it wraps and packages nothing, so adding more of them never adds a second
runtime copy. Their versions match the pins below.

## What is on the classpath

Each service is pinned to its newest stable release, and `pps_sdk_base` to
1.1.3, the version the 1.1.3 services' POMs name. The 1.1.2 POMs name
`pps_sdk_base:1.1.2`; 1.1.2 and 1.1.3 have the same public API, and every
base member the service bytecode references resolves in 1.1.3. Versions in
this table come from the POMs on the public Volcengine Maven:

| Artifact                                                                         | Version        | Notes                                  |
| -------------------------------------------------------------------------------- | -------------- | -------------------------------------- |
| `com.pico.pps:platform-service-{achievement,auth,friend,iap,leaderboard,social}` | 1.1.2          | Services                               |
| `com.pico.pps:platform-service-{push,sport}`                                     | 1.1.3          | Services                               |
| `com.pico.pps:platform-service-{compliance,entitlement,speech}`                  | 1.0.0          | Services with no later release         |
| `com.pico.pps:pps_sdk_base`                                                      | 1.1.3          | Depended on by all eleven              |
| `com.pico.pps:pps_platform_java_base`                                            | 0.0.1-rc.0     | `achievement`, `leaderboard` only      |
| `com.pico.pps:matrix_psf_api`                                                    | 1.1.3          | `base`, `iap`, `social`                |
| `com.pico.pps:sdk.lib.annotations`                                               | 0.0.1-alpha.0  | Annotations                            |
| `com.pico.pps:coreservice.library`                                               | 2.1.0-alpha.13 | Transitive                             |
| `com.squareup.wire:wire-runtime`                                                 | 2.3.0-RC1      | Payloads are Wire protobuf             |
| `io.reactivex.rxjava2:rxjava` / `rxandroid`                                      | 2.2.6 / 2.1.1  | `Task.runTask` takes an RxJava `Maybe` |

A duplicate-class scan across the 48 artifacts of a real Gradle resolution
(run when every service was at 1.0.0) found no collisions. The
transitive set has not changed since: the newer POMs list the same
artifacts, at the versions above. The scan has not been repeated at the
current versions.

`pps_platform_java_base` carries two native libraries. The plugin leaves
`libpxrplatformloader.so` out of the `pico` and `dual` APKs because nothing
loads it; `libpxrplatformloader4j.so` stays. See
[PPS-16KB-BLOCKER.md](./PPS-16KB-BLOCKER.md).

Reproduce it:

```bash
mkdir pps && cd pps
cat > settings.gradle <<'EOF'
rootProject.name = 'pps'
EOF
cat > build.gradle <<'EOF'
plugins { id 'java-library' }
repositories {
    maven { url "https://artifact.bytedance.com/repository/Volcengine/" }
    google(); mavenCentral()
}
configurations { pps }
dependencies {
    [auth: '1.1.2', iap: '1.1.2', friend: '1.1.2', social: '1.1.2',
     achievement: '1.1.2', leaderboard: '1.1.2', push: '1.1.3', sport: '1.1.3',
     entitlement: '1.0.0', compliance: '1.0.0', speech: '1.0.0'].each { svc, v ->
        pps "com.pico.pps:platform-service-${svc}:${v}"
    }
    pps "com.pico.pps:pps_sdk_base:1.1.3"
}
tasks.register('copyAll', Copy) { from configurations.pps; into 'out' }
EOF
gradle -q copyAll && ls out
```

## The two things that can duplicate

Neither comes from adding `@expo-pico/*` packages. Both are guarded.

### 1. A vendored AAR shadowing the Maven copy

PICO's integration docs tell you to drop SDK AARs into
`android/app/libs/`, and the plugin emits a `fileTree` over that directory
for offline and air-gapped builds. Left unbounded, a
`platform-service-auth-1.0.0.aar` sitting there is packaged _alongside_ the
Maven artifact, and the build dies on:

```
Duplicate class com.pico.pps.sdk.auth.ISignInClient found in modules
  jetified-platform-service-auth-1.0.0 and platform-service-auth-1.0.0
```

The generated block excludes every filename Maven already supplies:

```gradle
dependencies {
    picoImplementation fileTree(
        dir: 'libs',
        include: ['*.aar', '*.jar'],
        exclude: ['platform-service-*.aar', 'platform-service-*.jar',
                  'pps_sdk_base*.aar', 'pps_sdk_base*.jar',
                  'pps_platform_java_base*.aar', 'matrix_psf_api*.aar',
                  'coreservice.library*.aar', 'sdk.lib.annotations*.jar']
    )
}
```

Verified with a Gradle run over a `libs/` holding
`platform-service-auth-1.0.0.aar`, `sdk.lib.annotations-0.0.1-alpha.0.jar`
and an unrelated `my-vendor-lib.jar`: unbounded, all three land on the
classpath; bounded, only `my-vendor-lib.jar` does. Genuinely vendored
libraries still work. Only PICO's own artifacts are filtered.

### 2. Version skew dragging `pps_sdk_base` out from under the services

Every service depends on `com.pico.pps:pps_sdk_base`. The repo publishes
newer lines than the one this release pins: `1.0.1-alpha.15` was the
`<release>` in `maven-metadata.xml` at the time of writing. Gradle's default
conflict resolution picks the highest version it sees, so one foreign
declaration is enough to move the shared base while leaving every other
service behind:

```
# One hand-written `platform-service-auth:1.0.1-alpha.15`, no pin:
com.pico.pps:platform-service-auth:1.0.1-alpha.15
com.pico.pps:platform-service-friend:1.0.0
com.pico.pps:platform-service-iap:1.0.0
com.pico.pps:platform-service-social:1.0.0
com.pico.pps:pps_sdk_base:1.0.1-alpha.15   <-- three services now run
                                               against a base they were
                                               not compiled against
```

Two guards, both generated:

- `constraints` in the app module, covering all eleven services and
  `pps_sdk_base`. That includes services the app does not use, so a later
  addition lands on the pinned version.
- `resolutionStrategy.eachDependency` under `allprojects` in the
  project-level `build.gradle`, so an autolinked React Native library that
  requests a PPS coordinate resolves the same way.

With the pin, `pps_sdk_base` resolves to 1.1.3 and each service to the
version in the table above.

The pin is narrow: the eleven services and `pps_sdk_base`,
each at its own version. The group also carries `pps_platform_java_base`
(0.0.1-rc.0, its only release), `sdk.lib.annotations` (0.0.1-alpha.0),
`coreservice.library` (2.1.0-alpha.13) and `matrix_psf_api`, which follows
`pps_sdk_base`'s POM. Forcing the whole group would ask Gradle for versions
that were never published.

## Which services get declared

Derived from the installed packages, de-duplicated:

| Package                                                       | Services           |
| ------------------------------------------------------------- | ------------------ |
| `@expo-pico/account`                                          | `auth`             |
| `@expo-pico/achievements`                                     | `achievement`      |
| `@expo-pico/iap`                                              | `iap`              |
| `@expo-pico/leaderboards`                                     | `leaderboard`      |
| `@expo-pico/notifications`                                    | `push`             |
| `@expo-pico/rooms`                                            | `friend`           |
| `@expo-pico/social`                                           | `social`, `friend` |
| `@expo-pico/subscription`                                     | `iap`              |
| `@expo-pico/app-kit`, `@expo-pico/core`, `@expo-pico/spatial` | none               |

`social` and `rooms` both need `friend`; installing both emits one
`friend` line. `iap` and `subscription` both need `iap`; same.
There is no rtc or storage package: no such artifact exists on the repo. See
[PPS-WIRING-GAPS.md](./PPS-WIRING-GAPS.md).

If detection finds nothing (a resolver that cannot see `node_modules`, or
only `@expo-pico/core` installed), the plugin falls back to all eleven. A
detection miss becomes a slightly larger APK, never a
`ClassNotFoundException`.

Override it when you need a service no package wraps yet:

```ts
// app.config.ts
[
  '@expo-pico/core',
  {
    platformService: {
      picoAppId: process.env.PICO_APP_ID,
      // entitlement, compliance, sport and speech have no @expo-pico
      // package. Name them here to put them on the classpath.
      services: ['auth', 'iap', 'entitlement'],
    },
  },
];
```

## Checking a real project

```bash
npx expo-pico-doctor
```

Three checks cover this file:

| Check                           | Severity | Fires when                                                                                                                                                                                                                             |
| ------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pps-artifact-shadowed-by-libs` | warning  | `android/app/libs` holds a file Maven already supplies. Excluded from the build, so it has no effect and can be deleted.                                                                                                               |
| `pps-block-injected-twice`      | error    | The plugin's dependency block appears more than once in `app/build.gradle`. Every artifact is declared twice.                                                                                                                          |
| `pps-coordinate-version-skew`   | warning  | A `com.pico.pps` coordinate is requested at an unpinned version. Inside the plugin's block, an older plugin wrote it and `npx expo prebuild` rewrites it. Elsewhere, the pin overrides it, so the version written there has no effect. |
