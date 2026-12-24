package com.margelo.nitro.expopico.leaderboards

import com.margelo.nitro.NitroModules

/**
 * Shared plumbing between this package's HybridObject and the PICO
 * Platform Service SDK.
 *
 * Every `@expo-pico` package carries its own copy rather than importing a
 * sibling: under Nitro each package is a standalone Gradle module with no
 * dependency on any other, so there is no shared module to put this in. It
 * is thirty lines, and the alternative is a cross-project Gradle dependency
 * whose project name depends on which autolinker ran.
 */
internal object PicoPps {
  /**
   * `true` when the PPS classes are actually on the runtime classpath.
   *
   * The Gradle dependency on `com.pico.pps:*` is `compileOnly` in this
   * module — the app supplies the runtime copy, exactly once, via the
   * `expo-pico-core` config plugin. On the `mobile` flavor, or in an app
   * whose plugin options set `xrMode: 'mobile'`, nothing supplies it and
   * touching a PPS type would throw `NoClassDefFoundError`. Every entry
   * point checks this first.
   */
  val sdkPresent: Boolean by lazy {
    try {
      Class.forName("com.pico.pps.sdk.leaderboard.LeaderboardClient")
      true
    } catch (_: Throwable) {
      false
    }
  }

  /** The app's context, or `null` before Nitro has been installed. */
  fun context(): android.content.Context? = NitroModules.applicationContext

  /** Thrown when a call is made on a build that has no PPS runtime. */
  fun unavailable(what: String): Throwable =
    IllegalStateException(
      "SERVICE_UNAVAILABLE: $what requires the PICO Platform Service SDK, which is " +
        "not on the classpath. This is expected on the `mobile` flavor and on " +
        "non-PICO hardware."
    )
}
