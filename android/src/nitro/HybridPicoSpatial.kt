package com.margelo.nitro.expopico.spatial

import android.util.Log
import com.margelo.nitro.NitroModules
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.Promise
import com.margelo.nitro.core.callAndForget
import expo.modules.pico.spatial.BuildConfig
import expo.modules.pico.spatial.SpatialContainerBridge
import expo.modules.pico.spatial.SpatialSpaceBridge
import expo.modules.pico.spatial.SpatialTrackingBridge
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicLong

/**
 * `PicoSpatial` over PICO Spatial SDK 6.3.4.
 *
 * Containers and window properties go through SpatialContainerBridge, space
 * state through SpatialSpaceBridge, eye gaze and body tracking through
 * SpatialTrackingBridge. This class links no SDK class itself, so it loads
 * on builds without the AARs. Nothing here has run on a headset or emulator.
 */
class HybridPicoSpatial : HybridPicoSpatialSpec() {

  private val spatialSdkLinked: Boolean
    get() = bridgeStatus().sdkLinked

  /** The container mode the app was built with, from the @expo-pico/core plugin. */
  override val containerType: PicoContainerType
    get() = when (BuildConfig.PICO_CONTAINER_MODE) {
      "window" -> PicoContainerType.WINDOW_CONTAINER
      "stage" -> PicoContainerType.STAGE
      else -> PicoContainerType.NONE
    }

  override val spatialSdkVersion: String? by lazy {
    val context = NitroModules.applicationContext
    if (context == null || !spatialSdkLinked) null
    else guardBridge("spatialSdkVersion", null) { SpatialContainerBridge.sdkVersion(context) }
  }

  override val capabilities: SpatialCapabilities
    get() {
      val status = bridgeStatus()
      return SpatialCapabilities(spatialSdkAvailable = status.sdkLinked, spaceStates = status.ready)
    }

  override fun getSpaceState(): PicoSpaceState {
    val context = NitroModules.applicationContext ?: return PicoSpaceState.UNKNOWN
    return guardBridge("getSpaceState", PicoSpaceState.UNKNOWN) { SpatialSpaceBridge.spaceState(context) }
  }

  override fun addSpaceStateListener(listener: Callback<(state: PicoSpaceState) -> Unit>): Double {
    val id = nextListenerId()
    val context = NitroModules.applicationContext ?: return id
    guardBridge("addSpaceStateListener", Unit) {
      SpatialSpaceBridge.addListener(id, context) { state -> listener.callAndForget(state) }
    }
    return id
  }

  // A manual Promise: the result arrives on the SDK's open-result callback.
  override fun requestFullSpace(): Promise<Unit> {
    val activity = NitroModules.applicationContext?.currentActivity
      ?: return Promise.rejected(noActivity("requestFullSpace"))
    val promise = Promise<Unit>()
    try {
      SpatialSpaceBridge.requestFullSpace(activity, this) { failure ->
        if (failure == null) promise.resolve(Unit) else promise.reject(failure)
      }
    } catch (error: Throwable) {
      return Promise.rejected(bridgeUnavailable("requestFullSpace", error))
    }
    return promise
  }

  override fun exitFullSpace(): Promise<Unit> {
    val context = NitroModules.applicationContext
      ?: return Promise.rejected(IllegalStateException("NO_CONTEXT: @expo-pico/spatial.exitFullSpace has no application context."))
    val failure = try {
      SpatialSpaceBridge.exitFullSpace(context)
    } catch (error: Throwable) {
      bridgeUnavailable("exitFullSpace", error)
    }
    return if (failure == null) Promise.resolved(Unit) else Promise.rejected(failure)
  }

  override fun getWindowContainerConstraints(): WindowContainerConstraints? {
    val activity = NitroModules.applicationContext?.currentActivity ?: return null
    return guardBridge("getWindowContainerConstraints", null) {
      SpatialContainerBridge.windowContainerConstraints(activity)
    }
  }

  override fun setWindowContainerProperties(props: WindowContainerProperties): Promise<Unit> {
    val activity = NitroModules.applicationContext?.currentActivity
      ?: return Promise.rejected(noActivity("setWindowContainerProperties"))
    val failure = try {
      // UNKNOWN is left to the SDK, which answers false when no Stage is open.
      val inSharedSpace = props.minimized != null &&
        SpatialSpaceBridge.spaceState(activity) == PicoSpaceState.SHARED_SPACE
      SpatialContainerBridge.setWindowContainerProperties(activity, props, inSharedSpace)
    } catch (error: Throwable) {
      bridgeUnavailable("setWindowContainerProperties", error)
    }
    return if (failure == null) Promise.resolved(Unit) else Promise.rejected(failure)
  }

  override fun getEyeGazeSupportState(): TrackingSupportState =
    guardTracking("getEyeGazeSupportState", TrackingSupportState.UNKNOWN) {
      SpatialTrackingBridge.eyeGazeSupportState
    }

  override fun getBodyTrackingSupportState(): TrackingSupportState =
    guardTracking("getBodyTrackingSupportState", TrackingSupportState.UNKNOWN) {
      SpatialTrackingBridge.bodyTrackingSupportState
    }

  /**
   * Which SDK classes are linked, keyed by a stable name.
   *
   * Diagnostic classpath information only. A present class does not mean
   * expo-pico has implemented the corresponding native API.
   */
  override fun getSpatialSdkProbe(): Map<String, Boolean> =
    SDK_PROBES.mapValues { (_, className) -> classPresent(className) }

  /**
   * Whether the WindowContainer bridge can run here. `sdkLinked` is classpath
   * presence; `spatialPlatform` is SpatialBuild.isSpatialPlatform() at
   * runtime. Both must be true before open/closeWindowContainer do anything.
   */
  override fun getLayoutBridgeStatus(): SpatialLayoutBridgeStatus {
    val status = bridgeStatus()
    return SpatialLayoutBridgeStatus(
      sdkLinked = status.sdkLinked,
      spatialPlatform = status.spatialPlatform,
      reason = status.reason,
      lastError = runCatching { SpatialContainerBridge.lastError }.getOrNull(),
    )
  }

  /**
   * Registers and opens a PICO OS 6 WindowContainer hosting the current
   * activity's class.
   * Returns false, never throws, when the SDK isn't linked, the device isn't
   * a spatial platform, there is no activity, or the SDK call throws.
   */
  override fun openWindowContainer(id: String, tag: String?): Boolean {
    val activity = NitroModules.applicationContext?.currentActivity
    if (activity == null) {
      Log.w(TAG, "openWindowContainer('$id') rejected: no current activity")
      return false
    }
    return guardBridge("openWindowContainer", false) {
      SpatialContainerBridge.openWindowContainer(activity, id, activity.javaClass, tag)
    }
  }

  override fun closeWindowContainer(id: String, tag: String?): Boolean =
    guardBridge("closeWindowContainer", false) { SpatialContainerBridge.closeWindowContainer(id, tag) }

  // SpatialContainerBridge links against SDK classes. Loading it on a build
  // without them should only fail inside its own methods, but this keeps a
  // verifier or linkage surprise from ever reaching JS as a crash.
  private fun bridgeStatus(): SpatialContainerBridge.Status =
    runCatching { SpatialContainerBridge.status }.getOrElse {
      SpatialContainerBridge.Status(
        sdkLinked = false,
        spatialPlatform = false,
        reason = "SPATIAL_BRIDGE_UNAVAILABLE: ${it.javaClass.name}: ${it.message}",
      )
    }

  private inline fun <T> guardBridge(what: String, fallback: T, call: () -> T): T =
    runCatching(call).getOrElse {
      Log.w(TAG, "$what failed: ${it.javaClass.name}: ${it.message}", it)
      fallback
    }

  private fun noActivity(what: String): Throwable =
    IllegalStateException("NO_ACTIVITY: @expo-pico/spatial.$what needs a foreground activity.")

  // A bridge object that failed to load: the SDK classes it links are missing
  // or don't match this OS.
  private fun bridgeUnavailable(what: String, error: Throwable): Throwable {
    Log.w(TAG, "$what failed: ${error.javaClass.name}: ${error.message}", error)
    return IllegalStateException(
      "SDK_NOT_LINKED: @expo-pico/spatial.$what could not load its SDK bridge: ${error.javaClass.name}: ${error.message}",
      error,
    )
  }

  // Same reason as bridgeStatus(): SpatialTrackingBridge links against the
  // tracking classes, so a linkage failure must stay on this side of JS.
  private inline fun <T> guardTracking(what: String, fallback: T, call: () -> T): T =
    runCatching(call).getOrElse {
      Log.w(TAG, "$what failed: ${it.javaClass.name}: ${it.message}", it)
      fallback
    }

  /**
   * The eye provider's latest frame, or null before the first one. Rejects
   * with the support state's name when the SDK reports anything but SUPPORTED.
   */
  override fun getGazeSnapshot(): Promise<GazePose?> {
    val state = getEyeGazeSupportState()
    if (state != TrackingSupportState.SUPPORTED) {
      return Promise.rejected(
        IllegalStateException(
          "${state.name}: @expo-pico/spatial.getGazeSnapshot needs eye tracking to be supported; " +
            "EyeTrackingProvider reports ${state.name}."
        )
      )
    }
    return Promise.resolved(guardTracking("getGazeSnapshot", null) { SpatialTrackingBridge.latestGaze })
  }

  // Gaze and body listeners are held by SpatialTrackingBridge, which starts
  // the provider on the first one and stops it when the last is removed.
  override fun addGazeListener(listener: Callback<(gaze: GazePose) -> Unit>): Double {
    val id = nextListenerId()
    guardTracking("addGazeListener", Unit) {
      SpatialTrackingBridge.addGazeListener(id) { gaze -> listener.callAndForget(gaze) }
    }
    return id
  }

  override fun addBodyListener(
    listener: Callback<(joints: Array<SpatialBodyJoint>, timestamp: Double) -> Unit>
  ): Double {
    val id = nextListenerId()
    guardTracking("addBodyListener", Unit) {
      SpatialTrackingBridge.addBodyListener(id) { joints, timestamp -> listener.callAndForget(joints, timestamp) }
    }
    return id
  }

  override fun removeListener(id: Double) {
    if (!listenerIds.remove(id)) return
    guardBridge("removeListener", Unit) { SpatialSpaceBridge.removeListener(id) }
    guardTracking("removeListener", Unit) { SpatialTrackingBridge.removeListener(id) }
  }

  // The bridges outlive this object. Without this, a JS reload would leave
  // the old runtime's callbacks registered, the providers running, and a
  // requestFullSpace promise of the old runtime waiting.
  override fun dispose() {
    val ids = listenerIds.toList()
    listenerIds.clear()
    guardBridge("dispose", Unit) {
      ids.forEach { SpatialSpaceBridge.removeListener(it) }
      SpatialSpaceBridge.cancelPendingRequest(this, "the JS runtime that made the request was torn down.")
    }
    guardTracking("dispose", Unit) { ids.forEach { SpatialTrackingBridge.removeListener(it) } }
    super.dispose()
  }

  private val listenerIds: MutableSet<Double> = ConcurrentHashMap.newKeySet()

  private fun nextListenerId(): Double {
    val id = listenerCounter.incrementAndGet().toDouble()
    listenerIds.add(id)
    return id
  }

  // initialize = false: this answers "is the class in the APK", and running a
  // Spatial SDK static initializer on PICO OS 5 can itself throw.
  private fun classPresent(className: String): Boolean =
    runCatching { Class.forName(className, false, HybridPicoSpatial::class.java.classLoader) }
      .isSuccess

  // Nitro V1: the spec bridge reads this Companion (backs JS `new PicoSpatial()`).
  companion object : HybridPicoSpatialSpec.Companion {
    override fun constructor(): HybridPicoSpatial = HybridPicoSpatial()

    private const val TAG = "ExpoPicoSpatial"

    // One sequence for every listener kind and every instance, because the
    // bridges are process-wide: an id names one listener.
    private val listenerCounter = AtomicLong(0)
    const val SPATIAL_SDK_CLASS = "com.picovr.spatial.SpatialAnchorManager"
    const val PXR_PLUGIN_CLASS = "com.picovr.picovrlib.PXR_Plugin"

    val SDK_PROBES = mapOf(
      // Classpath probe for the pre-OS 6 SDK. This package has no anchor API.
      "legacySpatialAnchors" to SPATIAL_SDK_CLASS,

      // Public PICO Spatial SDK 6.x runtime probes. Class presence does not
      // mean the layout bridge is usable; JS reads getLayoutBridgeStatus()
      // for that, so apps never confuse the two.
      "spatialUiScope" to "com.pico.spatial.ui.foundation.dsl.SpatialAppScope",
      "attachmentPanel" to "com.pico.spatial.core.ecs.AttachmentPanelComponent",
      "spatialNavigator" to "com.pico.spatial.ui.platform.containers.SpatialNavigator",

      "pxrPlugin" to PXR_PLUGIN_CLASS,
      "sceneUnderstanding" to "com.picovr.picovrlib.PXR_MixedReality",
      "eyeTracking" to "com.picovr.picovrlib.PXR_EyeTracking",
    )
  }
}
