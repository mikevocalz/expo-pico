package expo.modules.pico.spatial

import com.pico.spatial.tracking.DataProvider
import com.margelo.nitro.expopico.spatial.TrackingSupportState

/**
 * One PICO Spatial SDK tracking provider and the listeners fed from it. The
 * provider runs while at least one listener is registered.
 *
 * [add] and [remove] are synchronized because Nitro lets more than one JS
 * runtime call the same HybridObject, and two unsynchronized calls could lose
 * a listener or start the provider twice. The SDK delivers frames on its own
 * thread; that path reads the [listeners] snapshot and takes no lock, so
 * [dispatch] never runs under one. A listener removed while a frame is being
 * delivered may still receive that frame.
 */
internal class TrackingStream<Data : Any, Listener : Any>(
  private val what: String,
  private val provider: DataProvider<Data>,
  private val onFailure: (what: String, error: Throwable) -> Unit,
  private val dispatch: (data: Data, listeners: Collection<Listener>) -> Unit,
) {
  @Volatile
  private var listeners: Map<Double, Listener> = emptyMap()

  @Volatile
  private var running = false

  private val frames = object : DataProvider.DataListener<Data> {
    override fun onProvideData(data: Data) {
      val current = listeners.values
      if (current.isEmpty()) return
      runCatching { dispatch(data, current) }.onFailure { onFailure("$what frame", it) }
    }
  }

  val supportState: TrackingSupportState
    get() {
      try {
        return provider.supportState.toTrackingSupportState()
      } catch (error: Throwable) {
        onFailure("$what supportState", error)
        return TrackingSupportState.UNKNOWN
      }
    }

  /** The provider's latest frame, or null while it is stopped or the read throws. */
  val latestData: Data?
    get() {
      if (!running) return null
      try {
        return provider.latestData
      } catch (error: Throwable) {
        onFailure("$what latestData", error)
        return null
      }
    }

  @Synchronized
  fun add(id: Double, listener: Listener) {
    listeners = listeners + (id to listener)
    if (!running) start()
  }

  @Synchronized
  fun remove(id: Double) {
    if (id !in listeners) return
    listeners = listeners - id
    if (listeners.isEmpty() && running) stop()
  }

  // start() returns PENDING while the data is unavailable (no permission, not
  // in Full Space) and the SDK moves to STARTED by itself once it is, so both
  // results leave the provider running.
  private fun start() {
    try {
      provider.addListener(frames)
      provider.start()
      running = true
    } catch (error: Throwable) {
      onFailure("$what start", error)
      // Leave nothing registered, so the next add() does not register twice.
      runCatching { provider.removeListener(frames) }
    }
  }

  private fun stop() {
    running = false
    try {
      provider.stop()
      provider.removeListener(frames)
    } catch (error: Throwable) {
      onFailure("$what stop", error)
    }
  }
}
