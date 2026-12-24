package com.margelo.nitro.expopico.leaderboards

import com.margelo.nitro.core.Promise
import com.pico.pps.sdk.leaderboard.ILeaderboardClient
import com.pico.pps.sdk.leaderboard.LeaderboardClient

/**
 * `PicoLeaderboards` over `com.pico.pps:platform-service-leaderboard`.
 *
 * Each method is one `ILeaderboardClient` call and returns what that call
 * returned. The three entry reads take page size before page index, and PPS
 * pages by index, so `pageToken` is the page index as a string.
 */
class HybridPicoLeaderboards : HybridPicoLeaderboardsSpec() {

  private val client: ILeaderboardClient?
    get() {
      if (!PicoPps.sdkPresent) return null
      val context = PicoPps.context() ?: return null
      try {
        return LeaderboardClient.getLeaderboardClient(context)
      } catch (_: Throwable) {
        return null
      }
    }

  override val available: Boolean
    get() = client != null

  override val sdkVersion: String
    get() = if (PicoPps.sdkPresent) PPS_VERSION else ""

  /** `getLeaderboardArray("")`: an empty name asks for every board the app declares. */
  override fun getAllLeaderboards(): Promise<Array<Leaderboard>> {
    val leaderboards = client
      ?: return Promise.rejected(PicoPps.unavailable("getAllLeaderboards"))
    return Promise.async {
      leaderboards.getLeaderboardArray("")
        .await("getAllLeaderboards")
        .leaderboardList
        .orEmpty()
        .mapNotNull { it.toLeaderboard() }
        .toTypedArray()
    }
  }

  /** `getEntries(name, pageSize, pageIdx, filter, startAt)`. */
  override fun getEntries(
    apiName: String,
    options: GetEntriesOptions?,
  ): Promise<LeaderboardEntryPage> {
    val leaderboards = client ?: return Promise.rejected(PicoPps.unavailable("getEntries"))
    return Promise.async {
      val pageIndex = pageIndex(options?.pageToken)
      val filter = (options?.filter ?: LeaderboardFilter.NONE).toPpsFilterType()
      val startAt = (options?.startAt ?: LeaderboardStartAt.CENTERED_ON_VIEWER).toPpsStartAt()
      leaderboards
        .getEntries(apiName, pageSize(options?.pageSize), pageIndex, filter, startAt)
        .await("getEntries")
        .toLeaderboardEntryPage(pageIndex)
    }
  }

  /** `getEntriesByIds(name, pageSize, pageIdx, startAt, userIds)`. */
  override fun getEntriesByIds(
    apiName: String,
    userIds: Array<String>,
    options: GetEntriesByIdsOptions?,
  ): Promise<LeaderboardEntryPage> {
    val leaderboards = client ?: return Promise.rejected(PicoPps.unavailable("getEntriesByIds"))
    return Promise.async {
      val pageIndex = pageIndex(options?.pageToken)
      val startAt = (options?.startAt ?: LeaderboardStartAt.TOP).toPpsStartAt()
      leaderboards
        .getEntriesByIds(apiName, pageSize(options?.pageSize), pageIndex, startAt, userIds.toList())
        .await("getEntriesByIds")
        .toLeaderboardEntryPage(pageIndex)
    }
  }

  /** `getEntriesAfterRank(name, pageSize, pageIdx, afterRank)`. */
  override fun getEntriesAfterRank(
    apiName: String,
    afterRank: Double,
    options: LeaderboardPageOptions?,
  ): Promise<LeaderboardEntryPage> {
    val leaderboards = client
      ?: return Promise.rejected(PicoPps.unavailable("getEntriesAfterRank"))
    return Promise.async {
      val pageIndex = pageIndex(options?.pageToken)
      leaderboards
        .getEntriesAfterRank(apiName, pageSize(options?.pageSize), pageIndex, afterRank.toLong())
        .await("getEntriesAfterRank")
        .toLeaderboardEntryPage(pageIndex)
    }
  }

  /**
   * `writeEntry`, or `writeEntryWithSupplementaryMetric` when a metric is
   * given. PPS has two methods where the JS API has one optional field. Both
   * answer with a `Boolean` and nothing else, so that is what this resolves.
   */
  override fun writeScore(
    apiName: String,
    score: Double,
    options: WriteScoreOptions?,
  ): Promise<Boolean> {
    val leaderboards = client ?: return Promise.rejected(PicoPps.unavailable("writeScore"))
    val extra = options?.extraData?.toByteArray(Charsets.UTF_8) ?: ByteArray(0)
    val force = options?.forceUpdate ?: false
    val supplementary = options?.supplementaryMetric
    return Promise.async {
      if (supplementary != null) {
        return@async leaderboards
          .writeEntryWithSupplementaryMetric(
            apiName,
            score.toLong(),
            supplementary.toLong(),
            extra,
            force,
          )
          .await("writeScore")
      }
      return@async leaderboards.writeEntry(apiName, score.toLong(), extra, force).await("writeScore")
    }
  }

  private fun pageSize(requested: Double?): Int = requested?.toInt() ?: DEFAULT_PAGE_SIZE

  /** The page index a `pageToken` names. A missing token is the first page. */
  private fun pageIndex(token: String?): Int {
    if (token == null) return 0
    val index = token.toIntOrNull()
    require(index != null && index >= 0) {
      "INVALID_ARGUMENT: pageToken '$token' is not a nextPageToken from a previous page"
    }
    return index
  }

  // Nitro V1: the spec bridge reads this Companion (backs JS `new PicoLeaderboards()`).
  companion object : HybridPicoLeaderboardsSpec.Companion {
    override fun constructor(): HybridPicoLeaderboards = HybridPicoLeaderboards()

    /**
     * This package's PPS service version. Kept in step with
     * `PPS_SERVICE_VERSIONS` in expo-pico-core's `plugin/src/ppsArtifacts.ts`.
     */
    const val PPS_VERSION = "1.1.2"

    /** Page size when the caller sets none. */
    const val DEFAULT_PAGE_SIZE = 20
  }
}
