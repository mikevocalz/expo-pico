package com.margelo.nitro.expopico.picocore

/**
 * The arguments of `ViroViewOpenXR.triggerHaptic(int hand, float amplitude,
 * float durationSec)`, in the units the renderer takes.
 *
 * The renderer passes [amplitude] to `XrHapticVibration.amplitude` unchanged
 * and multiplies [durationSec] by 1e9 for `XrHapticVibration.duration`, which
 * is why milliseconds are converted here and not sent through.
 */
internal data class ViroHapticPulse(val hand: Int, val amplitude: Float, val durationSec: Float) {
  companion object {
    /** The renderer's hand argument for the left controller. */
    const val LEFT_HAND = 0

    /** The renderer's hand argument for the right controller. */
    const val RIGHT_HAND = 1

    /** The renderer's hand argument for a pulse on both controllers. */
    const val BOTH_HANDS = 2

    /**
     * @param amplitude already clamped to 0.0-1.0.
     * @throws IllegalArgumentException `INVALID_ARGUMENT` when [durationMs] is
     * not a finite number above zero. OpenXR gives a zero duration no meaning.
     */
    fun of(hand: Int, amplitude: Double, durationMs: Double): ViroHapticPulse {
      require(durationMs.isFinite() && durationMs > 0.0) {
        "INVALID_ARGUMENT: durationMs must be a finite number above 0, got $durationMs."
      }
      return ViroHapticPulse(hand, amplitude.toFloat(), (durationMs / 1000.0).toFloat())
    }
  }
}
