package com.margelo.nitro.expopico.leaderboards

import com.bytedance.pico.platformsdk.jni.ppfLeaderboardFilterType

/** The `ppfLeaderboardFilterType` value for this filter. */
internal fun LeaderboardFilter.toPpsFilterType(): Int {
  return when (this) {
    LeaderboardFilter.NONE -> PpsEnum.read("ppfLeaderboard_FilterNone") {
      ppfLeaderboardFilterType.ppfLeaderboard_FilterNone
    }
    LeaderboardFilter.FRIENDS -> PpsEnum.read("ppfLeaderboard_FilterFriends") {
      ppfLeaderboardFilterType.ppfLeaderboard_FilterFriends
    }
  }
}
