package com.margelo.nitro.expopico.picocore

/**
 * Whether this release has working code behind the capability.
 *
 * `true` for a capability whose every `HybridPicoRuntime` method performs a
 * real call. Passthrough, controller haptics, hand tracking and foveated
 * rendering call the Viro renderer's OpenXR view. Whether the linked renderer
 * build has the call is a separate question, answered by [viroMethod] in the
 * capability snapshot. The sensor list reads Android's SensorManager.
 *
 * The OpenXR loader, developer tools and entitlement check are manifest
 * declarations with no runtime method in this package.
 *
 * `false` for a capability this package has no runtime call for. Its plugin
 * option writes manifest entries only: neither @reactvision/react-viro 3.6.0
 * nor the mikevocalz/virocore fork gives this package a method to call, so it
 * is not reported as available. Move a capability to `true` in the change that
 * adds its runtime methods.
 */
internal val PicoCapabilityName.isImplemented: Boolean
  get() = when (this) {
    PicoCapabilityName.PASSTHROUGH,
    PicoCapabilityName.CONTROLLERHAPTICS,
    PicoCapabilityName.HANDTRACKING,
    PicoCapabilityName.FOVEATEDRENDERING,
    PicoCapabilityName.HIGHSAMPLINGRATESENSORS,
    PicoCapabilityName.OPENXRLOADER,
    PicoCapabilityName.DEVELOPERTOOLS,
    PicoCapabilityName.ENTITLEMENTCHECK -> true
    PicoCapabilityName.SCENEUNDERSTANDING,
    PicoCapabilityName.EYETRACKING,
    PicoCapabilityName.FACETRACKING,
    PicoCapabilityName.BODYTRACKING,
    PicoCapabilityName.SPATIALAUDIO,
    PicoCapabilityName.BOUNDARY,
    PicoCapabilityName.SCENEMESH,
    PicoCapabilityName.PICOSENSECONTROLLER,
    PicoCapabilityName.MOTIONTRACKER -> false
  }
