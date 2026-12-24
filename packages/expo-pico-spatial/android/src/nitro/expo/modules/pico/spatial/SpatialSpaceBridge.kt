package expo.modules.pico.spatial

import android.app.Activity
import android.content.Context
import android.util.Log
import com.margelo.nitro.expopico.spatial.PicoSpaceState
import java.util.concurrent.atomic.AtomicReference

/**
 * Space state: the live read, the Full Space request and exit, and the
 * listeners. HybridPicoSpatial calls in here so its own class never links
 * against SDK classes; see SpatialContainerBridge for why every SDK touch
 * catches Throwable.
 *
 * Full Space is entered by opening a Stage. This module registers one Stage,
 * [STAGE_NAME], hosting the activity that made the request. The Stage only
 * moves the app into Full Space so tracking data flows; Viro and OpenXR stay
 * the renderer and the immersive path.
 *
 * PICO Spatial SDK 6.3.4 has no space-state callback. Listeners are driven by
 * the `SpatialContainerStateObservable` of the Stage opened here and by the
 * results of [requestFullSpace] and [exitFullSpace]: each one re-reads the
 * state and notifies when it differs from the last value delivered. A change
 * caused by anything else is visible to [spaceState] and not to listeners.
 */
internal object SpatialSpaceBridge {
  private const val TAG = "ExpoPicoSpatial"
  private const val STAGE_NAME = "expo-pico-full-space"

  @Volatile
  private var listeners: Map<Double, (PicoSpaceState) -> Unit> = emptyMap()

  private var lastDelivered: PicoSpaceState = PicoSpaceState.UNKNOWN

  // The request whose result is still owed. The SDK reports a result only
  // when its framework call returns, so a request can stay here until the
  // next one replaces it.
  private val pending = AtomicReference<((Throwable?) -> Unit)?>(null)

  /** `ContextExt.getSelfSpaceState`. UNKNOWN when the SDK can't be asked or the read throws. */
  fun spaceState(context: Context): PicoSpaceState {
    if (!SpatialContainerBridge.status.ready) return PicoSpaceState.UNKNOWN
    try {
      return PicoSpaceState.fromSdkSpaceStateName(SpatialContainerCalls.selfSpaceStateName(context))
    } catch (error: Throwable) {
      SpatialContainerBridge.recordFailure("getSpaceState", error)
      return PicoSpaceState.UNKNOWN
    }
  }

  /**
   * Opens this module's Stage and calls [complete] once with null when the OS
   * allowed it, or with the reason it did not. Completes at once when the app
   * is in Full Space already. A request still waiting when another arrives is
   * completed with CANCELLED.
   */
  fun requestFullSpace(activity: Activity, complete: (Throwable?) -> Unit) {
    SpatialContainerBridge.notReadyError("requestFullSpace")?.let {
      complete(it)
      return
    }
    val context = activity.applicationContext
    if (spaceState(context) == PicoSpaceState.FULL_SPACE) {
      complete(null)
      return
    }
    pending.getAndSet(complete)?.invoke(
      IllegalStateException("CANCELLED: a newer requestFullSpace call replaced this one before the OS answered.")
    )
    val settle = { failure: Throwable? ->
      if (pending.compareAndSet(complete, null)) complete(failure)
      notifyIfChanged(context)
    }
    try {
      SpatialContainerCalls.openStage(
        activity,
        STAGE_NAME,
        activity.javaClass,
        { notifyIfChanged(context) },
        object : SpatialContainerCalls.StageOpenListener {
          override fun onAllowed() = settle(null)

          override fun onNotAllowed() = settle(
            IllegalStateException("PERMISSION_DENIED: the OS answered OpenResult.NotAllowed to the Stage request.")
          )

          override fun onFailure(resultCode: Int, error: Throwable?) = settle(
            IllegalStateException(
              "UNKNOWN: the OS answered OpenResult.Failure, result code $resultCode" +
                (error?.let { ": ${it.javaClass.name}: ${it.message}" } ?: "."),
              error,
            )
          )
        },
      )
    } catch (error: Throwable) {
      SpatialContainerBridge.recordFailure("requestFullSpace", error)
      settle(IllegalStateException("UNKNOWN: ${error.javaClass.name}: ${error.message}", error))
    }
  }

  /** Completes the request still waiting, if any, with CANCELLED. */
  fun cancelPendingRequest(why: String) {
    pending.getAndSet(null)?.invoke(IllegalStateException("CANCELLED: $why"))
  }

  /**
   * Closes this module's Stage. Returns null on success or when the app is in
   * Shared Space already, otherwise the reason.
   */
  fun exitFullSpace(context: Context): Throwable? {
    SpatialContainerBridge.notReadyError("exitFullSpace")?.let { return it }
    if (spaceState(context) == PicoSpaceState.SHARED_SPACE) return null
    val closed = try {
      SpatialContainerCalls.closeStage(STAGE_NAME)
    } catch (error: Throwable) {
      SpatialContainerBridge.recordFailure("exitFullSpace", error)
      return IllegalStateException("UNKNOWN: ${error.javaClass.name}: ${error.message}", error)
    }
    notifyIfChanged(context)
    if (closed) return null
    return IllegalStateException(
      "UNKNOWN: SpatialContainerApis.closeSpatialContainer returned false for the Stage " +
        "requestFullSpace opens. A Full Space entered another way is left by whatever entered it."
    )
  }

  /** Registers [listener] under [id]. Does nothing while the SDK can't be asked. */
  @Synchronized
  fun addListener(id: Double, context: Context, listener: (PicoSpaceState) -> Unit) {
    val status = SpatialContainerBridge.status
    if (!status.ready) {
      Log.w(TAG, "addSpaceStateListener registered no listener: ${status.reason}")
      return
    }
    if (listeners.isEmpty()) lastDelivered = spaceState(context)
    listeners = listeners + (id to listener)
  }

  @Synchronized
  fun removeListener(id: Double) {
    listeners = listeners - id
  }

  // Runs on whichever thread the SDK reports on. The lock covers only the
  // comparison, so no listener is called while it is held.
  private fun notifyIfChanged(context: Context) {
    val current = listeners.values
    if (current.isEmpty()) return
    val state = spaceState(context)
    if (!markDelivered(state)) return
    current.forEach { listener ->
      runCatching { listener(state) }.onFailure { SpatialContainerBridge.recordFailure("space state listener", it) }
    }
  }

  @Synchronized
  private fun markDelivered(state: PicoSpaceState): Boolean {
    if (state == lastDelivered) return false
    lastDelivered = state
    return true
  }
}
