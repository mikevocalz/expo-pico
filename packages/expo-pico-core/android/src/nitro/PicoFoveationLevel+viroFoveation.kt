package com.margelo.nitro.expopico.picocore

/**
 * This level as the Viro renderer takes it. `dynamic` asks for the high level
 * and lets the headset scale it down.
 */
internal val PicoFoveationLevel.viroFoveation: ViroFoveation
  get() =
    when (this) {
      PicoFoveationLevel.OFF -> ViroFoveation(level = 0, dynamic = false)
      PicoFoveationLevel.LOW -> ViroFoveation(level = 1, dynamic = false)
      PicoFoveationLevel.MEDIUM -> ViroFoveation(level = 2, dynamic = false)
      PicoFoveationLevel.HIGH -> ViroFoveation(level = 3, dynamic = false)
      PicoFoveationLevel.DYNAMIC -> ViroFoveation(level = 3, dynamic = true)
    }
