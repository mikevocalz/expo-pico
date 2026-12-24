package com.margelo.nitro.expopico.subscription

/** Cancellation surfaced as its own error so JS can tell it from a failure. */
internal class PicoCancelledException(what: String) :
  RuntimeException("CANCELLED: $what was cancelled by the user or the system")
