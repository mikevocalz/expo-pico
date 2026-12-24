package com.margelo.nitro.expopico.subscription

import com.pico.pps.sdk.base.MatrixResult
import com.pico.pps.sdk.base.OnCancelListener
import com.pico.pps.sdk.base.OnFailureListener
import com.pico.pps.sdk.base.OnSuccessListener
import com.pico.pps.sdk.base.Task
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException
import kotlin.coroutines.suspendCoroutine

/**
 * Suspends until this PPS [Task] settles and returns its payload.
 *
 * A `Task` has three terminal listeners and settles through exactly one of
 * them. Cancel throws what [cancelled] builds: [PicoCancelledException] by
 * default, and `purchaseProduct` calls pass [PicoPurchaseCancelledException]
 * so JS gets `PURCHASE_CANCELLED`. The success listener also fires for a
 * failed call: `MatrixResult.isSuccess` is a separate flag and `data` is null
 * on a failed result, so both are checked before the payload is returned.
 *
 * The listeners are anonymous objects because `OnSuccessListener` and its
 * siblings are plain Kotlin interfaces, which do not SAM-convert.
 */
internal suspend fun <T> Task<T>.await(
  label: String,
  cancelled: (String) -> Throwable = ::PicoCancelledException,
): T = suspendCoroutine { continuation ->
  addOnSuccessListener(
    object : OnSuccessListener<T> {
      override fun onSuccess(result: MatrixResult<T>) {
        if (!result.isSuccess()) {
          continuation.resumeWithException(result.toThrowable(label))
          return
        }
        val data = result.data
        if (data == null) {
          continuation.resumeWithException(IllegalStateException("$label returned no data"))
          return
        }
        continuation.resume(data)
      }
    }
  )
  addOnFailureListener(
    object : OnFailureListener {
      override fun onFailure(e: Exception) {
        continuation.resumeWithException(e)
      }
    }
  )
  addOnCancelListener(
    object : OnCancelListener {
      override fun onCancel() {
        continuation.resumeWithException(cancelled(label))
      }
    }
  )
}
