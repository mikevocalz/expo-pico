package com.margelo.nitro.expopico.achievements

/** The joined PPS rows as the JS `Achievement`. */
internal fun AchievementRow.toAchievement(): Achievement {
  val type = AchievementType.fromPpsType(definition.type)
  val unlocked = progress?.isUnlocked == true
  val unlockedDescription = definition.unlockedDescription?.takeIf { unlocked && it.isNotEmpty() }
  val icon = if (unlocked) definition.unlockedImageURL else definition.lockedImageURL
  return Achievement(
    apiName = name,
    title = definition.title?.takeIf { it.isNotEmpty() },
    description = unlockedDescription ?: definition.description?.takeIf { it.isNotEmpty() },
    type = type,
    visibility = if (definition.isSecret) {
      AchievementVisibility.HIDDEN
    } else {
      AchievementVisibility.ALWAYS_VISIBLE
    },
    target = if (type == AchievementType.COUNT) definition.target.toDouble() else null,
    bitfieldLength = if (type == AchievementType.BITFIELD) {
      definition.bitfieldLength.toDouble()
    } else {
      null
    },
    iconUrl = icon?.takeIf { it.isNotEmpty() },
    isUnlocked = unlocked,
    unlockedAtMs = unlockedAtMs,
    progress = completedFraction,
  )
}
