package com.margelo.nitro.expopico.picocore

/**
 * The `ViroViewOpenXR` method a capability's runtime calls go through, or null
 * for a capability that does not use the Viro view.
 *
 * The capability works only on a renderer build that has this method, so the
 * snapshot reports it as the capability's SDK layer.
 */
internal val PicoCapabilityName.viroMethod: ViroXrMethod?
  get() =
    when (this) {
      PicoCapabilityName.PASSTHROUGH -> ViroXrMethod.SET_PASSTHROUGH_ENABLED
      PicoCapabilityName.CONTROLLERHAPTICS -> ViroXrMethod.TRIGGER_HAPTIC
      PicoCapabilityName.HANDTRACKING -> ViroXrMethod.SET_HAND_TRACKING_ENABLED
      PicoCapabilityName.FOVEATEDRENDERING -> ViroXrMethod.SET_FOVEATION_LEVEL
      else -> null
    }
