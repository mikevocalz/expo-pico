package com.margelo.nitro.expopico.leaderboards

/** PPS epoch timestamps, which the artifact documents no unit for. */
internal object PpsEpoch {
  private const val FIRST_MILLIS_VALUE = 1_000_000_000_000L

  /**
   * Epoch milliseconds for a PPS timestamp, or `null` when PPS sent none
   * (zero or negative).
   *
   * A value below 1e12 is read as seconds: as milliseconds it would be a
   * date before September 2001, which no PICO record can carry.
   */
  fun toMillis(raw: Long): Double? {
    if (raw <= 0L) return null
    if (raw < FIRST_MILLIS_VALUE) return raw * 1000.0
    return raw.toDouble()
  }
}
