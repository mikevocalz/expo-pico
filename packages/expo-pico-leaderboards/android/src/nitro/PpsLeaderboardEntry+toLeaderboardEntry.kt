package com.margelo.nitro.expopico.leaderboards

import com.bytedance.pico.platformsdk.message.LeaderboardEntry as PpsLeaderboardEntry

/** The PPS message as the JS `LeaderboardEntry`, field for field. */
internal fun PpsLeaderboardEntry.toLeaderboardEntry(): LeaderboardEntry {
  val player = user
  return LeaderboardEntry(
    rank = rank.toDouble(),
    score = score.toDouble(),
    displayScore = displayScore?.takeIf { it.isNotEmpty() },
    supplementaryMetric = supplementaryMetric.toDouble(),
    extraData = extraData?.takeIf { it.isNotEmpty() }?.toString(Charsets.UTF_8),
    userId = player?.id?.takeIf { it.isNotEmpty() },
    displayName = player?.displayName?.takeIf { it.isNotEmpty() },
    updatedAtMs = PpsEpoch.toMillis(timestamp),
  )
}
