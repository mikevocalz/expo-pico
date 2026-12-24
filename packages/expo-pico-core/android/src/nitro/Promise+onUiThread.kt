package com.margelo.nitro.expopico.picocore

import com.margelo.nitro.core.Promise
import expo.modules.pico.MainThreadExecutor

/**
 * Runs [work] on the UI thread and settles the returned Promise with its result
 * or with what it throws.
 *
 * A manual Promise because the UI thread is a Looper, not a coroutine dispatcher
 * this package owns. Callers cross to the UI thread here, once, and do all of
 * their view work inside [work].
 */
internal fun <T> Promise.Companion.onUiThread(work: () -> T): Promise<T> {
  val promise = Promise<T>()
  MainThreadExecutor.execute {
    try {
      promise.resolve(work())
    } catch (e: Throwable) {
      promise.reject(e)
    }
  }
  return promise
}
