package com.margelo.nitro.expopico.achievements

import com.bytedance.pico.platformsdk.jni.ppfAchievementType

/**
 * The `AchievementType` for a `ppfAchievementType` value, as carried on
 * `AchievementDefinition.type`. `TypeUnknown`, and any value PPS adds
 * later, is `UNKNOWN`.
 */
internal fun AchievementType.Companion.fromPpsType(type: Int): AchievementType {
  val simple = PpsEnum.read("ppfAchievement_TypeSimple") {
    ppfAchievementType.ppfAchievement_TypeSimple
  }
  val count = PpsEnum.read("ppfAchievement_TypeCount") {
    ppfAchievementType.ppfAchievement_TypeCount
  }
  val bitfield = PpsEnum.read("ppfAchievement_TypeBitfield") {
    ppfAchievementType.ppfAchievement_TypeBitfield
  }
  return when (type) {
    simple -> AchievementType.SIMPLE
    count -> AchievementType.COUNT
    bitfield -> AchievementType.BITFIELD
    else -> AchievementType.UNKNOWN
  }
}
