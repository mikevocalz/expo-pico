#!/usr/bin/env bash
# Runs android/pico-window-positions.gradle and android/one-launcher-tile.gradle
# against real merged manifests: an AGP app module in
# __tests__/gradle-fixture, once per manifest in its manifests/ directory.
# Needs Java 17 and an Android SDK (ANDROID_HOME).
#
# The fixture resolves the Android Gradle Plugin from Google Maven and Maven
# Central. CI restores the Gradle user home from a cache (the "Gradle guard
# dependencies" step in .github/workflows/ci.yml), so a normal run downloads
# nothing. On a cold cache the fetch happens once, in resolve_dependencies.
set -uo pipefail
PKG="$(cd "$(dirname "$0")/.." && pwd)"
FIXTURE="$PKG/__tests__/gradle-fixture"
GRADLE="$PKG/android/gradlew"
fail=0

gradle_checks() {
  "$GRADLE" -q -p "$FIXTURE" --no-daemon -Pmanifest="$FIXTURE/manifests/$1.xml" \
    checkDebugPicoWindowPositions checkDebugOneLauncherTile 2>&1
}

# Runs the passing manifest once so every later run finds its dependencies in
# the Gradle user home. Maven Central answers 429 under load, which is the
# registry's state and not the guards': up to three attempts, 20 s apart, and
# only when the log shows a download that failed. Any other failure is left for
# `expect ok 0` to report.
resolve_dependencies() {
  local attempt log
  for attempt in 1 2 3; do
    log="$(gradle_checks ok)" && return 0
    grep -qE 'Could not (GET|HEAD|resolve|get resource)' <<<"$log" || return 0
    echo "dependency download failed (attempt $attempt of 3):"
    grep -E 'Could not (GET|HEAD)' <<<"$log" | sort -u | head -5
    [ "$attempt" -lt 3 ] && sleep 20
  done
  echo "FAIL: the fixture's Gradle dependencies could not be downloaded. The guards did not run."
  exit 2
}

# expect <manifest> <0|1> [message the failure must contain]
expect() {
  local manifest="$1" want="$2" message="${3:-}"
  local log
  log="$(gradle_checks "$manifest")"
  local got=$?
  [ "$got" -ne 0 ] && got=1
  if [ "$got" -ne "$want" ]; then
    echo "FAIL $manifest: exit $got, expected $want"; echo "$log" | tail -20; fail=1; return
  fi
  if [ -n "$message" ] && ! grep -qF -- "$message" <<<"$log"; then
    echo "FAIL $manifest: output lacks: $message"; echo "$log" | tail -20; fail=1; return
  fi
  echo "ok   $manifest (exit $got)"
}

resolve_dependencies
expect ok 0
expect shared-position 1 'sets pico.vr.position="rail", the same window as expo.modules.pico.PicoPanelActivity'
expect implicit-far 1 'an activity without the key counts as "far"'
expect near 1 'which PICO OS shows as a popup'
expect two-tiles 1 '[one-launcher-tile]'
exit $fail
