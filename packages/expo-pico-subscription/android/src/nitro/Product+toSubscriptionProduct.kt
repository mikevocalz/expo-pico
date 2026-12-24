package com.margelo.nitro.expopico.subscription

import com.bytedance.pico.matrix.proto.v2.Product

/**
 * The PPS `Product` fields this package exposes, each copied as sent.
 *
 * Returns null for a product with no SKU. `periodType` and `trialPeriodUnit`
 * are bare integers on `Product` with no enum beside them, so they are passed
 * through as numbers. `priceMicros` is `Product.price`, a decimal string in
 * major currency units, times one million; it is absent when PPS sends no
 * price or one that does not parse.
 */
internal fun Product.toSubscriptionProduct(): SubscriptionProduct? {
  val productSku = sku
  if (productSku.isNullOrEmpty()) return null
  return SubscriptionProduct(
    sku = productSku,
    title = name,
    description = description,
    formattedPrice = formattedPrice,
    price = price,
    priceMicros = price?.trim()?.toBigDecimalOrNull()?.movePointRight(6)?.toDouble(),
    originalPrice = originalPrice,
    currency = currency,
    periodType = periodType?.toDouble(),
    trialPeriodUnit = trialPeriodUnit?.toDouble(),
    trialPeriodValue = trialPeriodValue?.toDouble(),
  )
}
