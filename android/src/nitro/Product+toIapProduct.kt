package com.margelo.nitro.expopico.iap

import com.bytedance.pico.matrix.proto.v2.Product

/**
 * The PPS `Product` fields this package exposes, each copied as sent.
 *
 * Returns null for a product with no SKU: nothing can be bought or looked up
 * without one. `priceMicros` is `Product.price`, a decimal string in major
 * currency units, times one million. It is absent when PPS sends no price or
 * one that does not parse.
 */
internal fun Product.toIapProduct(): IapProduct? {
  val productSku = sku
  if (productSku.isNullOrEmpty()) return null
  return IapProduct(
    sku = productSku,
    title = name,
    description = description,
    formattedPrice = formattedPrice,
    price = price,
    priceMicros = price?.trim()?.toBigDecimalOrNull()?.movePointRight(6)?.toDouble(),
    currency = currency,
    isContinuous = isContinuous,
  )
}
