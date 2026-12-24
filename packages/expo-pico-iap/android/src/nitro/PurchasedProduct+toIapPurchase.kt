package com.margelo.nitro.expopico.iap

import com.bytedance.pico.matrix.proto.v2.PurchasedProduct

/**
 * The PPS `PurchasedProduct` fields this package exposes, each copied as sent.
 *
 * `grantTime` and `expirationTime` are passed through unconverted: the
 * artifact does not say which unit they are in. Returns null when neither the
 * record nor [fallbackSku] names a SKU.
 */
internal fun PurchasedProduct.toIapPurchase(fallbackSku: String? = null): IapPurchase? {
  val purchasedSku = sku?.takeIf { it.isNotEmpty() } ?: fallbackSku ?: return null
  return IapPurchase(
    sku = purchasedSku,
    purchaseId = purchaseId,
    grantTime = grantTime?.toDouble(),
    expirationTime = expirationTime?.toDouble(),
    outerId = outerId,
    orderComment = orderComment,
  )
}
