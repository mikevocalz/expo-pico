import {
  guardService,
  wrapNativeCall,
  resolveHybridObject,
  NULL_SUBSCRIPTION,
  type Subscription,
} from '@expo-pico/platform-service-common';
import {
  PicoSocial,
  type PresenceOptions,
  type InviteOptions,
  type PicoLaunchDetails,
  type LaunchAppOptions,
  type SocialPageCursor,
} from './PicoSocial.nitro';

export type {
  FriendshipStatus,
  SocialUser,
  SocialPageCursor,
  FriendListResult,
  SentInvite,
  InviteOptions,
  PresenceOptions,
  PicoLaunchType,
  PicoLaunchResult,
  PicoLaunchDetails,
  PicoDestination,
  InvitableUsersResult,
  SentInviteListResult,
  DestinationListResult,
  LaunchAppOptions,
} from './types';

const PKG = '@expo-pico/social';

function native(): PicoSocial | null {
  return resolveHybridObject('PicoSocial', () => new PicoSocial());
}

export function isSocialAvailable(): boolean {
  return native()?.available ?? false;
}

export function getSocialSdkVersion(): string {
  return native()?.sdkVersion ?? 'unavailable';
}

export async function getCurrentUser() {
  guardService(isSocialAvailable(), PKG, 'getCurrentUser');
  return wrapNativeCall(PKG, 'getCurrentUser', native()!.getCurrentUser());
}

/** First page of the signed-in user's friends. Page on with `getNextFriendList`. */
export async function getFriendList() {
  guardService(isSocialAvailable(), PKG, 'getFriendList');
  return wrapNativeCall(PKG, 'getFriendList', native()!.getFriendList());
}

/** The page after the one that returned `cursor`. */
export async function getNextFriendList(cursor: SocialPageCursor) {
  guardService(isSocialAvailable(), PKG, 'getNextFriendList');
  return wrapNativeCall(PKG, 'getNextFriendList', native()!.getNextFriendList(cursor));
}

/** Reads every page of the friend list and reports whether `userId` is in it. */
export async function getFriendshipStatus(userId: string) {
  guardService(isSocialAvailable(), PKG, 'getFriendshipStatus');
  return wrapNativeCall(PKG, 'getFriendshipStatus', native()!.getFriendshipStatus(userId));
}

/**
 * Opens the system friend-request flow for `userId`. Resolves with the boolean
 * PPS returns when the flow is presented. PPS does not report whether the user
 * sent the request.
 */
export async function sendFriendRequest(userId: string) {
  guardService(isSocialAvailable(), PKG, 'sendFriendRequest');
  return wrapNativeCall(PKG, 'sendFriendRequest', native()!.sendFriendRequest(userId));
}

/** Resolves with the boolean PPS returns. */
export async function setPresence(options: PresenceOptions) {
  guardService(isSocialAvailable(), PKG, 'setPresence');
  return wrapNativeCall(PKG, 'setPresence', native()!.setPresence(options));
}

/** Resolves with the boolean PPS returns. */
export async function clearPresence() {
  guardService(isSocialAvailable(), PKG, 'clearPresence');
  return wrapNativeCall(PKG, 'clearPresence', native()!.clearPresence());
}

export async function sendInvites(options: InviteOptions) {
  guardService(isSocialAvailable(), PKG, 'sendInvites');
  return wrapNativeCall(PKG, 'sendInvites', native()!.sendInvites(options));
}

function subscribe(register: (h: PicoSocial) => number): Subscription {
  const hybrid = native();
  if (!hybrid?.available) return NULL_SUBSCRIPTION;
  const id = register(hybrid);
  return { remove: () => hybrid.removeListener(id) };
}

/**
 * Why this app instance was launched — an invite, a deep link, or a normal
 * open. Synchronous and never throws: when PPS is absent it reports a normal
 * launch, so startup code can read it without guarding on availability.
 */
export function getLaunchDetails(): PicoLaunchDetails {
  return (
    native()?.getLaunchDetails() ?? {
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
    }
  );
}

/** First page of the destinations declared in the developer console. */
export async function getDestinations() {
  guardService(isSocialAvailable(), PKG, 'getDestinations');
  return wrapNativeCall(PKG, 'getDestinations', native()!.getDestinations());
}

/** The page after the one that returned `cursor`. */
export async function getNextDestinations(cursor: SocialPageCursor) {
  guardService(isSocialAvailable(), PKG, 'getNextDestinations');
  return wrapNativeCall(PKG, 'getNextDestinations', native()!.getNextDestinations(cursor));
}

/**
 * First page of the users invitable to the current destination.
 * `suggestedUserIds` biases the list and does not filter it.
 */
export async function getInvitableUsers(suggestedUserIds?: string[]) {
  guardService(isSocialAvailable(), PKG, 'getInvitableUsers');
  return wrapNativeCall(PKG, 'getInvitableUsers', native()!.getInvitableUsers(suggestedUserIds));
}

/** The page after the one that returned `cursor`. */
export async function getNextInvitableUsers(cursor: SocialPageCursor) {
  guardService(isSocialAvailable(), PKG, 'getNextInvitableUsers');
  return wrapNativeCall(PKG, 'getNextInvitableUsers', native()!.getNextInvitableUsers(cursor));
}

/** First page of the invites this user has sent. */
export async function getSentInvites() {
  guardService(isSocialAvailable(), PKG, 'getSentInvites');
  return wrapNativeCall(PKG, 'getSentInvites', native()!.getSentInvites());
}

/** The page after the one that returned `cursor`. */
export async function getNextSentInvites(cursor: SocialPageCursor) {
  guardService(isSocialAvailable(), PKG, 'getNextSentInvites');
  return wrapNativeCall(PKG, 'getNextSentInvites', native()!.getNextSentInvites(cursor));
}

/** Launches another PICO app by app id or package name. */
export async function launchApp(options: LaunchAppOptions) {
  guardService(isSocialAvailable(), PKG, 'launchApp');
  return wrapNativeCall(PKG, 'launchApp', native()!.launchApp(options));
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
export function addLaunchDetailsListener(
  listener: (details: PicoLaunchDetails) => void
): Subscription {
  return subscribe((h) => h.addLaunchDetailsListener(listener));
}

export async function launchPresenceInvitePanel() {
  guardService(isSocialAvailable(), PKG, 'launchPresenceInvitePanel');
  return wrapNativeCall(PKG, 'launchPresenceInvitePanel', native()!.launchPresenceInvitePanel());
}

/** Opens the system flow for inviting friends into `roomId`. */
export async function launchInviteUserJoinRoomFlow(roomId: string) {
  guardService(isSocialAvailable(), PKG, 'launchInviteUserJoinRoomFlow');
  return wrapNativeCall(
    PKG,
    'launchInviteUserJoinRoomFlow',
    native()!.launchInviteUserJoinRoomFlow(roomId)
  );
}

/** Opens the system flow for inviting friends into the challenge `challengeId`. */
export async function launchInviteUserJoinChallengeFlow(challengeId: string) {
  guardService(isSocialAvailable(), PKG, 'launchInviteUserJoinChallengeFlow');
  return wrapNativeCall(
    PKG,
    'launchInviteUserJoinChallengeFlow',
    native()!.launchInviteUserJoinChallengeFlow(challengeId)
  );
}

export async function launchStore() {
  guardService(isSocialAvailable(), PKG, 'launchStore');
  return wrapNativeCall(PKG, 'launchStore', native()!.launchStore());
}

export async function shareVideo(videoPath: string, description: string) {
  guardService(isSocialAvailable(), PKG, 'shareVideo');
  return wrapNativeCall(PKG, 'shareVideo', native()!.shareVideo(videoPath, description));
}

export async function shareImages(imagePaths: string[]) {
  guardService(isSocialAvailable(), PKG, 'shareImages');
  return wrapNativeCall(PKG, 'shareImages', native()!.shareImages(imagePaths));
}
