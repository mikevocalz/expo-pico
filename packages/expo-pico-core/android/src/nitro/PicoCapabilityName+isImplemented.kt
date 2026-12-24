package com.margelo.nitro.expopico.picocore

/**
 * Whether this release has working code behind the capability.
 *
 * `false` for every capability whose `HybridPicoRuntime` methods reject with
 * NOT_IMPLEMENTED: neither the headset nor a linked SDK can make those calls
 * work, so they must not be reported as available. Move a capability to `true`
 * in the change that wires its runtime methods.
 *
 * Passthrough and controller haptics call the Viro renderer's OpenXR view.
 * Whether the linked renderer build has the call is a separate question,
 * answered by [viroMethod] in the capability snapshot.
 *
 * The OpenXR loader, developer tools and entitlement check are manifest
 * declarations with no runtime method in this package to reject.
 */
internal val PicoCapabilityName.isImplemented: Boolean
  get() = when (this) {
    PicoCapabilityName.PASSTHROUGH,
    PicoCapabilityName.CONTROLLERHAPTICS,
    PicoCapabilityName.HIGHSAMPLINGRATESENSORS,
    PicoCapabilityName.OPENXRLOADER,
    PicoCapabilityName.DEVELOPERTOOLS,
    PicoCapabilityName.ENTITLEMENTCHECK -> true
    PicoCapabilityName.HANDTRACKING,
    PicoCapabilityName.SCENEUNDERSTANDING,
    PicoCapabilityName.EYETRACKING,
    PicoCapabilityName.FACETRACKING,
    PicoCapabilityName.BODYTRACKING,
    PicoCapabilityName.SPATIALAUDIO,
    PicoCapabilityName.FOVEATEDRENDERING,
    PicoCapabilityName.BOUNDARY,
    PicoCapabilityName.SCENEMESH,
    PicoCapabilityName.PICOSENSECONTROLLER,
    PicoCapabilityName.MOTIONTRACKER -> false
  }
