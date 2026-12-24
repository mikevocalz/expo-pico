package com.margelo.nitro.expopico.subscription

import com.bytedance.pico.matrix.proto.v2.SubscriptionStatus as PpsSubscriptionStatus

/** One PPS `SubscriptionStatus` member to the JS member of the same name. */
internal fun PpsSubscriptionStatus.toSubscriptionStatus(): SubscriptionStatus {
  return when (this) {
    PpsSubscriptionStatus.SUBSCRIPTION_STATUS_DEFAULT -> SubscriptionStatus.DEFAULT
    PpsSubscriptionStatus.SUBSCRIPTION_STATUS_VALID -> SubscriptionStatus.VALID
    PpsSubscriptionStatus.SUBSCRIPTION_STATUS_INVALID -> SubscriptionStatus.INVALID
    PpsSubscriptionStatus.SUBSCRIPTION_STATUS_GracePeriod -> SubscriptionStatus.GRACE_PERIOD
    PpsSubscriptionStatus.SUBSCRIPTION_STATUS_PAUSE -> SubscriptionStatus.PAUSE
    PpsSubscriptionStatus.SUBSCRIPTION_STATUS_EXPIRED -> SubscriptionStatus.EXPIRED
    PpsSubscriptionStatus.SUBSCRIPTION_STATUS_CANCEL -> SubscriptionStatus.CANCEL
  }
}
