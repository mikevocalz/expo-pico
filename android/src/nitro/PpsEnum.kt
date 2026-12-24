package com.margelo.nitro.expopico.leaderboards

/**
 * Reads a PPS JNI enum value.
 *
 * The `ppf*` fields are not compile-time constants: each class's static
 * initializer fills them through `PicoJNI`, so a value is only known at
 * runtime and is never hard-coded in this package. Touching the class loads
 * the PPS native library. When that fails the call rejects, so no request
 * goes out with a guessed value.
 */
internal object PpsEnum {
  inline fun read(field: String, get: () -> Int): Int {
    try {
      return get()
    } catch (t: Throwable) {
      throw IllegalStateException(
        "PPS_ENUM_UNAVAILABLE: could not read com.bytedance.pico.platformsdk.jni.$field from " +
          "the PICO Platform SDK (${t.javaClass.simpleName}: ${t.message})",
        t,
      )
    }
  }
}
