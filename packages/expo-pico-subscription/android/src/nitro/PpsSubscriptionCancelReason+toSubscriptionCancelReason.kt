package com.margelo.nitro.expopico.subscription

import com.bytedance.pico.matrix.proto.v2.SubscriptionCancelReason as PpsSubscriptionCancelReason

/** One PPS `SubscriptionCancelReason` member to the JS member of the same name. */
internal fun PpsSubscriptionCancelReason.toSubscriptionCancelReason(): SubscriptionCancelReason {
  return when (this) {
    PpsSubscriptionCancelReason.CANCEL_REASON_DEFAULT -> SubscriptionCancelReason.DEFAULT
    PpsSubscriptionCancelReason.CANCEL_REASON_USER_CANCELS_EXPIRATION ->
      SubscriptionCancelReason.USER_CANCELS_EXPIRATION
    PpsSubscriptionCancelReason.CANCEL_REASON_DEDUCTIONFAILED_EXPIRED ->
      SubscriptionCancelReason.DEDUCTIONFAILED_EXPIRED
    PpsSubscriptionCancelReason.CANCEL_REASON_NO_MAIN_APPLICATION_INTEREST ->
      SubscriptionCancelReason.NO_MAIN_APPLICATION_INTEREST
  }
}
