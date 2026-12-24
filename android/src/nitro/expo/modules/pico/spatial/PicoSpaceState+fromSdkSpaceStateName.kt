package expo.modules.pico.spatial

import com.margelo.nitro.expopico.spatial.PicoSpaceState

/** Maps `com.pico.spatial.core.container.SpaceState.name()` onto the JS union. */
internal fun PicoSpaceState.Companion.fromSdkSpaceStateName(name: String): PicoSpaceState =
  when (name) {
    "SHARED_SPACE" -> PicoSpaceState.SHARED_SPACE
    "FULL_SPACE" -> PicoSpaceState.FULL_SPACE
    else -> PicoSpaceState.UNKNOWN
  }
