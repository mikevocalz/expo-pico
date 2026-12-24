package com.margelo.nitro.expopico.subscription

import com.bytedance.pico.matrix.proto.v2.QueryProductSubscriptionStatusResponse

/**
 * Every field of the PPS status response, each copied as sent.
 *
 * [requestedSku] fills `sku` when the response names none: it is the SKU the
 * status was asked for. The three enum fields are null when PPS sends none or
 * sends a value this artifact version does not know, and stay absent.
 * `startTime` and `endTime` are passed through unconverted because the
 * artifact does not say which unit they are in.
 */
internal fun QueryProductSubscriptionStatusResponse.toSubscriptionEntitlement(
  requestedSku: String,
): SubscriptionEntitlement {
  return SubscriptionEntitlement(
    sku = sku?.takeIf { it.isNotEmpty() } ?: requestedSku,
    status = status?.toSubscriptionStatus(),
    periodType = periodType?.toSubscriptionPeriodType(),
    cancelReason = cancelReason?.toSubscriptionCancelReason(),
    startTime = startTime?.toDouble(),
    endTime = endTime?.toDouble(),
    outerId = outerID,
    isFreeTrial = IsFreeTrial,
    nextPeriod = nextPeriod?.toDouble(),
  )
}
