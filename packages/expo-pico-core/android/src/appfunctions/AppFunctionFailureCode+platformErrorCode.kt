package com.margelo.nitro.expopico.picocore

import android.app.appfunctions.AppFunctionException

/**
 * The `AppFunctionException` error code the platform reports for this failure.
 * The constants are compile-time integers, so reading them loads no API 36 class.
 */
internal val AppFunctionFailureCode.platformErrorCode: Int
  get() =
    when (this) {
      AppFunctionFailureCode.INVALID_ARGUMENT -> AppFunctionException.ERROR_INVALID_ARGUMENT
      AppFunctionFailureCode.NOT_FOUND -> AppFunctionException.ERROR_FUNCTION_NOT_FOUND
      AppFunctionFailureCode.UNKNOWN -> AppFunctionException.ERROR_APP_UNKNOWN_ERROR
    }
