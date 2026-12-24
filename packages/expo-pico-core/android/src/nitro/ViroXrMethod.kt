package com.margelo.nitro.expopico.picocore

import java.lang.reflect.Method

/**
 * A public method of Viro's `com.viro.core.ViroViewOpenXR` that this package
 * calls by reflection, with the parameter list it must have.
 *
 * Renderer builds differ. The @reactvision/react-viro 3.6.0 AAR
 * (`viro_renderer-release.aar`) has `setPassthroughEnabled`,
 * `setPassthroughStyle` and `setHandTrackingEnabled`, and has no
 * `triggerHaptic` or `setFoveationLevel`. The mikevocalz/virocore fork has all
 * five. [resolveOn] answers for one concrete view class, so a build that lacks
 * a method is reported instead of assumed.
 *
 * `setHandUpdateListener` is left out on purpose. The view keeps one listener
 * in a private field with no getter, and react-viro's scene navigator writes
 * that field for its own `onHandUpdate` prop, so a second owner would take the
 * joints from it or lose them to it without either side being told.
 */
internal enum class ViroXrMethod(val methodName: String, vararg parameterTypes: Class<*>) {
  /** `setPassthroughEnabled(boolean enabled)` */
  SET_PASSTHROUGH_ENABLED("setPassthroughEnabled", java.lang.Boolean.TYPE),

  /** `setPassthroughStyle(float opacity, float edgeR, float edgeG, float edgeB, float edgeA)` */
  SET_PASSTHROUGH_STYLE(
    "setPassthroughStyle",
    java.lang.Float.TYPE,
    java.lang.Float.TYPE,
    java.lang.Float.TYPE,
    java.lang.Float.TYPE,
    java.lang.Float.TYPE,
  ),

  /** `setHandTrackingEnabled(boolean enabled)` */
  SET_HAND_TRACKING_ENABLED("setHandTrackingEnabled", java.lang.Boolean.TYPE),

  /** `triggerHaptic(int hand, float amplitude, float durationSec)`. Fork only. */
  TRIGGER_HAPTIC("triggerHaptic", Integer.TYPE, java.lang.Float.TYPE, java.lang.Float.TYPE),

  /** `setFoveationLevel(int level, boolean dynamic)`. Fork only. */
  SET_FOVEATION_LEVEL("setFoveationLevel", Integer.TYPE, java.lang.Boolean.TYPE);

  private val parameterTypes: Array<out Class<*>> = parameterTypes

  /** The public method of [viewClass] with this name and parameter list, or null when that build lacks it. */
  fun resolveOn(viewClass: Class<*>): Method? {
    try {
      return viewClass.getMethod(methodName, *parameterTypes)
    } catch (e: NoSuchMethodException) {
      return null
    }
  }
}
