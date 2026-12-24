package com.margelo.nitro.expopico.subscription

import com.bytedance.pico.matrix.proto.v2.PeriodType

/** One PPS `PeriodType` member to the JS member of the same name. */
internal fun PeriodType.toSubscriptionPeriodType(): SubscriptionPeriodType {
  return when (this) {
    PeriodType.PERIOD_TYPE_INVALID -> SubscriptionPeriodType.INVALID
    PeriodType.PERIOD_TYPE_NONE -> SubscriptionPeriodType.NONE
    PeriodType.PERIOD_TYPE_HOUR -> SubscriptionPeriodType.HOUR
    PeriodType.PERIOD_TYPE_DAY -> SubscriptionPeriodType.DAY
    PeriodType.PERIOD_TYPE_WEEK -> SubscriptionPeriodType.WEEK
    PeriodType.PERIOD_TYPE_MONTH -> SubscriptionPeriodType.MONTH
    PeriodType.PERIOD_TYPE_QUARTER -> SubscriptionPeriodType.QUARTER
    PeriodType.PERIOD_TYPE_YEAR -> SubscriptionPeriodType.YEAR
  }
}
