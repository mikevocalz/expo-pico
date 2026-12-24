package com.margelo.nitro.expopico.subscription

import com.bytedance.pico.matrix.proto.v2.Product
import com.pico.pps.sdk.iap.IapClient

/**
 * Every page of `getProductList(skus, bodyParams)`.
 *
 * `GetProductListResponse` carries `hasMore` and `bodyParams`. The first call
 * sends an empty `bodyParams`; each following call sends the value the
 * previous response returned. Reading stops when `hasMore` is not true, or
 * when PPS returns no cursor or the cursor it was just sent, which would
 * otherwise repeat the same page.
 */
internal suspend fun IapClient.allProducts(skus: List<String>, label: String): List<Product> {
  val products = ArrayList<Product>()
  var cursor = ""
  while (true) {
    val response = getProductList(skus, cursor).await(label)
    products.addAll(response.productList.orEmpty())
    val next = response.bodyParams
    if (response.hasMore != true || next.isNullOrEmpty() || next == cursor) break
    cursor = next
  }
  return products
}
