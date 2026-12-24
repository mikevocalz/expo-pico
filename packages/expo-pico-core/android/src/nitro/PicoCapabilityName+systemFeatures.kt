package com.margelo.nitro.expopico.picocore

/**
 * Device feature names that count as this capability, or an empty list where
 * the capability has no feature to check.
 *
 * The first name is the one the config plugin writes (`PICO_FEATURES` in
 * `plugin/src/constants.ts`); `__tests__/capabilityFeatureNames.test.ts` keeps
 * the two in step. PICO publishes no uses-feature strings for these, so the
 * `picovr.software.*` spelling is accepted where this package has used one.
 */
internal val PicoCapabilityName.systemFeatures: List<String>
  get() = when (this) {
    PicoCapabilityName.HANDTRACKING ->
      listOf("pico.hardware.handtracking", "picovr.software.hand_tracking")
    PicoCapabilityName.PASSTHROUGH ->
      listOf("pico.hardware.passthrough", "picovr.software.seethrough")
    PicoCapabilityName.SCENEUNDERSTANDING ->
      listOf("pico.software.scene", "picovr.software.scene_understanding")
    PicoCapabilityName.EYETRACKING ->
      listOf("pico.hardware.eyetracking", "picovr.software.eye_tracking")
    PicoCapabilityName.FACETRACKING ->
      listOf("pico.hardware.facetracking", "picovr.software.face_tracking")
    PicoCapabilityName.BODYTRACKING ->
      listOf("pico.hardware.bodytracking", "picovr.software.body_tracking")
    PicoCapabilityName.BOUNDARY ->
      listOf("pico.hardware.boundary", "picovr.software.boundary")
    PicoCapabilityName.SCENEMESH ->
      listOf("pico.software.scenemesh", "picovr.software.scene_mesh")
    PicoCapabilityName.PICOSENSECONTROLLER ->
      listOf("pico.hardware.controller", "picovr.software.sense_controller")
    PicoCapabilityName.MOTIONTRACKER ->
      listOf("pico.hardware.motiontracker", "picovr.software.motion_tracker")
    PicoCapabilityName.SPATIALAUDIO -> listOf("pico.hardware.spatialaudio")
    PicoCapabilityName.FOVEATEDRENDERING -> listOf("pico.hardware.foveation")
    PicoCapabilityName.CONTROLLERHAPTICS -> listOf("pico.hardware.controller.haptic")
    PicoCapabilityName.HIGHSAMPLINGRATESENSORS,
    PicoCapabilityName.OPENXRLOADER,
    PicoCapabilityName.DEVELOPERTOOLS,
    PicoCapabilityName.ENTITLEMENTCHECK -> emptyList()
  }
