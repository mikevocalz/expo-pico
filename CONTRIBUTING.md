# Contributing

How to verify a change to the `@expo-pico/*` packages, record what was tested, and get it released.

Changes are not accepted on API shape alone; they must keep the public package boundaries and the error contract below.

## Ground Rules

- keep public package boundaries intact
- use `@expo-pico/platform-service-common` as the only shared runtime helper layer
- preserve typed error normalization and safe fallback behavior
- do not claim service support without validation evidence
- do not weaken `SERVICE_UNAVAILABLE` or `NOT_SUPPORTED` semantics
- do not export a function that has no native call behind it. An export that only rejects with `NOT_IMPLEMENTED` fails `yarn audit:native-bridge:strict`; leave the function out

## Local Verification

Run these before opening a PR:

```sh
yarn prettier:check
yarn lint
yarn typecheck
yarn audit:native-bridge:strict
yarn test
yarn test:scripts
yarn build
yarn test:pack
yarn example:prebuild:android
yarn example:assemble:mobile
yarn example:assemble:pico
```

The two `example:assemble` commands are the only compile check for the Kotlin
under `packages/*/android/src/nitro`. The generated Nitro specs need the
Android SDK, React Native and the Nitro module on the classpath, so nothing
short of a Gradle build typechecks them. CI runs the same builds in its
Android jobs (`mobile`, `quest` and `pico` flavors).

## Validation Work

If your change affects native behavior, the example app is the proving harness.

- record pass, block, or defer status
- include device model, OS version, and build variant in the PR description
- say which kind of evidence you have: CI build, unit test, PICO emulator or headset. An emulator result is not hardware evidence, and the emulator ships a PICO OS 6 image, so it says nothing about PICO OS 5
- write "works on device" in a doc only when a dated evidence file records the run. Otherwise write "CI builds it" or "unit-tested"

## Changesets and releases

A change to a published package needs a changeset in `.changeset/` naming the package and the bump. The 12 library packages are in one `linked` group and share a version.

Releases are not automated end to end:

- `.github/workflows/release-branches.yml` runs on every push to `main` and publishes each package to its `release/<name>` branch. Consumers install from those branches; nothing is on npm.
- `.github/workflows/version-pr.yml` should open the Version Packages pull request that applies the changesets. It currently fails on every merge with `GitHub Actions is not permitted to create or approve pull requests`, because that repository setting is off. Until the owner turns it on or runs `yarn version-packages` by hand, package versions stay at 2.0.0 while the release branches move.

## Bug Reports

Include:

- package name and version
- Expo SDK and React Native version
- build variant (`mobile`, `pico`, or `dual`)
- device model or emulator
- whether the issue happened on real hardware
- whether platform services were provisioned
- normalized error code and last harness result if available
