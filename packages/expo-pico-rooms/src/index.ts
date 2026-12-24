import {
  guardService,
  wrapNativeCall,
  resolveHybridObject,
} from '@expo-pico/platform-service-common';
import { PicoRooms, type FriendsAndRoomsCursor } from './PicoRooms.nitro';

export type {
  RoomInfo,
  RoomFriend,
  FriendAndRoom,
  FriendsAndRoomsCursor,
  FriendsAndRoomsPage,
} from './types';

const PKG = '@expo-pico/rooms';

function native(): PicoRooms | null {
  return resolveHybridObject('PicoRooms', () => new PicoRooms());
}

export function isRoomsAvailable(): boolean {
  return native()?.available ?? false;
}

export function getRoomsSdkVersion(): string {
  return native()?.sdkVersion ?? 'unavailable';
}

/**
 * First page of the signed-in user's friends, each with the room that friend
 * is in. Pass `nextCursor` to {@linkcode getNextFriendsAndRooms} for the rest.
 */
export async function getFriendsAndRooms() {
  guardService(isRoomsAvailable(), PKG, 'getFriendsAndRooms');
  return wrapNativeCall(PKG, 'getFriendsAndRooms', native()!.getFriendsAndRooms());
}

/** The page after the one that returned `cursor`. */
export async function getNextFriendsAndRooms(cursor: FriendsAndRoomsCursor) {
  guardService(isRoomsAvailable(), PKG, 'getNextFriendsAndRooms');
  return wrapNativeCall(PKG, 'getNextFriendsAndRooms', native()!.getNextFriendsAndRooms(cursor));
}

/**
 * Finds a room by id in the friends-and-rooms feed. PICO has no lookup by
 * room id, so this reads the feed page by page and rejects with `NOT_FOUND`
 * when no friend of the signed-in user is in that room.
 */
export async function getRoomInfo(roomId: string) {
  guardService(isRoomsAvailable(), PKG, 'getRoomInfo');
  return wrapNativeCall(PKG, 'getRoomInfo', native()!.getRoomInfo(roomId));
}
