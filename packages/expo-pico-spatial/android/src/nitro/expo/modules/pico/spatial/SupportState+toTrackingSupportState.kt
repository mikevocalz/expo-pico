package expo.modules.pico.spatial

import com.margelo.nitro.expopico.spatial.TrackingSupportState
import com.pico.spatial.tracking.DataProvider

internal fun DataProvider.SupportState.toTrackingSupportState(): TrackingSupportState =
  when (this) {
    DataProvider.SupportState.SUPPORTED -> TrackingSupportState.SUPPORTED
    DataProvider.SupportState.DEVICE_NOT_SUPPORTED -> TrackingSupportState.DEVICE_NOT_SUPPORTED
    DataProvider.SupportState.NOT_IN_FULL_SPACE -> TrackingSupportState.NOT_IN_FULL_SPACE
    DataProvider.SupportState.WITHOUT_PERMISSION -> TrackingSupportState.WITHOUT_PERMISSION
    else -> TrackingSupportState.UNKNOWN
  }
