package com.margelo.nitro.expopico.virorive

import android.content.Context
import app.rive.Artboard
import app.rive.Fit
import app.rive.RiveFile
import app.rive.RiveFileSource
import app.rive.StateMachine
import app.rive.ViewModelInstance
import app.rive.ViewModelInstanceSource
import app.rive.ViewModelSource
import app.rive.core.RiveSurface
import app.rive.core.RiveWorker
import app.rive.core.withFrameNanosChoreographer
import app.rive.runtime.kotlin.core.Rive
import java.util.ArrayDeque
import kotlin.time.Duration
import kotlin.time.Duration.Companion.nanoseconds
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/** One state machine of one file, drawn to one surface. Main thread only. */
internal class RivePlayer private constructor(
  private val scope: CoroutineScope,
  private val worker: RiveWorker,
  private val artboard: Artboard,
  private val stateMachine: StateMachine,
  private val surface: RiveSurface,
  private val background: Int,
  /** Everything to close, last opened first. */
  private val resources: ArrayDeque<AutoCloseable>,
) {
  private var frames: Job? = null

  fun setPlaying(playing: Boolean) {
    if (!playing) {
      frames?.cancel()
      frames = null
      return
    }
    if (frames?.isActive == true) return
    frames = scope.launch {
      var last = 0L
      while (isActive) {
        withFrameNanosChoreographer { now ->
          draw(if (last == 0L) Duration.ZERO else (now - last).nanoseconds)
          last = now
        }
      }
    }
  }

  private fun draw(elapsed: Duration) {
    stateMachine.advance(elapsed)
    worker.draw(
      artboard.artboardHandle,
      stateMachine.stateMachineHandle,
      surface,
      Fit.Contain(),
      background,
    )
  }

  fun close() {
    setPlaying(false)
    resources.closeAll()
  }

  companion object {
    /**
     * Opens [bytes] on [target] and draws the first frame. Takes ownership of
     * [target] and closes it when this fails.
     */
    suspend fun open(
      context: Context,
      scope: CoroutineScope,
      bytes: ByteArray,
      source: RivePanelSource,
      target: ViroTextureSurface,
      background: Int,
    ): RivePlayer {
      val resources = ArrayDeque<AutoCloseable>()
      var owned = false
      try {
        Rive.init(context)
        val worker = RiveWorker()
        resources.push(AutoCloseable { worker.release("ViroRive", "closed") })
        owned = true
        val surface = worker.createRiveSurface(target)
        resources.push(surface)
        val file = RiveFile.load(RiveFileSource.Bytes(bytes), worker).also(resources::push)
        val artboard = Artboard.create(file, source.artboard).also(resources::push)
        val stateMachine = StateMachine.create(artboard, source.stateMachine).also(resources::push)
        val viewModel = ViewModelInstance.create(
          file,
          ViewModelInstanceSource.Default(ViewModelSource.Named(source.viewModel)),
        ).also(resources::push)
        worker.setMainViewModelInstance(stateMachine.stateMachineHandle, viewModel.instanceHandle)
        worker.bind(stateMachine.stateMachineHandle)
        return RivePlayer(scope, worker, artboard, stateMachine, surface, background, resources)
          .apply { draw(Duration.ZERO) }
      } catch (e: Throwable) {
        resources.closeAll()
        // createRiveSurface closes the target itself when it fails.
        if (!owned) target.close()
        throw e
      }
    }

    private fun ArrayDeque<AutoCloseable>.closeAll() {
      while (isNotEmpty()) pop().close()
    }
  }
}
