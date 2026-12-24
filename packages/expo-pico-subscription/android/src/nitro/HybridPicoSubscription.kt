package com.margelo.nitro.expopico.subscription

import com.bytedance.pico.matrix.proto.v2.SubscriptionStatus as PpsSubscriptionStatus
import com.margelo.nitro.core.Promise
import com.pico.pps.sdk.iap.IapClient
import com.pico.pps.sdk.iap.PicoIapClient

/**
 * `PicoSubscription` over `com.pico.pps:platform-service-iap`.
 *
 * PPS has no subscription client. A subscription is a `Product` with
 * `isContinuous` set, bought through `purchaseProduct` like any other, and
 * its state comes from `queryProductSubscriptionStatus`. `IapClient` has no
 * cancel call: the user cancels in the PICO Store.
 */
class HybridPicoSubscription : HybridPicoSubscriptionSpec() {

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

  /**
   * `IapClient.getProductList(skus, bodyParams)`, every page, keeping the
   * products PPS marks `isContinuous`.
   */
  override fun getSubscriptionProducts(skus: Array<String>): Promise<Array<SubscriptionProduct>> {
    val iap = client
      ?: return Promise.rejected(PicoPps.unavailable("getSubscriptionProducts"))
    return Promise.async {
      iap.allProducts(skus.toList(), "getSubscriptionProducts")
        .filter { it.isContinuous == true }
        .mapNotNull { it.toSubscriptionProduct() }
        .toTypedArray()
    }
  }

  /**
   * `IapClient.getPurchasedProductList(bodyParams)`, every page, then
   * `queryProductSubscriptionStatus(sku)` for each distinct SKU.
   *
   * The status call is per SKU, so this is one call per purchased SKU. A SKU
   * whose status PPS leaves out or reports as `SUBSCRIPTION_STATUS_DEFAULT`
   * is left out of the result.
   */
  override fun getSubscriptions(): Promise<Array<SubscriptionEntitlement>> {
    val iap = client ?: return Promise.rejected(PicoPps.unavailable("getSubscriptions"))
    return Promise.async {
      val skus = iap.allPurchasedProducts("getSubscriptions/purchases")
        .mapNotNull { it.sku }
        .filter { it.isNotEmpty() }
        .distinct()
      val subscriptions = ArrayList<SubscriptionEntitlement>(skus.size)
      for (sku in skus) {
        val response = iap.queryProductSubscriptionStatus(sku).await("getSubscriptions/$sku")
        val status = response.status
        if (status == null || status == PpsSubscriptionStatus.SUBSCRIPTION_STATUS_DEFAULT) continue
        subscriptions.add(response.toSubscriptionEntitlement(sku))
      }
      subscriptions.toTypedArray()
    }
  }

  /** `IapClient.queryProductSubscriptionStatus(sku)`. */
  override fun getSubscriptionEntitlement(sku: String): Promise<SubscriptionEntitlement> {
    val iap = client
      ?: return Promise.rejected(PicoPps.unavailable("getSubscriptionEntitlement"))
    return Promise.async {
      iap.queryProductSubscriptionStatus(sku)
        .await("getSubscriptionEntitlement")
        .toSubscriptionEntitlement(sku)
    }
  }

  /**
   * `IapClient.purchaseProduct(Product, Map)`.
   *
   * `purchaseProduct` takes a whole `Product` message, so the SKU is looked
   * up through `getProductList` first. The extras map is sent empty.
   */
  override fun subscribe(options: SubscribeOptions): Promise<Unit> {
    val iap = client ?: return Promise.rejected(PicoPps.unavailable("subscribe"))
    return Promise.async {
      val product = iap.allProducts(listOf(options.sku), "subscribe/lookup")
        .firstOrNull { it.sku == options.sku }
        ?: throw IllegalArgumentException(
          "UNKNOWN_SKU: no subscription is published for '${options.sku}'"
        )
      iap.purchaseProduct(product, emptyMap())
        .await("subscribe", ::PicoPurchaseCancelledException)
      return@async
    }
  }

  // Nitro V1: the spec bridge reads this Companion (backs JS `new PicoSubscription()`).
  companion object : HybridPicoSubscriptionSpec.Companion {
    override fun constructor(): HybridPicoSubscription = HybridPicoSubscription()

    /**
     * This package's PPS service version. Kept in step with
     * `PPS_SERVICE_VERSIONS` in expo-pico-core's `plugin/src/ppsArtifacts.ts`.
     */
    const val PPS_VERSION = "1.1.2"
  }
}
