package com.margelo.nitro.expopico.achievements

/**
 * The unlock time in epoch milliseconds. `null` while locked, without a
 * progress row, and when PPS sends no unlock time.
 */
internal val AchievementRow.unlockedAtMs: Double?
  get() {
    val row = progress ?: return null
    if (!row.isUnlocked) return null
    return PpsEpoch.toMillis(row.unlockTime)
  }
