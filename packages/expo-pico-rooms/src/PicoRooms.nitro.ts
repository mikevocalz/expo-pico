import { Android, type HybridObject } from 'react-native-nitro-modules';

/**
 * A room, as the PICO friends-and-rooms feed describes it.
 *
 * Every field comes from the PPS `RoomInfo` message. An optional field is
 * absent when PPS sent none. Returned by {@linkcode PicoRooms.getRoomInfo} and
 * carried on {@linkcode FriendAndRoom.room}.
 */
export interface RoomInfo {
  /** The room's 64-bit id, as a decimal string. */
  roomId: string;
  /** Id of the app the room belongs to. */
  applicationId?: string;
  name?: string;
  description?: string;
  /** Room type as PPS sends it. PICO publishes no names for the values. */
  type?: number;
  /** Capacity of the room. */
  maxUsers?: number;
  /** Join policy as PPS sends it. PICO publishes no names for the values. */
  joinPolicy?: number;
  isLocked?: boolean;
}

/**
 * The friend on a {@linkcode FriendAndRoom} entry.
 *
 * @see {@linkcode FriendAndRoom.user}
 */
export interface RoomFriend {
  /** The friend's PICO open user id. */
  userId: string;
  displayName?: string;
  avatarUrl?: string;
}

/**
 * One entry of the friends-and-rooms feed: a friend and the room that friend
 * is in.
 *
 * @see {@linkcode FriendsAndRoomsPage.entries}
 */
export interface FriendAndRoom {
  /** Absent when PPS sent no user, or a user without an id. */
  // Named `user` because `friend` is a C++ keyword and Nitro generates a C++
  // struct field from this name.
  user?: RoomFriend;
  /** Absent when the friend is not in a room, or PPS sent a room without an id. */
  room?: RoomInfo;
}

/**
 * Position of the next page of the friends-and-rooms feed.
 *
 * Take it from {@linkcode FriendsAndRoomsPage.nextCursor} and pass it to
 * {@linkcode PicoRooms.getNextFriendsAndRooms} unchanged.
 */
export interface FriendsAndRoomsCursor {
  /** The 64-bit id PPS continues from, as a decimal string. */
  nextId: string;
  /** Request parameters PPS returned for the next page. */
  bodyParams: string;
}

/**
 * One page of the friends-and-rooms feed.
 *
 * @see {@linkcode PicoRooms.getFriendsAndRooms}
 */
export interface FriendsAndRoomsPage {
  entries: FriendAndRoom[];
  /** Present when PPS reports another page. */
  nextCursor?: FriendsAndRoomsCursor;
}

/**
 * Read access to the PICO friends-and-rooms feed.
 *
 * Android only: PICO OS is Android. On other platforms `new PicoRooms()`
 * throws, and the package's resolver turns that into its native-absent default.
 */
@Android({ language: 'kotlin', implementation: { className: 'HybridPicoRooms' } })
export declare class PicoRooms extends HybridObject {
  constructor();

  /** False when the PICO friend service is not in this build. */
  readonly available: boolean;
  readonly sdkVersion: string;

  /**
   * First page of the signed-in user's friends, each with the room that
   * friend is in.
   */
  getFriendsAndRooms(): Promise<FriendsAndRoomsPage>;
  /** The page after the one that returned `cursor`. */
  getNextFriendsAndRooms(cursor: FriendsAndRoomsCursor): Promise<FriendsAndRoomsPage>;
  /**
   * Finds a room by id in the friends-and-rooms feed, reading every page
   * until it matches.
   *
   * @throws `NOT_FOUND` when no friend of the signed-in user is in that room.
   */
  getRoomInfo(roomId: string): Promise<RoomInfo>;
}

export * from '#nitro/PicoRooms';
