package com.margelo.nitro.expopico.picocore

import java.lang.reflect.Method

/**
 * A public method of Viro's `com.viro.core.ViroViewOpenXR` that this package
 * calls by reflection, with the parameter list it must have.
 *
 * Renderer builds differ. The @reactvision/react-viro 3.5.0 AAR has both
 * passthrough methods and no `triggerHaptic`. The mikevocalz/virocore fork has
 * all three. [resolveOn] answers for one concrete view class, so a build that
 * lacks a method is reported instead of assumed.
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

  /** `triggerHaptic(int hand, float amplitude, float durationSec)` */
  TRIGGER_HAPTIC("triggerHaptic", Integer.TYPE, java.lang.Float.TYPE, java.lang.Float.TYPE);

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
