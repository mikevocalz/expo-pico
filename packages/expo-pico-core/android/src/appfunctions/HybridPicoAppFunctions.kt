package com.margelo.nitro.expopico.picocore

import android.os.Build
import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callAndForget
import expo.modules.pico.appfunctions.PicoAppFunctionDispatcher

/**
 * `PicoAppFunctions`: forwards App Function calls received by
 * `PicoAppFunctionService` to JS listeners. Listener state lives in
 * [PicoAppFunctionDispatcher]; this class only converts its calls to the
 * generated Nitro types.
 */
private const val ANDROID_16 = 36

class HybridPicoAppFunctions : HybridPicoAppFunctionsSpec() {
  override val isSupported: Boolean
    get() = Build.VERSION.SDK_INT >= ANDROID_16

  override fun addOnInvocationListener(
    listener: Callback<(invocation: AppFunctionInvocation) -> Unit>,
  ): ListenerSubscription {
    val remove =
      PicoAppFunctionDispatcher.addListener { call ->
        val invocation =
          AppFunctionInvocation(
            functionId = call.functionId,
            parametersJson = call.parametersJson,
            callingPackage = call.callingPackage,
            respond = Callback.Arity1<String, Unit> { call.respond(it) },
            fail =
              Callback.Arity2<AppFunctionFailureCode, String, Unit> { code, message ->
                call.fail(code.platformErrorCode, message)
              },
          )
        listener.callAndForget(invocation)
      }
    return ListenerSubscription(Callback.Arity0<Unit> { remove() })
  }

  companion object : HybridPicoAppFunctionsSpec.Companion {
    override fun constructor(): HybridPicoAppFunctions = HybridPicoAppFunctions()
  }
}
