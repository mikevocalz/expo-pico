package expo.modules.pico.spatial

import com.margelo.nitro.expopico.spatial.GazePose
import com.pico.spatial.core.math.Vector3
import com.pico.spatial.tracking.eye.EyeTrackingData

/**
 * `direction` is the gaze rotation applied to (0, 0, -1). PICO's eye tracking
 * sample puts its marker at local (0, 0, -0.2) under this rotation and
 * describes it as 0.2 m in front of the gaze, so -Z is forward here even
 * though the SDK's own `Vector3.FORWARD` constant is (0, 0, 1).
 */
internal fun EyeTrackingData.toGazePose(): GazePose =
  GazePose(
    position = eyePose.position.toSpatialVec3(),
    rotation = eyePose.rotation.toSpatialQuat(),
    direction = eyePose.rotation.rotateVector(Vector3(0f, 0f, -1f)).toSpatialVec3(),
    timestamp = timestamp.toDouble(),
  )
