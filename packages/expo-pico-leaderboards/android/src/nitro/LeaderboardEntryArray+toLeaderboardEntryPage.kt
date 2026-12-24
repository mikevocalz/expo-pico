package com.margelo.nitro.expopico.leaderboards

import com.bytedance.pico.platformsdk.message.LeaderboardEntryArray

/**
 * One page of entries. PPS pages by index, so the token for the next page is
 * `pageIndex + 1`, and it is set only when PPS reports `hasNext`.
 */
internal fun LeaderboardEntryArray.toLeaderboardEntryPage(pageIndex: Int): LeaderboardEntryPage {
  return LeaderboardEntryPage(
    items = entryList.orEmpty().map { it.toLeaderboardEntry() }.toTypedArray(),
    nextPageToken = if (hasNext) (pageIndex + 1).toString() else null,
    totalCount = totalCount.toDouble(),
  )
}
