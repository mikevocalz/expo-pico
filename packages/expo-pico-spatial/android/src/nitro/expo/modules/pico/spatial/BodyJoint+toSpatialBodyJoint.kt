package expo.modules.pico.spatial

import com.margelo.nitro.expopico.spatial.SpatialBodyJoint
import com.pico.spatial.tracking.body.BodyJoint

internal fun BodyJoint.toSpatialBodyJoint(): SpatialBodyJoint =
  SpatialBodyJoint(
    name = index.toBodyJointName(),
    position = position.toSpatialVec3(),
    rotation = rotation.toSpatialQuat(),
  )
