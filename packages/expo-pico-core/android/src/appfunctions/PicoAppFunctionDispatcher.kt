package expo.modules.pico.appfunctions

import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.CopyOnWriteArraySet

/**
 * Hands calls from [PicoAppFunctionService] to the listeners JS registered.
 *
 * This object owns the listener set and the queue of calls that arrived before
 * any listener existed, which happens when the platform starts the process for
 * a function call and the JS bundle is still loading. Both collections are
 * lock-free: a listener runs on the dispatching thread with no lock held, and
 * a listener removed while a call is being delivered may still receive it.
 */
object PicoAppFunctionDispatcher {
  private val listeners = CopyOnWriteArraySet<(PicoAppFunctionCall) -> Unit>()
  private val waiting = ConcurrentLinkedQueue<PicoAppFunctionCall>()

  /** Registers [listener] and returns the function that removes it. */
  fun addListener(listener: (PicoAppFunctionCall) -> Unit): () -> Unit {
    listeners.add(listener)
    drain()
    return { listeners.remove(listener) }
  }

  /** Delivers [call] now, or as soon as the first listener registers. */
  fun dispatch(call: PicoAppFunctionCall) {
    waiting.add(call)
    drain()
  }

  // Queue first, then look for listeners: whichever of dispatch and addListener
  // runs second sees the other's write, so a call is never left behind.
  private fun drain() {
    if (listeners.isEmpty()) return
    while (true) {
      val call = waiting.poll() ?: return
      if (call.isSettled) continue
      for (listener in listeners) listener(call)
    }
  }
}
