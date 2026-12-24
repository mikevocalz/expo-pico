package com.margelo.nitro.expopico.virorive

import android.net.Uri
import com.margelo.nitro.NitroModules
import com.margelo.nitro.core.Promise
import com.viromedia.bridge.module.MaterialManager
import java.io.File
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/** Joins a Viro material to a [RivePlayer]. All state is confined to the main thread. */
class HybridViroRivePanel : HybridViroRivePanelSpec() {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
  private var player: RivePlayer? = null
  private var loading = false
  private var playing = false
  private var closed = false

  override fun load(source: RivePanelSource, target: RivePanelTarget): Promise<Unit> =
    Promise.async(scope) {
      check(!loading && !closed) { "load() works once per panel" }
      loading = true
      val context = checkNotNull(NitroModules.applicationContext) { "React Native is not running" }
      val materials = checkNotNull(context.getNativeModule(MaterialManager::class.java)) {
        "@reactvision/react-viro is not linked"
      }
      val viroView = checkNotNull(findViroViewOnScreen()) { "No Viro view is on screen" }
      val material = requireNotNull(materials.getMaterial(target.material)) {
        "No Viro material is named ${target.material}"
      }
      val bytes = withContext(Dispatchers.IO) {
        File(requireNotNull(Uri.parse(source.uri).path) { "Not a file: ${source.uri}" }).readBytes()
      }

      val surface = ViroTextureSurface.create(viroView, target.width.toInt(), target.height.toInt())
      val opened =
        RivePlayer.open(context, scope, bytes, source, surface, target.background.toLong().toInt())
      if (closed) {
        opened.close()
        error("Closed while loading")
      }
      material.diffuseTexture = surface.texture
      player = opened
      opened.setPlaying(playing)
    }

  override fun setPlaying(playing: Boolean) {
    scope.launch {
      this@HybridViroRivePanel.playing = playing
      player?.setPlaying(playing)
    }
  }

  override fun close() {
    scope.launch {
      closed = true
      player?.close()
      player = null
    }
  }

  override fun dispose() {
    close()
    super.dispose()
  }

  companion object : HybridViroRivePanelSpec.Companion {
    override fun constructor(): HybridViroRivePanel = HybridViroRivePanel()
  }
}
