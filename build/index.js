"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isSocialAvailable = isSocialAvailable;
exports.getSocialSdkVersion = getSocialSdkVersion;
exports.getCurrentUser = getCurrentUser;
exports.getFriendList = getFriendList;
exports.getFriendshipStatus = getFriendshipStatus;
exports.sendFriendRequest = sendFriendRequest;
exports.setPresence = setPresence;
exports.clearPresence = clearPresence;
exports.sendInvites = sendInvites;
exports.getLaunchDetails = getLaunchDetails;
exports.getDestinations = getDestinations;
exports.getInvitableUsers = getInvitableUsers;
exports.getSentInvites = getSentInvites;
exports.launchApp = launchApp;
exports.addLaunchDetailsListener = addLaunchDetailsListener;
exports.launchPresenceInvitePanel = launchPresenceInvitePanel;
exports.launchInviteUserJoinRoomFlow = launchInviteUserJoinRoomFlow;
exports.launchStore = launchStore;
exports.shareVideo = shareVideo;
exports.shareImages = shareImages;
const platform_service_common_1 = require("@expo-pico/platform-service-common");
const PicoSocial_nitro_1 = require("./PicoSocial.nitro");
const PKG = '@expo-pico/social';
function native() {
    return (0, platform_service_common_1.resolveHybridObject)('PicoSocial', () => new PicoSocial_nitro_1.PicoSocial());
}
function isSocialAvailable() {
    return native()?.available ?? false;
}
function getSocialSdkVersion() {
    return native()?.sdkVersion ?? 'unavailable';
}
async function getCurrentUser() {
    (0, platform_service_common_1.guardService)(isSocialAvailable(), PKG, 'getCurrentUser');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'getCurrentUser', native().getCurrentUser());
}
async function getFriendList(pageSize, pageToken) {
    (0, platform_service_common_1.guardService)(isSocialAvailable(), PKG, 'getFriendList');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'getFriendList', native().getFriendList(pageSize, pageToken));
}
async function getFriendshipStatus(userId) {
    (0, platform_service_common_1.guardService)(isSocialAvailable(), PKG, 'getFriendshipStatus');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'getFriendshipStatus', native().getFriendshipStatus(userId));
}
async function sendFriendRequest(userId) {
    (0, platform_service_common_1.guardService)(isSocialAvailable(), PKG, 'sendFriendRequest');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'sendFriendRequest', native().sendFriendRequest(userId));
}
async function setPresence(options) {
    (0, platform_service_common_1.guardService)(isSocialAvailable(), PKG, 'setPresence');
    await (0, platform_service_common_1.wrapNativeCall)(PKG, 'setPresence', native().setPresence(options));
}
async function clearPresence() {
    (0, platform_service_common_1.guardService)(isSocialAvailable(), PKG, 'clearPresence');
    await (0, platform_service_common_1.wrapNativeCall)(PKG, 'clearPresence', native().clearPresence());
}
async function sendInvites(options) {
    (0, platform_service_common_1.guardService)(isSocialAvailable(), PKG, 'sendInvites');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'sendInvites', native().sendInvites(options));
}
function subscribe(register) {
    const hybrid = native();
    if (!hybrid?.available)
        return platform_service_common_1.NULL_SUBSCRIPTION;
    const id = register(hybrid);
    return { remove: () => hybrid.removeListener(id) };
}
/**
 * Why this app instance was launched — an invite, a deep link, or a normal
 * open. Synchronous and never throws: when PPS is absent it reports a normal
 * launch, so startup code can read it without guarding on availability.
 */
function getLaunchDetails() {
    return (native()?.getLaunchDetails() ?? {
        launchType: 'normal',
        launchResult: 'unknown',
        launchSource: '',
        deepLinkMessage: '',
        destinationApiName: '',
        trackingId: '',
        lobbySessionId: '',
        matchSessionId: '',
        extra: '',
        clientAction: '',
    });
}
/**
 * Destinations declared in the developer console.
 *
 * Pass the previous result's `nextPageToken` to page. Its absence means there
 * are no further pages, so there is no separate `hasMore` to check.
 */
async function getDestinations(pageToken) {
    (0, platform_service_common_1.guardService)(isSocialAvailable(), PKG, 'getDestinations');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'getDestinations', native().getDestinations(pageToken));
}
/** Users invitable to the current destination. `suggestedUserIds` biases the list. */
async function getInvitableUsers(suggestedUserIds, pageToken) {
    (0, platform_service_common_1.guardService)(isSocialAvailable(), PKG, 'getInvitableUsers');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'getInvitableUsers', native().getInvitableUsers(suggestedUserIds, pageToken));
}
/** Invites this user has already sent. */
async function getSentInvites(pageToken) {
    (0, platform_service_common_1.guardService)(isSocialAvailable(), PKG, 'getSentInvites');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'getSentInvites', native().getSentInvites(pageToken));
}
/** Launches another PICO app by app id or package name. */
async function launchApp(options) {
    (0, platform_service_common_1.guardService)(isSocialAvailable(), PKG, 'launchApp');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'launchApp', native().launchApp(options));
}
/**
 * Fires when the launch intent changes while the app is running — the user
 * accepting an invite without a restart, for example. Use `getLaunchDetails()`
 * for the intent the app started with.
 *
 * Backed by PPS `ISocialClient.setLaunchIntentChangeCallback`; the native
 * module also feeds intents from `onNewIntent` to PPS. Returns a no-op
 * subscription when PPS is absent.
 */
function addLaunchDetailsListener(listener) {
    return subscribe((h) => h.addLaunchDetailsListener(listener));
}
async function launchPresenceInvitePanel() {
    (0, platform_service_common_1.guardService)(isSocialAvailable(), PKG, 'launchPresenceInvitePanel');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'launchPresenceInvitePanel', native().launchPresenceInvitePanel());
}
/** Opens the system flow for inviting friends into `roomId`. */
async function launchInviteUserJoinRoomFlow(roomId) {
    (0, platform_service_common_1.guardService)(isSocialAvailable(), PKG, 'launchInviteUserJoinRoomFlow');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'launchInviteUserJoinRoomFlow', native().launchInviteUserJoinRoomFlow(roomId));
}
async function launchStore() {
    (0, platform_service_common_1.guardService)(isSocialAvailable(), PKG, 'launchStore');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'launchStore', native().launchStore());
}
async function shareVideo(videoPath, description) {
    (0, platform_service_common_1.guardService)(isSocialAvailable(), PKG, 'shareVideo');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'shareVideo', native().shareVideo(videoPath, description));
}
async function shareImages(imagePaths) {
    (0, platform_service_common_1.guardService)(isSocialAvailable(), PKG, 'shareImages');
    return (0, platform_service_common_1.wrapNativeCall)(PKG, 'shareImages', native().shareImages(imagePaths));
}
//# sourceMappingURL=index.js.map