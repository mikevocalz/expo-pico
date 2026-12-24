package com.margelo.nitro.expopico.achievements

/**
 * Completion from 0 to 1, computed from the progress row so JS does not
 * branch on type. `0` without a progress row, and for a type or target PPS
 * gives no ratio for.
 */
internal val AchievementRow.completedFraction: Double
  get() {
    val row = progress ?: return 0.0
    if (row.isUnlocked) return 1.0
    return when (AchievementType.fromPpsType(definition.type)) {
      AchievementType.COUNT -> ratio(row.count, definition.target)
      AchievementType.BITFIELD -> ratio(row.bitsSet.toLong(), definition.bitfieldLength)
      AchievementType.SIMPLE, AchievementType.UNKNOWN -> 0.0
    }
  }

private fun ratio(done: Long, total: Long): Double {
  if (total <= 0L) return 0.0
  return (done.toDouble() / total.toDouble()).coerceIn(0.0, 1.0)
}
