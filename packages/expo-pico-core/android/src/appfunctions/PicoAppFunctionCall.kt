package expo.modules.pico.appfunctions

import java.util.concurrent.atomic.AtomicBoolean

/**
 * One App Function execution the platform asked this app for.
 *
 * The first [respond] or [fail] settles the call. Later ones do nothing, so
 * the JS handler, the timeout and a platform cancel can each end it without
 * coordinating.
 *
 * @param parametersJson The request parameters as a JSON object.
 * @param callingPackage The package the platform says made the request.
 * @param onSettled Runs once, on the settling thread, before the outcome is
 * delivered. The service cancels its answer timeout here.
 */
class PicoAppFunctionCall(
  val functionId: String,
  val parametersJson: String,
  val callingPackage: String,
  private val onResult: (resultJson: String) -> Unit,
  private val onFailure: (errorCode: Int, message: String) -> Unit,
  private val onSettled: () -> Unit = {},
) {
  private val settled = AtomicBoolean(false)

  val isSettled: Boolean
    get() = settled.get()

  /** Returns [resultJson] to the caller as the function's return value. */
  fun respond(resultJson: String) {
    if (!settled.compareAndSet(false, true)) return
    onSettled()
    onResult(resultJson)
  }

  /** Fails the call with an `AppFunctionException` error code. */
  fun fail(errorCode: Int, message: String) {
    if (!settled.compareAndSet(false, true)) return
    onSettled()
    onFailure(errorCode, message)
  }
}
