package com.margelo.nitro.expopico.subscription

/**
 * A cancelled `purchaseProduct` call. The `PURCHASE_CANCELLED:` prefix is what
 * JS maps to `PicoErrorCode.PURCHASE_CANCELLED`, so a cancelled purchase can be
 * told apart from other cancelled calls, which reject with `CANCELLED:`.
 */
internal class PicoPurchaseCancelledException(what: String) :
  RuntimeException("PURCHASE_CANCELLED: $what was cancelled by the user or the system")
