package expo.modules.pico.spatial

import com.margelo.nitro.expopico.spatial.SpatialQuat
import com.pico.spatial.core.math.Quat

internal fun Quat.toSpatialQuat(): SpatialQuat =
  SpatialQuat(x.toDouble(), y.toDouble(), z.toDouble(), w.toDouble())
