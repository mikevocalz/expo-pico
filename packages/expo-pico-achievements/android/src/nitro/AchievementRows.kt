package com.margelo.nitro.expopico.achievements

import com.bytedance.pico.platformsdk.message.AchievementDefinition
import com.bytedance.pico.platformsdk.message.AchievementProgress

/** Joins PPS definitions to PPS progress rows on `name`. */
internal object AchievementRows {
  /**
   * One row per live definition, in definition order. A definition without a
   * name cannot be addressed by any call, and an archived one is retired from
   * the catalogue, so both are left out.
   */
  fun join(
    definitions: List<AchievementDefinition>,
    progress: List<AchievementProgress>,
  ): List<AchievementRow> {
    val progressByName = progress.associateBy { it.name }
    return definitions.mapNotNull { definition ->
      val name = definition.name
      if (name.isNullOrEmpty() || definition.isArchived) return@mapNotNull null
      return@mapNotNull AchievementRow(
        name = name,
        definition = definition,
        progress = progressByName[name],
      )
    }
  }
}
