package com.margelo.nitro.expopico.achievements

import com.bytedance.pico.platformsdk.message.AchievementProgress

/** Number of `'1'` characters in the PPS bitfield string. */
internal val AchievementProgress.bitsSet: Int
  get() = bitfield?.count { it == '1' } ?: 0
