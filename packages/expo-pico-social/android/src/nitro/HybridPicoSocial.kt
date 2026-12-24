package com.margelo.nitro.expopico.social

import com.margelo.nitro.core.Callback
import com.margelo.nitro.core.callAndForget
import com.margelo.nitro.core.Promise
import java.util.concurrent.ConcurrentHashMap
import com.pico.pps.sdk.friend.IFriendClient
import com.pico.pps.sdk.friend.PicoFriendClient
import com.pico.pps.sdk.social.ISocialClient
import com.pico.pps.sdk.social.InviteOptions as PpsInviteOptions
import com.pico.pps.sdk.social.PicoSocialClient

/**
 * `PicoSocial` backed by `platform-service-social` and
 * `platform-service-friend`.
 *
 * - Friends, invitable users, sent invites and destinations are paged lists.
 *   PPS pages with a `NextInfo` cursor and a separate `getNext…` call per
 *   list, and this class has one method for each.
 * - `IFriendClient` has six methods and none of them accepts, declines,
 *   removes, blocks or unblocks, and none lists pending requests. PICO routes
 *   that through a system flow, which `launchFriendRequestFlow(userId)`
 *   opens, so this class has no method for them.
 * - Presence, invites, app launch and sharing go through `ISocialClient`.
 *
 * Every result is what PPS returned. A field PPS left unset is absent in JS.
 */
class HybridPicoSocial : HybridPicoSocialSpec() {

  private val social: ISocialClient?
    get() {
      if (!PicoPps.sdkPresent) return null
      val context = PicoPps.context() ?: return null
      try {
        return PicoSocialClient.getSocialClient(context)
      } catch (_: Throwable) {
        return null
      }
    }

  private val friends: IFriendClient?
    get() {
      if (!PicoPps.sdkPresent) return null
      val context = PicoPps.context() ?: return null
      try {
        return PicoFriendClient.getFriendClient(context)
      } catch (_: Throwable) {
        return null
      }
    }

  override val available: Boolean
    get() = social != null && friends != null

  override val sdkVersion: String
    get() = if (PicoPps.sdkPresent) PPS_VERSION else ""

  /**
   * The signed-in user, read from the friend service's account lookup.
   *
   * `loadAccountInfo(emptyList())` resolves to the caller's own record. The
   * friend client has no dedicated "me" call, and going through
   * `ISignInClient` would mean depending on `@expo-pico/account`.
   *
   * The artifact marks `loadAccountInfo` `@Deprecated("Legacy")` without
   * naming a replacement, and nothing else on `IFriendClient` returns
   * account records.
   */
  override fun getCurrentUser(): Promise<SocialUser> {
    val friend = friends ?: return Promise.rejected(PicoPps.unavailable("getCurrentUser"))
    return Promise.async {
      friend.loadAccountInfo(emptyList()).await("getCurrentUser")
        .firstOrNull()
        ?.toSocialUser()
        ?: throw IllegalStateException("NOT_SIGNED_IN: no account information is available")
    }
  }

  /** First page: `IFriendClient.getFriends()`. */
  override fun getFriendList(): Promise<FriendListResult> {
    val friend = friends ?: return Promise.rejected(PicoPps.unavailable("getFriendList"))
    return Promise.async {
      friend.getFriends().await("getFriendList").toFriendListResult()
    }
  }

  /** Following page: `IFriendClient.getNextFriendList(NextInfo)`. */
  override fun getNextFriendList(cursor: SocialPageCursor): Promise<FriendListResult> {
    val friend = friends ?: return Promise.rejected(PicoPps.unavailable("getNextFriendList"))
    return Promise.async {
      friend.getNextFriendList(cursor.toNextInfo())
        .await("getNextFriendList")
        .toFriendListResult()
    }
  }

  /**
   * PPS has no per-user status query and no pending-request list, so this
   * reads the friend list page by page and stops at the first match. It
   * answers NOT_FRIENDS only after the last page.
   */
  override fun getFriendshipStatus(userId: String): Promise<FriendshipStatus> {
    val friend = friends ?: return Promise.rejected(PicoPps.unavailable("getFriendshipStatus"))
    return Promise.async {
      var response = friend.getFriends().await("getFriendshipStatus")
      while (true) {
        if (response.friendList.orEmpty().any { it.openUid == userId }) {
          return@async FriendshipStatus.FRIENDS
        }
        val next = response.nextInfo
        if (next == null || !next.hasNext) break
        response = friend.getNextFriendList(next).await("getFriendshipStatus")
      }
      FriendshipStatus.NOT_FRIENDS
    }
  }

  /**
   * Opens the system friend-request flow and resolves with the boolean
   * `launchFriendRequestFlow` returns. The task settles when the flow is
   * presented, so the value does not say whether the user sent the request.
   */
  override fun sendFriendRequest(userId: String): Promise<Boolean> {
    val friend = friends ?: return Promise.rejected(PicoPps.unavailable("sendFriendRequest"))
    return Promise.async {
      friend.launchFriendRequestFlow(userId).await("sendFriendRequest")
    }
  }

  /**
   * PPS models presence as "joinable, at this destination, in this session".
   * Resolves with the boolean `ISocialClient.setPresence` returns.
   */
  override fun setPresence(options: PresenceOptions): Promise<Boolean> {
    val socialClient = social ?: return Promise.rejected(PicoPps.unavailable("setPresence"))
    return Promise.async {
      socialClient.setPresence(options.toPpsPresenceOptions()).await("setPresence")
    }
  }

  override fun clearPresence(): Promise<Boolean> {
    val socialClient = social ?: return Promise.rejected(PicoPps.unavailable("clearPresence"))
    return Promise.async {
      socialClient.clearPresence().await("clearPresence")
    }
  }

  /** `ISocialClient.sendInvites(userIds, destinationApiName)`. */
  override fun sendInvites(options: InviteOptions): Promise<Array<SentInvite>> {
    val socialClient = social ?: return Promise.rejected(PicoPps.unavailable("sendInvites"))
    return Promise.async {
      socialClient.sendInvites(options.userIds.toList(), options.destinationApiName)
        .await("sendInvites")
        .map { it.toSentInvite() }
        .toTypedArray()
    }
  }

  /**
   * The one callback PPS offers is `setLaunchIntentChangeCallback`, which
   * `SocialLaunchDetails` registers
   * once per process. This instance claims its sink on construction and fans
   * each change out to the JS listeners registered here. PPS has no call to
   * uninstall the callback, so removal only drops the local listener.
   *
   * The map is read on the PPS callback thread and written from JS, hence the
   * concurrent map; listeners removed during an in-flight emission may still
   * receive that one event.
   */
  private val launchListeners =
    ConcurrentHashMap<Double, Callback<(PicoLaunchDetails) -> Unit>>()

  private val launchSink: (PicoLaunchDetails) -> Unit = { details ->
    launchListeners.values.forEach { it.callAndForget(details) }
  }

  init {
    SocialLaunchDetails.sink = launchSink
    SocialLaunchDetails.attach()
  }

  override fun addLaunchDetailsListener(
    listener: Callback<(details: PicoLaunchDetails) -> Unit>
  ): Double {
    SocialLaunchDetails.attach()
    val id = nextListenerId()
    launchListeners[id] = listener
    return id
  }

  override fun removeListener(id: Double) {
    launchListeners.remove(id)
  }

  private var listenerCounter: Double = 0.0

  private fun nextListenerId(): Double {
    listenerCounter += 1.0
    return listenerCounter
  }

  /**
   * Synchronous by design: PPS returns `LaunchDetails` from a getter, not a
   * `Task`, because the launch intent is resolved before the app runs.
   *
   * Falls back to an all-empty `normal`/`unknown` record when PPS is absent,
   * so a caller can read it unconditionally at startup without a guard. That
   * is the honest default: an app with no launch intent was opened normally.
   */
  override fun getLaunchDetails(): PicoLaunchDetails = SocialLaunchDetails.read()

  /** First page: `ISocialClient.getDestinations()`. */
  override fun getDestinations(): Promise<DestinationListResult> {
    val socialClient = social ?: return Promise.rejected(PicoPps.unavailable("getDestinations"))
    return Promise.async {
      socialClient.getDestinations().await("getDestinations").toDestinationListResult()
    }
  }

  /** Following page: `ISocialClient.getNextDestinationListPage(NextInfo)`. */
  override fun getNextDestinations(cursor: SocialPageCursor): Promise<DestinationListResult> {
    val socialClient = social
      ?: return Promise.rejected(PicoPps.unavailable("getNextDestinations"))
    return Promise.async {
      socialClient.getNextDestinationListPage(cursor.toNextInfo())
        .await("getNextDestinations")
        .toDestinationListResult()
    }
  }

  /**
   * First page: `ISocialClient.getInvitableUsers(InviteOptions)`.
   * `suggestedUserIds` is PPS's `InviteOptions(suggestedUser)`, a bias on the
   * returned list. The result can include users not in it.
   */
  override fun getInvitableUsers(suggestedUserIds: Array<String>?): Promise<InvitableUsersResult> {
    val socialClient = social
      ?: return Promise.rejected(PicoPps.unavailable("getInvitableUsers"))
    // The constructor is private; PPS exposes a builder.
    val builder = PpsInviteOptions.Builder()
    suggestedUserIds?.let { builder.setSuggestedUser(it.toList()) }
    return Promise.async {
      socialClient.getInvitableUsers(builder.build())
        .await("getInvitableUsers")
        .toInvitableUsersResult()
    }
  }

  /** Following page: `ISocialClient.getNextInvitableUsersList(NextInfo)`. */
  override fun getNextInvitableUsers(cursor: SocialPageCursor): Promise<InvitableUsersResult> {
    val socialClient = social
      ?: return Promise.rejected(PicoPps.unavailable("getNextInvitableUsers"))
    return Promise.async {
      socialClient.getNextInvitableUsersList(cursor.toNextInfo())
        .await("getNextInvitableUsers")
        .toInvitableUsersResult()
    }
  }

  /** First page: `ISocialClient.getSentInvites()`. */
  override fun getSentInvites(): Promise<SentInviteListResult> {
    val socialClient = social ?: return Promise.rejected(PicoPps.unavailable("getSentInvites"))
    return Promise.async {
      socialClient.getSentInvites().await("getSentInvites").toSentInviteListResult()
    }
  }

  /** Following page: `ISocialClient.getNextSentInvitesListPage(NextInfo)`. */
  override fun getNextSentInvites(cursor: SocialPageCursor): Promise<SentInviteListResult> {
    val socialClient = social
      ?: return Promise.rejected(PicoPps.unavailable("getNextSentInvites"))
    return Promise.async {
      socialClient.getNextSentInvitesListPage(cursor.toNextInfo())
        .await("getNextSentInvites")
        .toSentInviteListResult()
    }
  }

  /**
   * PPS has `launchApp` and `launchAppByAppId` taking the same options type.
   * A non-empty `targetAppId` selects the second.
   */
  override fun launchApp(options: LaunchAppOptions): Promise<String> {
    val socialClient = social ?: return Promise.rejected(PicoPps.unavailable("launchApp"))
    val ppsOptions = options.toPpsLaunchAppOptions()
    return Promise.async {
      if (options.targetAppId.isNullOrEmpty()) {
        socialClient.launchApp(ppsOptions).await("launchApp")
      } else {
        socialClient.launchAppByAppId(ppsOptions).await("launchApp")
      }
    }
  }

  override fun launchPresenceInvitePanel(): Promise<Boolean> {
    val socialClient = social
      ?: return Promise.rejected(PicoPps.unavailable("launchPresenceInvitePanel"))
    return Promise.async {
      socialClient.launchPresenceInvitePanel().await("launchPresenceInvitePanel")
    }
  }

  override fun launchInviteUserJoinRoomFlow(roomId: String): Promise<Boolean> {
    val socialClient = social
      ?: return Promise.rejected(PicoPps.unavailable("launchInviteUserJoinRoomFlow"))
    return Promise.async {
      socialClient.launchInviteUserJoinRoomFlow(roomId).await("launchInviteUserJoinRoomFlow")
    }
  }

  override fun launchInviteUserJoinChallengeFlow(challengeId: String): Promise<Boolean> {
    val socialClient = social
      ?: return Promise.rejected(PicoPps.unavailable("launchInviteUserJoinChallengeFlow"))
    return Promise.async {
      socialClient.launchInviteUserJoinChallengeFlow(challengeId)
        .await("launchInviteUserJoinChallengeFlow")
    }
  }

  override fun launchStore(): Promise<String> {
    val socialClient = social ?: return Promise.rejected(PicoPps.unavailable("launchStore"))
    return Promise.async {
      socialClient.launchStore().await("launchStore")
    }
  }

  override fun shareVideo(videoPath: String, description: String): Promise<Boolean> {
    val socialClient = social ?: return Promise.rejected(PicoPps.unavailable("shareVideo"))
    return Promise.async {
      socialClient.shareVideo(videoPath, description).await("shareVideo")
    }
  }

  override fun shareImages(imagePaths: Array<String>): Promise<Boolean> {
    val socialClient = social ?: return Promise.rejected(PicoPps.unavailable("shareImages"))
    return Promise.async {
      socialClient.shareImages(imagePaths.toList()).await("shareImages")
    }
  }

  // Nitro V1: the spec bridge reads this Companion (backs JS `new PicoSocial()`).
  companion object : HybridPicoSocialSpec.Companion {
    override fun constructor(): HybridPicoSocial = HybridPicoSocial()

    /**
     * This package's PPS service version. Kept in step with
     * `PPS_SERVICE_VERSIONS` in expo-pico-core's `plugin/src/ppsArtifacts.ts`.
     */
    const val PPS_VERSION = "1.1.2"
  }
}
