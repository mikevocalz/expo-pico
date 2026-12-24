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
    var foveation: List<Any> = emptyList()
    var handTracking: Boolean? = null

    fun setPassthroughEnabled(enabled: Boolean) {}

    fun setPassthroughStyle(opacity: Float, edgeR: Float, edgeG: Float, edgeB: Float, edgeA: Float) {}

    fun setHandTrackingEnabled(enabled: Boolean) {
      handTracking = enabled
    }

    fun triggerHaptic(hand: Int, amplitude: Float, durationSec: Float) {
      haptic = listOf(hand, amplitude, durationSec)
    }

    fun setFoveationLevel(level: Int, dynamic: Boolean) {
      foveation = listOf(level, dynamic)
    }
  }

  /**
   * The @reactvision/react-viro 3.6.0 view: passthrough and hand tracking, no
   * triggerHaptic, no setFoveationLevel.
   */
  @Suppress("unused", "UNUSED_PARAMETER")
  class PublishedView {
    fun setPassthroughEnabled(enabled: Boolean) {}

    fun setPassthroughStyle(opacity: Float, edgeR: Float, edgeG: Float, edgeB: Float, edgeA: Float) {}

    fun setHandTrackingEnabled(enabled: Boolean) {}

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
    assertNotNull(ViroXrMethod.SET_HAND_TRACKING_ENABLED.resolveOn(PublishedView::class.java))
    assertNull(ViroXrMethod.TRIGGER_HAPTIC.resolveOn(PublishedView::class.java))
    assertNull(ViroXrMethod.SET_FOVEATION_LEVEL.resolveOn(PublishedView::class.java))
  }

  @Test
  fun resolvedMethodTakesAHapticPulseAsWritten() {
    val view = ForkView()
    val pulse = ViroHapticPulse.of(ViroHapticPulse.BOTH_HANDS, 0.5, 40.0)
    ViroXrMethod.TRIGGER_HAPTIC.resolveOn(ForkView::class.java)!!
      .invoke(view, pulse.hand, pulse.amplitude, pulse.durationSec)
    assertEquals(listOf<Any>(2, 0.5f, 0.04f), view.haptic)
  }

  @Test
  fun resolvedMethodTakesAHandTrackingSwitch() {
    val view = ForkView()
    ViroXrMethod.SET_HAND_TRACKING_ENABLED.resolveOn(ForkView::class.java)!!.invoke(view, true)
    assertEquals(true, view.handTracking)
  }

  @Test
  fun resolvedMethodTakesADynamicFoveationLevel() {
    val view = ForkView()
    val foveation = PicoFoveationLevel.DYNAMIC.viroFoveation
    ViroXrMethod.SET_FOVEATION_LEVEL.resolveOn(ForkView::class.java)!!
      .invoke(view, foveation.level, foveation.dynamic)
    assertEquals(listOf<Any>(3, true), view.foveation)
  }
}
