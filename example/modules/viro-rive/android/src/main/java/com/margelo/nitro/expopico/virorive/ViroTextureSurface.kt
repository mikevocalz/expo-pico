package com.margelo.nitro.expopico.virorive

import android.view.Surface
import android.view.View
import app.rive.core.CloseableSurface
import app.rive.core.withFrameNanosChoreographer
import com.viro.core.AndroidViewTexture
import com.viro.core.ViewTextureSurface
import com.viro.core.ViroView
import kotlinx.coroutines.withTimeoutOrNull

/**
 * A Viro texture whose surface Rive renders into.
 *
 * Viro owns the surface, so [close] does not release it. Rive calls [close] on
 * its own thread once nothing it queued still draws here.
 */
internal class ViroTextureSurface private constructor(
  val texture: AndroidViewTexture,
  private val sink: View,
  private val viroView: ViroView,
  override val surface: Surface,
  override val width: Int,
  override val height: Int,
) : CloseableSurface {
  override val resizable = false

  override fun close() {
    viroView.post { viroView.removeView(sink) }
  }

  companion object {
    private const val SURFACE_TIMEOUT_MS = 5_000L

    /** Main thread only. */
    suspend fun create(viroView: ViroView, width: Int, height: Int): ViroTextureSurface {
      val texture = AndroidViewTexture(viroView, width, height)
      val sink = ViewTextureSurface.sinkAddedTo(viroView)
      // Viro added this child to draw views into the surface in software. One
      // such draw would connect the surface to the CPU and lock Rive's GPU out,
      // so it is hidden before the surface exists.
      sink.visibility = View.GONE

      // Viro's render thread makes the surface and has no callback for it.
      val surface = withTimeoutOrNull(SURFACE_TIMEOUT_MS) {
        var ready = ViewTextureSurface.of(texture)
        while (ready == null) {
          withFrameNanosChoreographer { }
          ready = ViewTextureSurface.of(texture)
        }
        ready
      }
      if (surface == null) {
        viroView.removeView(sink)
        throw IllegalStateException("Viro made no surface for the texture within 5 s")
      }
      return ViroTextureSurface(texture, sink, viroView, surface, width, height)
    }
  }
}
