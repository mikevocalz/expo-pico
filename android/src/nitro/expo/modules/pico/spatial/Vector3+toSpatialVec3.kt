package expo.modules.pico.spatial

import com.margelo.nitro.expopico.spatial.SpatialVec3
import com.pico.spatial.core.math.Vector3

internal fun Vector3.toSpatialVec3(): SpatialVec3 = SpatialVec3(x.toDouble(), y.toDouble(), z.toDouble())
