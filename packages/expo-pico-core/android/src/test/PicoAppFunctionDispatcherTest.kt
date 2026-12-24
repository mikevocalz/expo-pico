package expo.modules.pico.appfunctions

import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * [PicoAppFunctionDispatcher] is one object for the process, so every test
 * removes its listeners and leaves the queue empty.
 */
class PicoAppFunctionDispatcherTest {
  private fun call(functionId: String) =
    PicoAppFunctionCall(
      functionId = functionId,
      parametersJson = "{}",
      callingPackage = "com.example.caller",
      onResult = {},
      onFailure = { _, _ -> },
    )

  @Test
  fun aCallQueuedBeforeAnyListenerIsDeliveredOnceOnRegistration() {
    val queued = call("queued")
    PicoAppFunctionDispatcher.dispatch(queued)

    val first = mutableListOf<PicoAppFunctionCall>()
    val removeFirst = PicoAppFunctionDispatcher.addListener { first.add(it) }
    val second = mutableListOf<PicoAppFunctionCall>()
    val removeSecond = PicoAppFunctionDispatcher.addListener { second.add(it) }
    removeFirst()
    removeSecond()

    assertEquals(listOf(queued), first)
    assertEquals(emptyList<PicoAppFunctionCall>(), second)
  }

  @Test
  fun aCallSettledWhileQueuedIsSkipped() {
    val timedOut = call("timedOut")
    PicoAppFunctionDispatcher.dispatch(timedOut)
    timedOut.fail(2000, "No JS handler answered")

    val received = mutableListOf<PicoAppFunctionCall>()
    val remove = PicoAppFunctionDispatcher.addListener { received.add(it) }
    remove()

    assertEquals(emptyList<PicoAppFunctionCall>(), received)
  }

  @Test
  fun aRemovedListenerStopsReceiving() {
    val removed = mutableListOf<PicoAppFunctionCall>()
    val kept = mutableListOf<PicoAppFunctionCall>()
    val removeFirst = PicoAppFunctionDispatcher.addListener { removed.add(it) }
    val removeKept = PicoAppFunctionDispatcher.addListener { kept.add(it) }
    val before = call("before")
    PicoAppFunctionDispatcher.dispatch(before)
    removeFirst()
    val after = call("after")
    PicoAppFunctionDispatcher.dispatch(after)
    removeKept()

    assertEquals(listOf(before), removed)
    assertEquals(listOf(before, after), kept)
  }
}
