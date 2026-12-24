package com.margelo.nitro.expopico.picocore

import android.os.Looper
import android.view.View
import android.view.ViewGroup
import java.lang.reflect.InvocationTargetException
import java.lang.reflect.Method

/**
 * The live `com.viro.core.ViroViewOpenXR` of this app's immersive activity.
 *
 * Viro's renderer owns the XrInstance and XrSession and exports neither, and
 * this package links no XR library. The view's public Java methods are the
 * reachable route, so they are called by reflection: [ViroXrMethod] names the
 * ones in use, and a renderer build that lacks one is rejected by name.
 *
 * [current] and [call] touch the view tree and run on the UI thread only.
 * [canCall] is safe on any thread.
 */
internal class ViroXrSession private constructor(val view: View) {

  /**
   * Invokes [method] on the view.
   *
   * @throws UnsupportedOperationException `NOT_SUPPORTED` when the linked
   * renderer build has no such method.
   */
  fun call(method: ViroXrMethod, vararg arguments: Any?): Any? {
    val target = resolved(method)
    try {
      return target.invoke(view, *arguments)
    } catch (e: InvocationTargetException) {
      throw e.targetException
    }
  }

  companion object {
    const val VIEW_CLASS_NAME = "com.viro.core.ViroViewOpenXR"

    /** Loaded without running its static initializer. Null when the app has no Viro renderer. */
    private val viewClass: Class<*>? by lazy {
      try {
        Class.forName(VIEW_CLASS_NAME, false, ViroXrSession::class.java.classLoader)
      } catch (e: ClassNotFoundException) {
        null
      }
    }

    /** The methods the linked renderer build has, resolved once. */
    private val methods: Map<ViroXrMethod, Method> by lazy {
      val resolved = mutableMapOf<ViroXrMethod, Method>()
      val linked = viewClass ?: return@lazy resolved
      for (method in ViroXrMethod.values()) {
        resolved[method] = method.resolveOn(linked) ?: continue
      }
      resolved
    }

    /** Whether the linked renderer build has [method]. Safe on any thread. */
    fun has(method: ViroXrMethod): Boolean = methods.containsKey(method)

    /**
     * Whether a [call] to [method] can be attempted now: the linked renderer
     * build has the method and the immersive activity is alive.
     *
     * Reads a cached lookup and a volatile reference, so it does not leave the
     * calling thread. It cannot see whether Viro has attached its view to that
     * activity yet; [current] rejects until it has.
     */
    fun canCall(method: ViroXrMethod): Boolean =
      has(method) && ImmersiveActivityTracker.immersiveActivity() != null

    /**
     * The session for the immersive activity's Viro view. UI thread only.
     *
     * Pass the methods the caller is about to [call] as [needed]. A renderer
     * build that lacks one is a permanent fact about the app, so it is
     * reported ahead of the view that may only be missing for now.
     *
     * @throws IllegalStateException `SERVICE_UNAVAILABLE` when the app has no
     * Viro renderer, or when no immersive Viro view exists right now.
     * @throws UnsupportedOperationException `NOT_SUPPORTED` when the linked
     * renderer build lacks one of [needed].
     */
    fun current(vararg needed: ViroXrMethod): ViroXrSession {
      check(Looper.myLooper() == Looper.getMainLooper()) {
        "ViroXrSession.current() must run on the UI thread"
      }
      val linked = viewClass ?: throw IllegalStateException(
        "SERVICE_UNAVAILABLE: this app has no Viro OpenXR renderer ($VIEW_CLASS_NAME is not on the classpath)."
      )
      for (method in needed) resolved(method)
      val root = ImmersiveActivityTracker.immersiveActivity()?.window?.peekDecorView()
      val view = root?.let { findView(it, linked) } ?: throw IllegalStateException(
        "SERVICE_UNAVAILABLE: no immersive Viro view right now. " +
          "Call this from the immersive scene, after enterImmersiveScene() has mounted it."
      )
      return ViroXrSession(view)
    }

    private fun resolved(method: ViroXrMethod): Method =
      methods[method] ?: throw UnsupportedOperationException(
        "NOT_SUPPORTED: this build of the Viro renderer has no " +
          "ViroViewOpenXR.${method.methodName}. Use a renderer build that has it."
      )

    private fun findView(root: View, viewClass: Class<*>): View? {
      val pending = ArrayDeque<View>()
      pending.add(root)
      while (pending.isNotEmpty()) {
        val view = pending.removeFirst()
        if (viewClass.isInstance(view)) return view
        if (view is ViewGroup) {
          for (index in 0 until view.childCount) pending.add(view.getChildAt(index))
        }
      }
      return null
    }
  }
}
