"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isRoomsAvailable = isRoomsAvailable;
exports.getRoomsSdkVersion = getRoomsSdkVersion;
exports.getFriendsAndRooms = getFriendsAndRooms;
exports.getNextFriendsAndRooms = getNextFriendsAndRooms;
exports.getRoomInfo = getRoomInfo;
const platform_service_common_1 = require("@expo-pico/platform-service-common");
const PicoRooms_nitro_1 = require("./PicoRooms.nitro");
const PKG = '@expo-pico/rooms';
function native() {
    return (0, platform_service_common_1.resolveHybridObject)('PicoRooms', () => new PicoRooms_nitro_1.PicoRooms());
}
function isRoomsAvailable() {
    return native()?.available ?? false;
}
function getRoomsSdkVersion() {
    return native()?.sdkVersion ?? 'unavailable';
}
/**
 * First page of the signed-in user's friends, each with the room that friend
 * is in. Pass `nextCursor` to {@linkcode getNextFriendsAndRooms} for the rest.
 */
async function getFriendsAndRooms() {
    (0, platform_service_common_1.guardService)(isRoomsAvailable(), PKG, 'getFriendsAndRooms');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'getFriendsAndRooms', native().getFriendsAndRooms());
}
/** The page after the one that returned `cursor`. */
async function getNextFriendsAndRooms(cursor) {
    (0, platform_service_common_1.guardService)(isRoomsAvailable(), PKG, 'getNextFriendsAndRooms');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'getNextFriendsAndRooms', native().getNextFriendsAndRooms(cursor));
}
/**
 * Finds a room by id in the friends-and-rooms feed. PICO has no lookup by
 * room id, so this reads the feed page by page and rejects with `NOT_FOUND`
 * when no friend of the signed-in user is in that room.
 */
async function getRoomInfo(roomId) {
    (0, platform_service_common_1.guardService)(isRoomsAvailable(), PKG, 'getRoomInfo');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'getRoomInfo', native().getRoomInfo(roomId));
}
//# sourceMappingURL=index.js.map