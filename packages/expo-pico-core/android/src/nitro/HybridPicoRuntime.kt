package com.margelo.nitro.expopico.picocore

import android.content.Context
import android.hardware.Sensor
import android.hardware.SensorManager
import android.view.View
import com.margelo.nitro.core.Promise
import expo.modules.pico.BuildConfig
import expo.modules.pico.PicoEskiuBridge
import java.lang.ref.WeakReference

/**
 * `PicoRuntime`: Android sensor data, Eskiu icon meshes and the XR calls the
 * Viro renderer has.
 *
 * SensorManager and PicoEskiuBridge back the sensor and icon methods.
 * Passthrough, hand tracking, foveation and controller haptics call the
 * immersive activity's Viro view through [ViroXrSession]. Each of those methods
 * crosses to the UI thread once and does its view work there.
 *
 * Every method here performs a real call. An XR feature with no method on the
 * view in @reactvision/react-viro 3.6.0 or the mikevocalz/virocore fork has no
 * member in this class.
 */
class HybridPicoRuntime : HybridPicoRuntimeSpec() {

  override val hapticsAvailable: Boolean
    get() = ViroXrSession.canCall(ViroXrMethod.TRIGGER_HAPTIC)

  override val passthroughAvailable: Boolean
    get() = ViroXrSession.canCall(ViroXrMethod.SET_PASSTHROUGH_ENABLED)

  /**
   * High-rate motion sensors, read from Android directly.
   *
   * `minDelay` is microseconds between samples, so the maximum rate is its
   * reciprocal. A sensor reporting `minDelay == 0` is on-change rather
   * than continuous and has no meaningful maximum, which is why it is
   * filtered out rather than reported as infinitely fast.
   */
  override fun getHighRateSensors(): Promise<Array<PicoHighRateSensor>> {
    val context = PicoDevice.context() ?: return Promise.resolved(emptyArray())
    return Promise.parallel {
      val manager = context.getSystemService(Context.SENSOR_SERVICE) as? SensorManager
        ?: return@parallel emptyArray()
      SENSOR_TYPES.flatMap { (androidType, picoType) ->
        manager.getSensorList(androidType).mapNotNull { sensor ->
          val minDelay = sensor.minDelay
          if (minDelay <= 0) return@mapNotNull null
          PicoHighRateSensor(
            type = picoType,
            vendor = sensor.vendor,
            name = sensor.name,
            maxHz = 1_000_000.0 / minDelay,
            minDelayMicros = minDelay.toDouble(),
          )
        }
      }.toTypedArray()
    }
  }

  // --- Display -------------------------------------------------------

  /**
   * The rates the app declared; this is not a live headset query.
   *
   * These come from the plugin's `refreshRates` option, so they are what
   * the manifest advertises rather than what the headset currently offers.
   * Returning them is more useful than null — an app can still pick from
   * its own declared set — and the distinction is documented on the
   * TypeScript side.
   */
  override fun getSupportedRefreshRates(): Promise<DoubleArray?> {
    val declared = PicoDevice.splitList(BuildConfig.PICO_REFRESH_RATES)
      .mapNotNull { it.toDoubleOrNull() }
    return Promise.resolved(declared.takeIf { it.isNotEmpty() }?.toDoubleArray())
  }

  /**
   * The fork's `setFoveationLevel(int level, boolean dynamic)`. The renderer
   * keeps a level set before the OpenXR session starts and applies it then, and
   * does nothing on a headset without XR_FB_foveation.
   */
  override fun setFoveationLevel(level: PicoFoveationLevel): Promise<Boolean> =
    Promise.onUiThread {
      val foveation = level.viroFoveation
      ViroXrSession.current(ViroXrMethod.SET_FOVEATION_LEVEL)
        .call(ViroXrMethod.SET_FOVEATION_LEVEL, foveation.level, foveation.dynamic)
      true
    }

  // --- Passthrough ---------------------------------------------------

  override fun setPassthroughEnabled(enabled: Boolean): Promise<Boolean> =
    Promise.onUiThread {
      requestPassthrough(ViroXrSession.current(ViroXrMethod.SET_PASSTHROUGH_ENABLED), enabled)
      true
    }

  /**
   * The renderer has no getter for passthrough, so this is the value this
   * object last passed to the view that is live now, and null when it has
   * passed none.
   */
  override fun isPassthroughActive(): Promise<Boolean?> =
    Promise.onUiThread {
      val session = ViroXrSession.current(ViroXrMethod.SET_PASSTHROUGH_ENABLED)
      if (passthroughView.get() === session.view) passthroughRequested else null
    }

  /**
   * [level] becomes the opacity of `setPassthroughStyle`, which the renderer
   * writes to `XrPassthroughStyleFB.textureOpacityFactor`. The edge colour is
   * sent with alpha 0, the renderer's value for no edge highlight.
   */
  override fun setPassthroughLevel(enabled: Boolean, level: Double): Promise<Unit> {
    val opacity = PicoEskiuBridge.normalizePassthroughLevel(level).toFloat()
    return Promise.onUiThread {
      val session = ViroXrSession.current(
        ViroXrMethod.SET_PASSTHROUGH_ENABLED,
        ViroXrMethod.SET_PASSTHROUGH_STYLE,
      )
      if (enabled) session.call(ViroXrMethod.SET_PASSTHROUGH_STYLE, opacity, 0f, 0f, 0f, 0f)
      requestPassthrough(session, enabled)
    }
  }

  // --- Hand tracking -----------------------------------------------

  override fun enableHandTracking(): Promise<Boolean> = requestHandTracking(true)

  override fun disableHandTracking(): Promise<Boolean> = requestHandTracking(false)

  // --- Input ---------------------------------------------------------

  override fun triggerHaptic(
    hand: PicoHand,
    amplitude: Double,
    durationMs: Double,
  ): Promise<Boolean> =
    Promise.onUiThread {
      pulse(hand.viroHapticHand, amplitude, durationMs)
      true
    }

  override fun pulseHaptic(
    hand: PicoHapticHand,
    amplitude: Double,
    durationMs: Double,
  ): Promise<Unit> = Promise.onUiThread { pulse(hand.viroHapticHand, amplitude, durationMs) }

  /**
   * Stroke mesh for SVG element markup, built by the Eskiu runtime. Throws
   * `ESKIU_RUNTIME_UNAVAILABLE` when the library was built without it.
   */
  override fun getIconMesh(
    svgElements: String,
    strokeWidth: Double,
    tolerance: Double,
  ): PicoIconMeshData {
    val mesh = PicoEskiuBridge.iconMesh(svgElements, strokeWidth.toFloat(), tolerance.toFloat())
    return PicoIconMeshData(
      vertices = DoubleArray(mesh.vertices.size) { mesh.vertices[it].toDouble() },
      indices = DoubleArray(mesh.indices.size) { mesh.indices[it].toDouble() },
      vertexCount = mesh.vertexCount.toDouble(),
      indexCount = mesh.indexCount.toDouble(),
    )
  }

  // Written and read on the UI thread only.
  private var passthroughView = WeakReference<View>(null)
  private var passthroughRequested = false

  private fun requestPassthrough(session: ViroXrSession, enabled: Boolean) {
    session.call(ViroXrMethod.SET_PASSTHROUGH_ENABLED, enabled)
    passthroughView = WeakReference(session.view)
    passthroughRequested = enabled
  }

  private fun pulse(hand: Int, amplitude: Double, durationMs: Double) {
    val pulse = ViroHapticPulse.of(hand, PicoEskiuBridge.normalizeHapticAmplitude(amplitude), durationMs)
    ViroXrSession.current(ViroXrMethod.TRIGGER_HAPTIC)
      .call(ViroXrMethod.TRIGGER_HAPTIC, pulse.hand, pulse.amplitude, pulse.durationSec)
  }

  /**
   * `setHandTrackingEnabled(boolean)`. The renderer keeps a request made before
   * the OpenXR session starts and applies it then.
   */
  private fun requestHandTracking(enabled: Boolean): Promise<Boolean> =
    Promise.onUiThread {
      ViroXrSession.current(ViroXrMethod.SET_HAND_TRACKING_ENABLED)
        .call(ViroXrMethod.SET_HAND_TRACKING_ENABLED, enabled)
      true
    }

  // Nitro V1: the spec bridge reads this Companion (backs JS `new PicoRuntime()`),
  // so it is no longer private.
  companion object : HybridPicoRuntimeSpec.Companion {
    override fun constructor(): HybridPicoRuntime = HybridPicoRuntime()

    val SENSOR_TYPES = listOf(
      Sensor.TYPE_ACCELEROMETER to PicoSensorType.ACCELEROMETER,
      Sensor.TYPE_GYROSCOPE to PicoSensorType.GYROSCOPE,
      Sensor.TYPE_MAGNETIC_FIELD to PicoSensorType.MAGNETOMETER,
    )
  }
}
