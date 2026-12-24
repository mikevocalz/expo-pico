package com.margelo.nitro.expopico.leaderboards

import com.bytedance.pico.platformsdk.jni.ppfLeaderboardStartAt

/** The `ppfLeaderboardStartAt` value for this start position. */
internal fun LeaderboardStartAt.toPpsStartAt(): Int {
  return when (this) {
    LeaderboardStartAt.TOP -> PpsEnum.read("ppfLeaderboard_StartAtTop") {
      ppfLeaderboardStartAt.ppfLeaderboard_StartAtTop
    }
    LeaderboardStartAt.CENTERED_ON_VIEWER ->
      PpsEnum.read("ppfLeaderboard_StartAtCenteredOnViewer") {
        ppfLeaderboardStartAt.ppfLeaderboard_StartAtCenteredOnViewer
      }
    LeaderboardStartAt.CENTERED_ON_VIEWER_OR_TOP ->
      PpsEnum.read("ppfLeaderboard_StartAtCenteredOnViewerOrTop") {
        ppfLeaderboardStartAt.ppfLeaderboard_StartAtCenteredOnViewerOrTop
      }
  }
}
