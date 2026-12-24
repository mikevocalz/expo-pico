package com.margelo.nitro.expopico.picocore

/** This hand as the `hand` argument of `ViroViewOpenXR.triggerHaptic`. */
internal val PicoHapticHand.viroHapticHand: Int
  get() =
    when (this) {
      PicoHapticHand.LEFT -> ViroHapticPulse.LEFT_HAND
      PicoHapticHand.RIGHT -> ViroHapticPulse.RIGHT_HAND
      PicoHapticHand.BOTH -> ViroHapticPulse.BOTH_HANDS
    }
