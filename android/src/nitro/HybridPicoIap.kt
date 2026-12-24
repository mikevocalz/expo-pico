package com.margelo.nitro.expopico.iap

import com.margelo.nitro.core.Promise
import com.pico.pps.sdk.iap.IapClient
import com.pico.pps.sdk.iap.PicoIapClient

/**
 * `PicoIap` over `com.pico.pps:platform-service-iap`.
 *
 * Every method is one `IapClient` call, or that call repeated per page.
 * Results carry only fields the PPS messages have.
 */
class HybridPicoIap : HybridPicoIapSpec() {

  private val client: IapClient?
    get() {
      if (!PicoPps.sdkPresent) return null
      val context = PicoPps.context() ?: return null
      try {
        return PicoIapClient.getIapClient(context)
      } catch (_: Throwable) {
        return null
      }
    }

  override val available: Boolean
    get() = client != null

  override val sdkVersion: String
    get() = if (PicoPps.sdkPresent) PPS_VERSION else ""

  /** `IapClient.getProductList(skus, bodyParams)`, every page. */
  override fun getProducts(skus: Array<String>): Promise<Array<IapProduct>> {
    val iap = client ?: return Promise.rejected(PicoPps.unavailable("getProducts"))
    return Promise.async {
      iap.allProducts(skus.toList(), "getProducts").mapNotNull { it.toIapProduct() }.toTypedArray()
    }
  }

  /** `IapClient.getPurchasedProductList(bodyParams)`, every page. */
  override fun getPurchaseHistory(): Promise<Array<IapPurchase>> {
    val iap = client ?: return Promise.rejected(PicoPps.unavailable("getPurchaseHistory"))
    return Promise.async {
      iap.allPurchasedProducts("getPurchaseHistory").mapNotNull { it.toIapPurchase() }.toTypedArray()
    }
  }

  /**
   * `IapClient.purchaseProduct(Product, Map)`.
   *
   * `purchaseProduct` takes a whole `Product` message, so the SKU is looked
   * up through `getProductList` first. The extras map is sent empty.
   */
  override fun purchase(sku: String): Promise<IapPurchase> {
    val iap = client ?: return Promise.rejected(PicoPps.unavailable("purchase"))
    return Promise.async {
      val product = iap.allProducts(listOf(sku), "purchase/lookup").firstOrNull { it.sku == sku }
        ?: throw IllegalArgumentException("UNKNOWN_SKU: no product is published for '$sku'")
      val purchased = iap.purchaseProduct(product, emptyMap())
        .await("purchase", ::PicoPurchaseCancelledException)
        .purchasedProduct
        ?: throw IllegalStateException("purchase returned no purchased product")
      // The fallback is the SKU that was just bought, so the result is never null.
      purchased.toIapPurchase(fallbackSku = sku)
        ?: throw IllegalStateException("purchase returned no purchased product")
    }
  }

  /**
   * `IapClient.queryProductPurchaseStatus(sku)`.
   *
   * `purchased` is a nullable Wire `Boolean`; absent is the proto default,
   * false.
   */
  override fun isProductPurchased(sku: String): Promise<Boolean> {
    val iap = client ?: return Promise.rejected(PicoPps.unavailable("isProductPurchased"))
    return Promise.async {
      iap.queryProductPurchaseStatus(sku).await("isProductPurchased").purchased ?: false
    }
  }

  /**
   * `IapClient.consumeProduct(sku)`.
   *
   * The argument is a SKU: the 1.1.2 client puts it in
   * `CommonProductRequest.sku`, the same request `queryProductPurchaseStatus`
   * sends. `ConsumeProductResponse` has no fields, so there is nothing to
   * return.
   */
  override fun consumePurchase(sku: String): Promise<Unit> {
    val iap = client ?: return Promise.rejected(PicoPps.unavailable("consumePurchase"))
    return Promise.async {
      iap.consumeProduct(sku).await("consumePurchase")
      return@async
    }
  }

  // Nitro V1: the spec bridge reads this Companion (backs JS `new PicoIap()`).
  companion object : HybridPicoIapSpec.Companion {
    override fun constructor(): HybridPicoIap = HybridPicoIap()

    /**
     * This package's PPS service version. Kept in step with
     * `PPS_SERVICE_VERSIONS` in expo-pico-core's `plugin/src/ppsArtifacts.ts`.
     */
    const val PPS_VERSION = "1.1.2"
  }
}
