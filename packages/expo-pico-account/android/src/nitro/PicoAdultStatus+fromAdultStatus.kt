package com.margelo.nitro.expopico.account

import com.bytedance.pico.matrix.proto.v2.AdultStatus

/**
 * PPS has `AdultStatus{UNKNOWN, MINOR, ADULT}`. An unset field reads as
 * UNKNOWN: the account has not been verified, which a store-compliance gate
 * must tell apart from a confirmed minor.
 */
internal fun PicoAdultStatus.Companion.fromAdultStatus(status: AdultStatus?): PicoAdultStatus {
  return when (status) {
    AdultStatus.ADULT -> PicoAdultStatus.ADULT
    AdultStatus.MINOR -> PicoAdultStatus.MINOR
    else -> PicoAdultStatus.UNKNOWN
  }
}
