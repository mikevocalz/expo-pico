package expo.modules.pico.spatial

import android.util.Log
import com.margelo.nitro.expopico.spatial.GazePose
import com.margelo.nitro.expopico.spatial.SpatialBodyJoint
import com.margelo.nitro.expopico.spatial.TrackingSupportState
import com.pico.spatial.tracking.body.BodyTrackingData
import com.pico.spatial.tracking.body.BodyTrackingProvider
import com.pico.spatial.tracking.eye.EyeTrackingData
import com.pico.spatial.tracking.eye.EyeTrackingProvider

/**
 * Owns every call into `com.pico.spatial.tracking:tracking` and the gaze and
 * body listeners. HybridPicoSpatial calls in here so its own class never
 * links against the tracking classes, which are compileOnly and absent from
 * the APK unless the app sets `enableSpatialSdk: true`.
 *
 * The providers delegate to PICO OS 6 framework classes that ship in no AAR,
 * so nothing here is touched until the tracking classes are on the classpath
 * and SpatialBuild.isSpatialPlatform() is true. Every SDK touch after that
 * catches Throwable, for the reason given on SpatialContainerBridge.
 */
internal object SpatialTrackingBridge {
  private const val TAG = "ExpoPicoSpatial"
  private const val EYE_PROVIDER_CLASS = "com.pico.spatial.tracking.eye.EyeTrackingProvider"
  private const val BODY_PROVIDER_CLASS = "com.pico.spatial.tracking.body.BodyTrackingProvider"

  @Volatile
  var lastError: String? = null
    private set

  /** Why the providers can't be asked; null when they can. Fixed for the life of the process. */
  private val blocked: TrackingSupportState? by lazy {
    val container = SpatialContainerBridge.status
    when {
      !container.sdkLinked -> TrackingSupportState.SDK_NOT_LINKED
      !classOnClasspath(EYE_PROVIDER_CLASS) -> TrackingSupportState.SDK_NOT_LINKED
      !classOnClasspath(BODY_PROVIDER_CLASS) -> TrackingSupportState.SDK_NOT_LINKED
      !container.spatialPlatform -> TrackingSupportState.NOT_SPATIAL_PLATFORM
      else -> null
    }
  }

  private val eye: TrackingStream<EyeTrackingData, (GazePose) -> Unit>? by lazy {
    createStream("eye tracking") {
      TrackingStream("eye tracking", EyeTrackingProvider(), ::recordFailure) { data, listeners ->
        val gaze = data.toGazePose()
        listeners.forEach { it(gaze) }
      }
    }
  }

  // Started with the provider's plain start(), not start(BodyTrackingStartInfo):
  // asking for Motion Tracker calibration is the app's decision, not a side
  // effect of subscribing.
  private val body: TrackingStream<BodyTrackingData, (Array<SpatialBodyJoint>, Double) -> Unit>? by lazy {
    createStream("body tracking") {
      TrackingStream("body tracking", BodyTrackingProvider, ::recordFailure) { data, listeners ->
        val joints = data.bodyPose.bodyJoints.map { it.toSpatialBodyJoint() }.toTypedArray()
        val timestamp = data.timestamp.toDouble()
        listeners.forEach { it(joints, timestamp) }
      }
    }
  }

  val eyeGazeSupportState: TrackingSupportState
    get() = blocked ?: eye?.supportState ?: TrackingSupportState.UNKNOWN

  val bodyTrackingSupportState: TrackingSupportState
    get() = blocked ?: body?.supportState ?: TrackingSupportState.UNKNOWN

  /**
   * The eye provider's latest frame. Null while no gaze listener is
   * registered, because the provider only runs while one is, and until the
   * first frame arrives: the provider's initial value has timestamp 0.
   */
  val latestGaze: GazePose?
    get() {
      if (blocked != null) return null
      val data = eye?.latestData ?: return null
      if (data.timestamp == 0L) return null
      try {
        return data.toGazePose()
      } catch (error: Throwable) {
        recordFailure("eye tracking latestData", error)
        return null
      }
    }

  /** Registers [listener] under [id]. Does nothing while the providers can't be asked. */
  fun addGazeListener(id: Double, listener: (GazePose) -> Unit) {
    if (rejectIfBlocked("addGazeListener")) return
    eye?.add(id, listener)
  }

  fun addBodyListener(id: Double, listener: (Array<SpatialBodyJoint>, Double) -> Unit) {
    if (rejectIfBlocked("addBodyListener")) return
    body?.add(id, listener)
  }

  /** Stops delivery to [id], whichever stream holds it. Unknown ids are ignored. */
  fun removeListener(id: Double) {
    if (blocked != null) return
    eye?.remove(id)
    body?.remove(id)
  }

  private fun rejectIfBlocked(what: String): Boolean {
    val reason = blocked ?: return false
    Log.w(TAG, "$what registered no listener: tracking is $reason")
    return true
  }

  private fun <Stream : Any> createStream(what: String, create: () -> Stream): Stream? {
    try {
      return create()
    } catch (error: Throwable) {
      recordFailure("$what provider", error)
      return null
    }
  }

  private fun recordFailure(what: String, error: Throwable) {
    val message = "$what failed: ${error.javaClass.name}: ${error.message}"
    lastError = message
    Log.w(TAG, message, error)
  }

  private fun classOnClasspath(name: String): Boolean =
    runCatching { Class.forName(name, false, SpatialTrackingBridge::class.java.classLoader) }.isSuccess
}
