package com.margelo.nitro.expopico.achievements

import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.Promise
import com.margelo.nitro.core.callAndForget
import com.bytedance.pico.platformsdk.message.AchievementDefinition
import com.bytedance.pico.platformsdk.message.AchievementProgress
import com.pico.pps.sdk.achievement.AchievementClient
import com.pico.pps.sdk.achievement.IArchievementClient
import java.util.concurrent.ConcurrentHashMap

/**
 * `PicoAchievements` over `com.pico.pps:platform-service-achievement`.
 *
 * PPS splits achievements across two calls that this API presents as one:
 * definitions (title, target, type) and the player's progress against them.
 * An `Achievement` is a definition joined to its progress row on `name`.
 *
 * The interface is spelled `IArchievementClient` in the published artifact.
 */
class HybridPicoAchievements : HybridPicoAchievementsSpec() {

  private val client: IArchievementClient?
    get() {
      if (!PicoPps.sdkPresent) return null
      val context = PicoPps.context() ?: return null
      try {
        return AchievementClient.getArchievementClient(context)
      } catch (_: Throwable) {
        return null
      }
    }

  override val available: Boolean
    get() = client != null

  override val sdkVersion: String
    get() = if (PicoPps.sdkPresent) PPS_VERSION else ""

  /** Every page of `getAllDefinitions` and of `getAllProgress`, joined. */
  override fun getAllAchievements(): Promise<Array<Achievement>> {
    val achievements = client
      ?: return Promise.rejected(PicoPps.unavailable("getAllAchievements"))
    return Promise.async {
      readAll(achievements, "getAllAchievements").map { it.toAchievement() }.toTypedArray()
    }
  }

  /** Unlock state is on the progress rows, so this joins before it filters. */
  override fun getUnlockedAchievements(): Promise<Array<Achievement>> {
    val achievements = client
      ?: return Promise.rejected(PicoPps.unavailable("getUnlockedAchievements"))
    return Promise.async {
      readAll(achievements, "getUnlockedAchievements")
        .filter { it.progress?.isUnlocked == true }
        .map { it.toAchievement() }
        .toTypedArray()
    }
  }

  /** `getDefinitionsByName` and `getProgressByName`, joined. */
  override fun getAchievementProgress(apiNames: Array<String>): Promise<Array<Achievement>> {
    val achievements = client
      ?: return Promise.rejected(PicoPps.unavailable("getAchievementProgress"))
    return Promise.async {
      readByName(achievements, apiNames, "getAchievementProgress")
        .map { it.toAchievement() }
        .toTypedArray()
    }
  }

  /**
   * `unlock(name, extraData)`. The JS API has no extra-data argument, so the
   * blob is sent empty. `AchievementUpdate` carries `justUnlocked` and the
   * name; the unlock time is read back.
   */
  override fun unlockAchievement(apiName: String): Promise<UnlockAchievementResult> {
    val achievements = client
      ?: return Promise.rejected(PicoPps.unavailable("unlockAchievement"))
    return Promise.async {
      val update = achievements.unlock(apiName, ByteArray(0)).await("unlockAchievement")
      val row = readBack(achievements, apiName, update.justUnlocked, "unlockAchievement")
      UnlockAchievementResult(
        apiName = apiName,
        justUnlocked = update.justUnlocked,
        unlockedAtMs = row.unlockedAtMs,
      )
    }
  }

  /** `addCount(name, count, extraData)`, then the count and target read back. */
  override fun addAchievementCount(apiName: String, count: Double): Promise<AddCountResult> {
    val achievements = client
      ?: return Promise.rejected(PicoPps.unavailable("addAchievementCount"))
    return Promise.async {
      val update = achievements.addCount(apiName, count.toLong(), ByteArray(0))
        .await("addAchievementCount")
      val row = readBack(achievements, apiName, update.justUnlocked, "addAchievementCount")
      val progress = row.progress
        ?: throw AchievementReadbackException(apiName, "progress")
      AddCountResult(
        apiName = apiName,
        currentCount = progress.count.toDouble(),
        targetCount = row.definition.target.toDouble(),
        justUnlocked = update.justUnlocked,
      )
    }
  }

  /**
   * `addFields(name, fields, extraData)`, where `fields` is a string of
   * '0' and '1' characters, then the bits read back.
   */
  override fun addAchievementBitfield(
    apiName: String,
    bitfield: String,
  ): Promise<AddBitfieldResult> {
    val achievements = client
      ?: return Promise.rejected(PicoPps.unavailable("addAchievementBitfield"))
    return Promise.async {
      val update = achievements.addFields(apiName, bitfield, ByteArray(0))
        .await("addAchievementBitfield")
      val row = readBack(achievements, apiName, update.justUnlocked, "addAchievementBitfield")
      val progress = row.progress
        ?: throw AchievementReadbackException(apiName, "progress")
      AddBitfieldResult(
        apiName = apiName,
        currentBitsSet = progress.bitsSet.toDouble(),
        totalBits = row.definition.bitfieldLength.toDouble(),
        justUnlocked = update.justUnlocked,
      )
    }
  }

  /**
   * `IArchievementClient` is request and response only: PPS pushes no unlock
   * event. A write made through this object that reports `justUnlocked`
   * calls these listeners. An unlock made anywhere else does not.
   */
  override fun addAchievementUnlockedListener(
    listener: Callback<(event: AchievementUnlockedEvent) -> Unit>
  ): Double {
    listenerCounter += 1.0
    unlockListeners[listenerCounter] = listener
    return listenerCounter
  }

  override fun removeAchievementUnlockedListener(id: Double) {
    unlockListeners.remove(id)
  }

  // Added and removed on the JS thread, read on the thread a write settles
  // on. ConcurrentHashMap keeps the snapshot in emitUnlocked consistent.
  private val unlockListeners =
    ConcurrentHashMap<Double, Callback<(AchievementUnlockedEvent) -> Unit>>()
  private var listenerCounter: Double = 0.0

  private fun emitUnlocked(apiName: String, unlockedAtMs: Double?) {
    val event = AchievementUnlockedEvent(apiName = apiName, unlockedAtMs = unlockedAtMs)
    unlockListeners.values.toList().forEach { it.callAndForget(event) }
  }

  /**
   * Reads one achievement after a write so the result carries real state.
   *
   * The write has landed by now, so listeners hear about a `justUnlocked`
   * whether or not this read works. A failed read rethrows, and a read that
   * returns no definition throws [AchievementReadbackException]: the caller
   * gets a rejection and never a result with made-up counters.
   */
  private suspend fun readBack(
    achievements: IArchievementClient,
    apiName: String,
    justUnlocked: Boolean,
    label: String,
  ): AchievementRow {
    val row: AchievementRow?
    try {
      row = readByName(achievements, arrayOf(apiName), "$label/readback").firstOrNull()
    } catch (t: Throwable) {
      if (justUnlocked) emitUnlocked(apiName, null)
      throw t
    }
    if (justUnlocked) emitUnlocked(apiName, row?.unlockedAtMs)
    return row ?: throw AchievementReadbackException(apiName, "definition")
  }

  /** Every page of definitions and every page of progress, joined. */
  private suspend fun readAll(achievements: IArchievementClient, label: String): List<AchievementRow> {
    val definitions = mutableListOf<AchievementDefinition>()
    var page = 0
    while (true) {
      val list = achievements.getAllDefinitions(page, PAGE_SIZE).await("$label/definitions")
      val items = list.achievementDefinitionList.orEmpty()
      definitions += items
      if (!list.hasNext || items.isEmpty()) break
      page += 1
    }
    val progress = mutableListOf<AchievementProgress>()
    page = 0
    while (true) {
      val list = achievements.getAllProgress(page, PAGE_SIZE).await("$label/progress")
      val items = list.achievementProgressList.orEmpty()
      progress += items
      if (!list.hasNext || items.isEmpty()) break
      page += 1
    }
    return AchievementRows.join(definitions, progress)
  }

  /** Definitions and progress rows for the given names, joined. */
  private suspend fun readByName(
    achievements: IArchievementClient,
    apiNames: Array<String>,
    label: String,
  ): List<AchievementRow> {
    val definitions = achievements.getDefinitionsByName(apiNames)
      .await("$label/definitions")
      .achievementDefinitionList
      .orEmpty()
    val progress = achievements.getProgressByName(apiNames)
      .await("$label/progress")
      .achievementProgressList
      .orEmpty()
    return AchievementRows.join(definitions, progress)
  }

  // Nitro V1: the spec bridge reads this Companion (backs JS `new PicoAchievements()`).
  companion object : HybridPicoAchievementsSpec.Companion {
    override fun constructor(): HybridPicoAchievements = HybridPicoAchievements()

    /**
     * This package's PPS service version. Kept in step with
     * `PPS_SERVICE_VERSIONS` in expo-pico-core's `plugin/src/ppsArtifacts.ts`.
     */
    const val PPS_VERSION = "1.1.2"

    /** `getAllDefinitions` / `getAllProgress` page size. `hasNext` is followed. */
    const val PAGE_SIZE = 50
  }
}
