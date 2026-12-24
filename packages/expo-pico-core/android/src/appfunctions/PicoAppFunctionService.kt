package expo.modules.pico.appfunctions

import android.app.appfunctions.AppFunctionException
import android.app.appfunctions.AppFunctionService
import android.app.appfunctions.ExecuteAppFunctionRequest
import android.app.appfunctions.ExecuteAppFunctionResponse
import android.app.appsearch.GenericDocument
import android.content.pm.SigningInfo
import android.os.CancellationSignal
import android.os.Handler
import android.os.Looper
import android.os.OutcomeReceiver
import androidx.annotation.RequiresApi
import com.facebook.react.ReactApplication

/**
 * The app's one `AppFunctionService`: Android 16 binds it to run a function
 * declared with the `appFunctions` option of the `@expo-pico/core` config
 * plugin, which also writes this service's manifest entry.
 *
 * Each request goes to JS through [PicoAppFunctionDispatcher]. The platform
 * may have started the process only for this call, so the service also starts
 * the React host; the call waits in the dispatcher until the bundle registers
 * a listener, and fails after [ANSWER_TIMEOUT_MS] if nothing answers.
 */
@RequiresApi(36)
class PicoAppFunctionService : AppFunctionService() {
  private val mainHandler = Handler(Looper.getMainLooper())

  override fun onExecuteFunction(
    request: ExecuteAppFunctionRequest,
    callingPackage: String,
    callingPackageSigningInfo: SigningInfo,
    cancellationSignal: CancellationSignal,
    callback: OutcomeReceiver<ExecuteAppFunctionResponse, AppFunctionException>,
  ) {
    val functionId = request.functionIdentifier
    val call =
      PicoAppFunctionCall(
        functionId = functionId,
        parametersJson = request.parameters.toJson().toString(),
        callingPackage = callingPackage,
        onResult = { resultJson ->
          val document =
            GenericDocument.Builder<GenericDocument.Builder<*>>("", "", "")
              .setPropertyString(ExecuteAppFunctionResponse.PROPERTY_RETURN_VALUE, resultJson)
              .build()
          callback.onResult(ExecuteAppFunctionResponse(document))
        },
        onFailure = { errorCode, message -> callback.onError(AppFunctionException(errorCode, message)) },
      )
    cancellationSignal.setOnCancelListener {
      call.fail(AppFunctionException.ERROR_CANCELLED, "The caller cancelled $functionId.")
    }
    mainHandler.postDelayed(
      {
        call.fail(
          AppFunctionException.ERROR_APP_UNKNOWN_ERROR,
          "No JS handler answered $functionId within ${ANSWER_TIMEOUT_MS / 1000} s. " +
            "Register one with addAppFunctionHandlers from @expo-pico/core at app start.",
        )
      },
      ANSWER_TIMEOUT_MS,
    )
    (application as? ReactApplication)?.reactHost?.start()
    PicoAppFunctionDispatcher.dispatch(call)
  }

  private companion object {
    const val ANSWER_TIMEOUT_MS = 30_000L
  }
}
