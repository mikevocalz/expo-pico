package com.margelo.nitro.expopico.leaderboards

import com.bytedance.pico.platformsdk.message.Leaderboard as PpsLeaderboard

/**
 * The PPS message as the JS `Leaderboard`, or `null` when PPS sent it
 * without an API name. Nothing else identifies a board to the other calls.
 */
internal fun PpsLeaderboard.toLeaderboard(): Leaderboard? {
  val name = apiName
  if (name.isNullOrEmpty()) return null
  return Leaderboard(
    apiName = name,
    id = id?.toString(),
    destinationApiName = destinationApiName?.takeIf { it.isNotEmpty() },
    destinationDisplayName = destinationDisplayName?.takeIf { it.isNotEmpty() },
    destinationDeeplinkMessage = destinationDeeplinkMessage?.takeIf { it.isNotEmpty() },
  )
}
