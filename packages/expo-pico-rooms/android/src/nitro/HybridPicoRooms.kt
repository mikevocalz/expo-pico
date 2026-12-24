package com.margelo.nitro.expopico.rooms

import com.margelo.nitro.core.Promise
import com.pico.pps.sdk.friend.IFriendClient
import com.pico.pps.sdk.friend.PicoFriendClient

/**
 * `PicoRooms` over `com.pico.pps:platform-service-friend`.
 *
 * PICO publishes no room artifact. The room data PPS has is the
 * friends-and-rooms feed on `IFriendClient`: the signed-in user's friends,
 * each with the room that friend is in. This class reads that feed and does
 * nothing else.
 *
 * `getFriendsAndRooms()` and `getNextFriendsAndRooms(NextInfo)` carry
 * `@Deprecated("Legacy")` in the 1.1.2 artifact, with no replacement named.
 */
class HybridPicoRooms : HybridPicoRoomsSpec() {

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
    get() = friends != null

  override val sdkVersion: String
    get() = if (PicoPps.sdkPresent) PPS_VERSION else ""

  /** First page: `IFriendClient.getFriendsAndRooms()`. */
  override fun getFriendsAndRooms(): Promise<FriendsAndRoomsPage> {
    val client = friends
      ?: return Promise.rejected(PicoPps.unavailable("getFriendsAndRooms"))
    return Promise.async {
      client.getFriendsAndRooms().await("getFriendsAndRooms").toFriendsAndRoomsPage()
    }
  }

  /** Following page: `IFriendClient.getNextFriendsAndRooms(NextInfo)`. */
  override fun getNextFriendsAndRooms(cursor: FriendsAndRoomsCursor): Promise<FriendsAndRoomsPage> {
    val client = friends
      ?: return Promise.rejected(PicoPps.unavailable("getNextFriendsAndRooms"))
    return Promise.async {
      client.getNextFriendsAndRooms(cursor.toNextInfo())
        .await("getNextFriendsAndRooms")
        .toFriendsAndRoomsPage()
    }
  }

  /**
   * PPS has no lookup by room id, so this reads the feed page by page and
   * stops at the first room whose id matches. It can only find a room a
   * friend of the signed-in user is in.
   */
  override fun getRoomInfo(roomId: String): Promise<RoomInfo> {
    val client = friends ?: return Promise.rejected(PicoPps.unavailable("getRoomInfo"))
    return Promise.async {
      var response = client.getFriendsAndRooms().await("getRoomInfo")
      while (true) {
        val match = response.userAndRoomList
          .firstOrNull { it.roomInfo?.id?.toString() == roomId }
          ?.roomInfo
          ?.toRoomInfo()
        if (match != null) return@async match
        val next = response.nextInfo
        if (!next.hasNext) break
        response = client.getNextFriendsAndRooms(next).await("getRoomInfo")
      }
      throw NoSuchElementException(
        "ROOM_NOT_FOUND: no friend is in room '$roomId'. PPS reports a room only " +
          "through the friends-and-rooms feed."
      )
    }
  }

  // Nitro V1: the spec bridge reads this Companion (backs JS `new PicoRooms()`).
  companion object : HybridPicoRoomsSpec.Companion {
    override fun constructor(): HybridPicoRooms = HybridPicoRooms()

    /**
     * This package's PPS service version. Kept in step with
     * `PPS_SERVICE_VERSIONS` in expo-pico-core's `plugin/src/ppsArtifacts.ts`.
     */
    const val PPS_VERSION = "1.1.2"
  }
}
