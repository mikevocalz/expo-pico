package com.margelo.nitro.expopico.achievements

import com.bytedance.pico.platformsdk.message.AchievementDefinition
import com.bytedance.pico.platformsdk.message.AchievementProgress

/**
 * One achievement as PPS has it: its API name, its definition, and the
 * signed-in player's progress row. `progress` is `null` when PPS returned
 * no row for the name, which is the case for an achievement the player has
 * not touched.
 */
internal data class AchievementRow(
  val name: String,
  val definition: AchievementDefinition,
  val progress: AchievementProgress?,
)
