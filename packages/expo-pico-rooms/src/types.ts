// The Nitro spec in PicoRooms.nitro.ts is the single source of these types;
// this module re-exports them under the path the package has always used.
export type {
  RoomInfo,
  RoomFriend,
  FriendAndRoom,
  FriendsAndRoomsCursor,
  FriendsAndRoomsPage,
  PicoRooms,
} from './PicoRooms.nitro';
