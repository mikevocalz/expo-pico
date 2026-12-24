import { type Subscription } from '@expo-pico/platform-service-common';
import { type PresenceOptions, type InviteOptions, type PicoLaunchDetails, type LaunchAppOptions, type SocialPageCursor } from './PicoSocial.nitro';
export type { FriendshipStatus, SocialUser, SocialPageCursor, FriendListResult, SentInvite, InviteOptions, PresenceOptions, PicoLaunchType, PicoLaunchResult, PicoLaunchDetails, PicoDestination, InvitableUsersResult, SentInviteListResult, DestinationListResult, LaunchAppOptions, } from './types';
export declare function isSocialAvailable(): boolean;
export declare function getSocialSdkVersion(): string;
export declare function getCurrentUser(): Promise<import("./PicoSocial.nitro").SocialUser>;
/** First page of the signed-in user's friends. Page on with `getNextFriendList`. */
export declare function getFriendList(): Promise<import("./PicoSocial.nitro").FriendListResult>;
/** The page after the one that returned `cursor`. */
export declare function getNextFriendList(cursor: SocialPageCursor): Promise<import("./PicoSocial.nitro").FriendListResult>;
/** Reads every page of the friend list and reports whether `userId` is in it. */
export declare function getFriendshipStatus(userId: string): Promise<import("./PicoSocial.nitro").FriendshipStatus>;
/**
 * Opens the system friend-request flow for `userId`. Resolves with the boolean
 * PPS returns when the flow is presented. PPS does not report whether the user
 * sent the request.
 */
export declare function sendFriendRequest(userId: string): Promise<boolean>;
/** Resolves with the boolean PPS returns. */
export declare function setPresence(options: PresenceOptions): Promise<boolean>;
/** Resolves with the boolean PPS returns. */
export declare function clearPresence(): Promise<boolean>;
export declare function sendInvites(options: InviteOptions): Promise<import("./PicoSocial.nitro").SentInvite[]>;
/**
 * Why this app instance was launched — an invite, a deep link, or a normal
 * open. Synchronous and never throws: when PPS is absent it reports a normal
 * launch, so startup code can read it without guarding on availability.
 */
export declare function getLaunchDetails(): PicoLaunchDetails;
/** First page of the destinations declared in the developer console. */
export declare function getDestinations(): Promise<import("./PicoSocial.nitro").DestinationListResult>;
/** The page after the one that returned `cursor`. */
export declare function getNextDestinations(cursor: SocialPageCursor): Promise<import("./PicoSocial.nitro").DestinationListResult>;
/**
 * First page of the users invitable to the current destination.
 * `suggestedUserIds` biases the list and does not filter it.
 */
export declare function getInvitableUsers(suggestedUserIds?: string[]): Promise<import("./PicoSocial.nitro").InvitableUsersResult>;
/** The page after the one that returned `cursor`. */
export declare function getNextInvitableUsers(cursor: SocialPageCursor): Promise<import("./PicoSocial.nitro").InvitableUsersResult>;
/** First page of the invites this user has sent. */
export declare function getSentInvites(): Promise<import("./PicoSocial.nitro").SentInviteListResult>;
/** The page after the one that returned `cursor`. */
export declare function getNextSentInvites(cursor: SocialPageCursor): Promise<import("./PicoSocial.nitro").SentInviteListResult>;
/** Launches another PICO app by app id or package name. */
export declare function launchApp(options: LaunchAppOptions): Promise<string>;
/**
 * Fires when the launch intent changes while the app is running — the user
 * accepting an invite without a restart, for example. Use `getLaunchDetails()`
 * for the intent the app started with.
 *
 * Backed by PPS `ISocialClient.setLaunchIntentChangeCallback`; the native
 * module also feeds intents from `onNewIntent` to PPS. Returns a no-op
 * subscription when PPS is absent.
 */
export declare function addLaunchDetailsListener(listener: (details: PicoLaunchDetails) => void): Subscription;
export declare function launchPresenceInvitePanel(): Promise<boolean>;
/** Opens the system flow for inviting friends into `roomId`. */
export declare function launchInviteUserJoinRoomFlow(roomId: string): Promise<boolean>;
/** Opens the system flow for inviting friends into the challenge `challengeId`. */
export declare function launchInviteUserJoinChallengeFlow(challengeId: string): Promise<boolean>;
export declare function launchStore(): Promise<string>;
export declare function shareVideo(videoPath: string, description: string): Promise<boolean>;
export declare function shareImages(imagePaths: string[]): Promise<boolean>;
//# sourceMappingURL=index.d.ts.map