package com.margelo.nitro.expopico.picocore

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class ViroXrMethodTest {
  /** The public methods of the mikevocalz/virocore fork's view that this package calls. */
  @Suppress("unused", "UNUSED_PARAMETER")
  class ForkView {
    var haptic: List<Any> = emptyList()

    fun setPassthroughEnabled(enabled: Boolean) {}

    fun setPassthroughStyle(opacity: Float, edgeR: Float, edgeG: Float, edgeB: Float, edgeA: Float) {}

    fun triggerHaptic(hand: Int, amplitude: Float, durationSec: Float) {
      haptic = listOf(hand, amplitude, durationSec)
    }
  }

  /** The @reactvision/react-viro 3.5.0 view: passthrough, no triggerHaptic. */
  @Suppress("unused", "UNUSED_PARAMETER")
  class PublishedView {
    fun setPassthroughEnabled(enabled: Boolean) {}

    fun setPassthroughStyle(opacity: Float, edgeR: Float, edgeG: Float, edgeB: Float, edgeA: Float) {}

    // Same name, another parameter list: must not match.
    fun triggerHaptic(hand: String) {}
  }

  @Test
  fun resolvesEveryMethodOnABuildThatHasThem() {
    for (method in ViroXrMethod.values()) {
      assertNotNull(method.name, method.resolveOn(ForkView::class.java))
    }
  }

  @Test
  fun reportsAMethodTheBuildLacks() {
    assertNotNull(ViroXrMethod.SET_PASSTHROUGH_ENABLED.resolveOn(PublishedView::class.java))
    assertNotNull(ViroXrMethod.SET_PASSTHROUGH_STYLE.resolveOn(PublishedView::class.java))
    assertNull(ViroXrMethod.TRIGGER_HAPTIC.resolveOn(PublishedView::class.java))
  }

  @Test
  fun resolvedMethodTakesAHapticPulseAsWritten() {
    val view = ForkView()
    val pulse = ViroHapticPulse.of(ViroHapticPulse.BOTH_HANDS, 0.5, 40.0)
    ViroXrMethod.TRIGGER_HAPTIC.resolveOn(ForkView::class.java)!!
      .invoke(view, pulse.hand, pulse.amplitude, pulse.durationSec)
    assertEquals(listOf<Any>(2, 0.5f, 0.04f), view.haptic)
  }
}
