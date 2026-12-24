package expo.modules.pico.spatial

import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import android.util.Log
import com.margelo.nitro.expopico.spatial.WindowContainerConstraints
import com.margelo.nitro.expopico.spatial.WindowContainerProperties
import com.pico.spatial.core.platform.SpatialBuild
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Owns every PICO Spatial SDK 6 call (SDK container calls go through the Java
 * SpatialContainerCalls shim). HybridPicoSpatial calls in here so its own
 * class never links against SDK classes, which are compileOnly
 * and absent from the APK unless the app sets `enableSpatialSdk: true`.
 *
 * Every SDK touch is wrapped in runCatching, which catches Throwable: on PICO
 * OS 5 the AARs can be on the classpath while the OS 6 framework classes they
 * call (com.spatial.app.*, android.app.SpaceContext) are not, and that fails
 * with NoClassDefFoundError / LinkageError rather than an Exception.
 */
internal object SpatialContainerBridge {
  private const val TAG = "ExpoPicoSpatial"
  private const val CONTAINER_MANAGER_CLASS = "com.pico.spatial.core.container.SpatialContainerManager"
  private const val SPATIAL_BUILD_CLASS = "com.pico.spatial.core.platform.SpatialBuild"

  data class Status(val sdkLinked: Boolean, val spatialPlatform: Boolean, val reason: String?) {
    val ready: Boolean
      get() = sdkLinked && spatialPlatform
  }

  private val reasonLogged = AtomicBoolean(false)

  @Volatile
  var lastError: String? = null
    private set

  /** Platform and classpath can't change while the process runs, so this is computed once. */
  val status: Status by lazy { computeStatus() }

  private fun classOnClasspath(name: String): Boolean =
    runCatching { Class.forName(name, false, SpatialContainerBridge::class.java.classLoader) }.isSuccess

  private fun computeStatus(): Status {
    if (!classOnClasspath(CONTAINER_MANAGER_CLASS) || !classOnClasspath(SPATIAL_BUILD_CLASS)) {
      return Status(
        sdkLinked = false,
        spatialPlatform = false,
        reason = "SPATIAL_SDK_NOT_LINKED: com.pico.spatial.core:core is not in this APK. " +
          "Set enableSpatialSdk: true on the @expo-pico/spatial config plugin and build a pico flavor.",
      )
    }
    val platform = runCatching { SpatialBuild.isSpatialPlatform() }
    val failure = platform.exceptionOrNull()
    if (failure != null) {
      return Status(
        sdkLinked = true,
        spatialPlatform = false,
        reason = "SPATIAL_PLATFORM_CHECK_FAILED: ${failure.javaClass.name}: ${failure.message}",
      )
    }
    if (platform.getOrDefault(false) != true) {
      return Status(
        sdkLinked = true,
        spatialPlatform = false,
        reason = "NOT_SPATIAL_PLATFORM: SpatialBuild.isSpatialPlatform() is false. " +
          "WindowContainers need PICO OS 6.",
      )
    }
    return Status(sdkLinked = true, spatialPlatform = true, reason = null)
  }

  private fun rejectUnlessReady(what: String): Boolean {
    val current = status
    if (current.ready) return false
    if (reasonLogged.compareAndSet(false, true)) {
      Log.w(TAG, "$what rejected: ${current.reason}")
    }
    return true
  }

  /**
   * The `pico.spatial.sdk_version_string` meta-data the core AAR's manifest
   * merges into the app, e.g. "6.3.4". Null when the AAR isn't in the build.
   */
  fun sdkVersion(context: Context): String? {
    val info = context.packageManager.getApplicationInfo(context.packageName, PackageManager.GET_META_DATA)
    return info.metaData?.get("pico.spatial.sdk_version_string")?.toString()
  }

  /** Why SDK calls can't run, as a rejection for [what]; null when they can. */
  fun notReadyError(what: String): Throwable? {
    val current = status
    if (current.ready) return null
    val prefix = if (current.sdkLinked) "NOT_SPATIAL_PLATFORM" else "SDK_NOT_LINKED"
    return IllegalStateException("$prefix: @expo-pico/spatial.$what cannot run here. ${current.reason}")
  }

  fun recordFailure(what: String, error: Throwable) {
    val message = "$what failed: ${error.javaClass.name}: ${error.message}"
    lastError = message
    Log.w(TAG, message, error)
  }

  /**
   * Registers a WindowContainer named [id] hosting [target] with the SDK, if
   * it is not registered yet, and opens it. The SDK call is void, so `true`
   * means it returned without throwing, not that the OS has finished showing
   * the window.
   */
  fun openWindowContainer(
    context: Context,
    id: String,
    target: Class<out Activity>,
    tag: String?,
  ): Boolean {
    if (rejectUnlessReady("openWindowContainer")) return false
    val result = runCatching { SpatialContainerCalls.openWindowContainer(context, id, target, tag) }
    result.exceptionOrNull()?.let { recordFailure("openWindowContainer('$id')", it) }
    return result.isSuccess
  }

  fun closeWindowContainer(id: String, tag: String?): Boolean {
    if (rejectUnlessReady("closeWindowContainer")) return false
    val result = runCatching { SpatialContainerCalls.closeWindowContainer(id, tag) }
    result.exceptionOrNull()?.let { recordFailure("closeWindowContainer('$id')", it) }
    return result.isSuccess
  }

  /**
   * `SpatialContainerManager.getWindowContainerSystemConstraints` for the
   * WindowContainer hosting [activity], in dp. Null when the SDK can't be
   * asked, holds no container for the activity, or the read throws.
   */
  fun windowContainerConstraints(activity: Activity): WindowContainerConstraints? {
    if (!status.ready) return null
    try {
      val limits = SpatialContainerCalls.windowContainerSystemConstraints(activity)
      return WindowContainerConstraints(
        minWidthDp = limits[0].toDouble(),
        maxWidthDp = limits[1].toDouble(),
        minHeightDp = limits[2].toDouble(),
        maxHeightDp = limits[3].toDouble(),
      )
    } catch (error: Throwable) {
      recordFailure("getWindowContainerSystemConstraints", error)
      return null
    }
  }

  /**
   * Resizes, minimizes or restores the WindowContainer hosting [activity].
   * Returns null on success, otherwise the reason. [inSharedSpace] is read by
   * the caller because the SDK only minimizes or restores in Full Space.
   */
  fun setWindowContainerProperties(
    activity: Activity,
    props: WindowContainerProperties,
    inSharedSpace: Boolean,
  ): Throwable? {
    notReadyError("setWindowContainerProperties")?.let { return it }
    val width = props.widthDp
    val height = props.heightDp
    val minimized = props.minimized
    if ((width == null) != (height == null)) {
      return IllegalArgumentException("INVALID_ARGUMENT: widthDp and heightDp have to be set together.")
    }
    if (minimized != null && inSharedSpace) {
      return IllegalStateException(
        "NOT_IN_FULL_SPACE: the SDK minimizes or restores a WindowContainer only while the app is in Full Space."
      )
    }
    try {
      if (width != null && height != null) {
        SpatialContainerCalls.resizeWindowContainer(activity, width.toInt(), height.toInt())
      }
      if (minimized != null && !SpatialContainerCalls.setWindowContainerMinimized(activity, minimized)) {
        val call = if (minimized) "minimizeWindowContainerById" else "restoreWindowContainerById"
        return IllegalStateException("NOT_FOUND: SpatialContainerManager.$call returned false; see logcat.")
      }
      return null
    } catch (error: IllegalStateException) {
      // retrieveSpatialContainer throws this when the SDK holds no container
      // for the activity.
      recordFailure("setWindowContainerProperties", error)
      return IllegalStateException("NOT_FOUND: ${error.message}", error)
    } catch (error: Throwable) {
      recordFailure("setWindowContainerProperties", error)
      return IllegalStateException("UNKNOWN: ${error.javaClass.name}: ${error.message}", error)
    }
  }
}
