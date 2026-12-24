package com.margelo.nitro.expopico.subscription

import com.bytedance.pico.matrix.proto.v2.PurchasedProduct
import com.pico.pps.sdk.iap.IapClient

/**
 * Every page of `getPurchasedProductList(bodyParams)`.
 *
 * `GetPurchasedProductListResponse` pages the same way as the product list:
 * `hasMore` says whether another page exists and `bodyParams` is the cursor
 * for it. Reading stops when `hasMore` is not true, or when PPS returns no
 * cursor or the cursor it was just sent.
 */
internal suspend fun IapClient.allPurchasedProducts(label: String): List<PurchasedProduct> {
  val purchased = ArrayList<PurchasedProduct>()
  var cursor = ""
  while (true) {
    val response = getPurchasedProductList(cursor).await(label)
    purchased.addAll(response.purchasedProductList.orEmpty())
    val next = response.bodyParams
    if (response.hasMore != true || next.isNullOrEmpty() || next == cursor) break
    cursor = next
  }
  return purchased
}
