package com.margelo.nitro.expopico.leaderboards

import com.pico.pps.sdk.base.MatrixResult

/** The error a failed [MatrixResult] carries, or one built from its `ErrorInfo`. */
internal fun <T> MatrixResult<T>.toThrowable(label: String): Throwable {
  val failure = exception
  if (failure != null) return failure
  val info = errorInfo
  val code = info?.errorCode
  val message = info?.errorMsg
  val logId = info?.logId
  val detail = buildString {
    append(label)
    append(" failed")
    if (code != null) append(" (code $code)")
    if (!message.isNullOrEmpty()) append(": ").append(message)
    if (!logId.isNullOrEmpty()) append(" [logId $logId]")
  }
  return IllegalStateException(detail)
}
