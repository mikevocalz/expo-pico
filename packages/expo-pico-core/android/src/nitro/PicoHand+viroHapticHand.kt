package com.margelo.nitro.expopico.picocore

/** This hand as the `hand` argument of `ViroViewOpenXR.triggerHaptic`. */
internal val PicoHand.viroHapticHand: Int
  get() =
    when (this) {
      PicoHand.LEFT -> ViroHapticPulse.LEFT_HAND
      PicoHand.RIGHT -> ViroHapticPulse.RIGHT_HAND
    }
