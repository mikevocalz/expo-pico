package com.margelo.nitro.expopico.picocore

import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test

class ViroHapticPulseTest {
  @Test
  fun convertsMillisecondsToTheSecondsTheRendererTakes() {
    assertEquals(ViroHapticPulse(0, 0.8f, 0.25f), ViroHapticPulse.of(ViroHapticPulse.LEFT_HAND, 0.8, 250.0))
  }

  @Test
  fun mapsEachHandToTheRendererIndex() {
    assertEquals(0, PicoHand.LEFT.viroHapticHand)
    assertEquals(1, PicoHand.RIGHT.viroHapticHand)
    assertEquals(0, PicoHapticHand.LEFT.viroHapticHand)
    assertEquals(1, PicoHapticHand.RIGHT.viroHapticHand)
    assertEquals(2, PicoHapticHand.BOTH.viroHapticHand)
  }

  @Test
  fun rejectsADurationThatIsNotAboveZero() {
    for (durationMs in listOf(0.0, -5.0, Double.NaN, Double.POSITIVE_INFINITY)) {
      val error = assertThrows(IllegalArgumentException::class.java) {
        ViroHapticPulse.of(ViroHapticPulse.RIGHT_HAND, 1.0, durationMs)
      }
      assertTrue(error.message, error.message!!.startsWith("INVALID_ARGUMENT: "))
    }
  }
}
