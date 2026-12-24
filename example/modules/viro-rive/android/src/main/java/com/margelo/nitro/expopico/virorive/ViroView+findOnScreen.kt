package com.margelo.nitro.expopico.virorive

import android.os.Build
import android.view.View
import android.view.ViewGroup
import android.view.inspector.WindowInspector
import com.viro.core.ViroView

/**
 * The Viro view on screen, in whichever window has it. The immersive activity
 * is its own window, and React Native's current activity can still name the 2D
 * panel after it opens. Main thread only.
 */
internal fun findViroViewOnScreen(): ViroView? {
  if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return null
  return WindowInspector.getGlobalWindowViews().firstNotNullOfOrNull { it.findViroView() }
}

private fun View.findViroView(): ViroView? {
  if (this is ViroView) return this
  if (this !is ViewGroup) return null
  for (index in 0 until childCount) getChildAt(index).findViroView()?.let { return it }
  return null
}
