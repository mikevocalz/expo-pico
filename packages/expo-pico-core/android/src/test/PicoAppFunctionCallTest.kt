package expo.modules.pico.appfunctions

import org.junit.Assert.assertEquals
import org.junit.Test

class PicoAppFunctionCallTest {
  private val outcomes = mutableListOf<String>()

  private fun call() =
    PicoAppFunctionCall(
      functionId = "getRuntimeInfo",
      parametersJson = "{}",
      callingPackage = "com.example.caller",
      onResult = { resultJson -> outcomes.add("result $resultJson") },
      onFailure = { errorCode, message -> outcomes.add("failure $errorCode $message") },
      onSettled = { outcomes.add("settled") },
    )

  @Test
  fun aFailureAfterTheResultIsIgnored() {
    val call = call()
    call.respond("{\"ok\":true}")
    call.fail(2000, "too late")
    call.respond("{}")
    assertEquals(listOf("settled", "result {\"ok\":true}"), outcomes)
    assertEquals(true, call.isSettled)
  }

  @Test
  fun aResultAfterTheFailureIsIgnored() {
    val call = call()
    assertEquals(false, call.isSettled)
    call.fail(2000, "no handler")
    call.respond("{}")
    call.fail(1000, "again")
    assertEquals(listOf("settled", "failure 2000 no handler"), outcomes)
    assertEquals(true, call.isSettled)
  }
}
