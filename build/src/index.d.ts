import { type FriendsAndRoomsCursor } from './PicoRooms.nitro';
export type { RoomInfo, RoomFriend, FriendAndRoom, FriendsAndRoomsCursor, FriendsAndRoomsPage, } from './types';
export declare function isRoomsAvailable(): boolean;
export declare function getRoomsSdkVersion(): string;
/**
 * First page of the signed-in user's friends, each with the room that friend
 * is in. Pass `nextCursor` to {@linkcode getNextFriendsAndRooms} for the rest.
 */
export declare function getFriendsAndRooms(): Promise<import("./PicoRooms.nitro").FriendsAndRoomsPage>;
/** The page after the one that returned `cursor`. */
export declare function getNextFriendsAndRooms(cursor: FriendsAndRoomsCursor): Promise<import("./PicoRooms.nitro").FriendsAndRoomsPage>;
/**
 * Finds a room by id in the friends-and-rooms feed. PICO has no lookup by
 * room id, so this reads the feed page by page and rejects with `NOT_FOUND`
 * when no friend of the signed-in user is in that room.
 */
export declare function getRoomInfo(roomId: string): Promise<import("./PicoRooms.nitro").RoomInfo>;
//# sourceMappingURL=index.d.ts.map