import { type HybridObject } from 'react-native-nitro-modules';
/**
 * Whether a user is in the signed-in user's friend list, as returned by
 * {@link PicoSocial.getFriendshipStatus}. PICO reports no pending or blocked
 * state to an app.
 */
export type FriendshipStatus = 'friends' | 'not-friends';
/**
 * A PICO user, as the friend and social services describe one.
 *
 * Every field comes from the PPS `OpenUserInfo` message. An optional field is
 * absent when PPS sent none.
 */
export interface SocialUser {
    /** The user's PICO open user id. */
    userId: string;
    displayName?: string;
    avatarUrl?: string;
    /** Presence status as PPS sends it. PICO publishes no names for the values. */
    presenceStatus?: number;
    /** Whether the user's current session accepts joins. */
    isJoinable?: boolean;
    /** Api name of the destination the user is at. */
    presenceDestinationApiName?: string;
    presenceLobbySessionId?: string;
    presenceMatchSessionId?: string;
    /** The `extra` string the user's app set with its presence. */
    presenceExtra?: string;
    presenceDeepLinkMessage?: string;
    /** Package name of the app the user is in. */
    presencePackage?: string;
}
/**
 * Position of the next page of a paged list.
 *
 * Take it from a page's `nextCursor` and pass it unchanged to the matching
 * `getNext…` method.
 */
export interface SocialPageCursor {
    /** The 64-bit id PPS continues from, as a decimal string. */
    nextId: string;
    /** Request parameters PPS returned for the next page. */
    bodyParams: string;
}
/** A page of the signed-in user's friends. */
export interface FriendListResult {
    friends: SocialUser[];
    /** Present when PPS reports another page. */
    nextCursor?: SocialPageCursor;
}
/** A travel destination declared in the PICO developer console. */
export interface PicoDestination {
    apiName: string;
    displayName?: string;
    deepLinkMessage?: string;
}
/**
 * An invite the signed-in user sent. Every field comes from the PPS
 * `SentInviteInfo` message and is absent when PPS sent none.
 */
export interface SentInvite {
    /** The invite's 64-bit id, as a decimal string. */
    id?: string;
    isActive?: boolean;
    lobbySessionId?: string;
    matchSessionId?: string;
    destination?: PicoDestination;
    recipient?: SocialUser;
}
export interface InviteOptions {
    destinationApiName: string;
    /** Open user ids of the users to invite. */
    userIds: string[];
}
/**
 * The presence PPS shows the signed-in user's friends. A field left out is not
 * sent.
 */
export interface PresenceOptions {
    /** Whether friends can join the user's current session. */
    isJoinable: boolean;
    /** Api name of a destination declared in the developer console. */
    destinationApiName?: string;
    lobbySessionId?: string;
    matchSessionId?: string;
    /** Free-form string delivered to friends with the presence. */
    extra?: string;
}
/** Why the app was launched. `normal` means the user opened it directly. */
export type PicoLaunchType = 'unknown' | 'normal' | 'invite' | 'coordinated' | 'deeplink';
/** Outcome of a coordinated/invite launch. */
export type PicoLaunchResult = 'unknown' | 'success' | 'failed-room-full' | 'failed-game-already-started' | 'failed-room-not-found' | 'failed-user-declined' | 'failed-other';
/**
 * Why this app instance was launched.
 *
 * Read synchronously — PPS returns it from a getter, not a Task, because the
 * launch intent is already resolved by the time the app runs.
 */
export interface PicoLaunchDetails {
    launchType: PicoLaunchType;
    launchResult: PicoLaunchResult;
    launchSource: string;
    deepLinkMessage: string;
    destinationApiName: string;
    trackingId: string;
    lobbySessionId: string;
    matchSessionId: string;
    extra: string;
    clientAction: string;
}
/** A page of users who can be invited to the current destination. */
export interface InvitableUsersResult {
    users: SocialUser[];
    /** Present when PPS reports another page. */
    nextCursor?: SocialPageCursor;
}
/** A page of invites this user has sent. */
export interface SentInviteListResult {
    invites: SentInvite[];
    /** Present when PPS reports another page. */
    nextCursor?: SocialPageCursor;
}
/** A page of destinations declared in the developer console. */
export interface DestinationListResult {
    destinations: PicoDestination[];
    /** Present when PPS reports another page. */
    nextCursor?: SocialPageCursor;
}
/** Target for {@link PicoSocial.launchApp}. Give an app id or a package name. */
export interface LaunchAppOptions {
    targetAppId?: string;
    targetPackageName?: string;
    deepLinkMessage?: string;
}
export declare class PicoSocial extends HybridObject {
    constructor();
    readonly available: boolean;
    readonly sdkVersion: string;
    /** The signed-in user's own record. */
    getCurrentUser(): Promise<SocialUser>;
    /** First page of the signed-in user's friends. */
    getFriendList(): Promise<FriendListResult>;
    /** The page after the one that returned `cursor`. */
    getNextFriendList(cursor: SocialPageCursor): Promise<FriendListResult>;
    /** Reads every page of the friend list and reports whether `userId` is in it. */
    getFriendshipStatus(userId: string): Promise<FriendshipStatus>;
    /**
     * Opens the system friend-request flow for `userId`. Resolves with the
     * boolean PPS returns when the flow is presented. PPS does not report
     * whether the user sent the request.
     */
    sendFriendRequest(userId: string): Promise<boolean>;
    /** Resolves with the boolean PPS returns. */
    setPresence(options: PresenceOptions): Promise<boolean>;
    /** Resolves with the boolean PPS returns. */
    clearPresence(): Promise<boolean>;
    sendInvites(options: InviteOptions): Promise<SentInvite[]>;
    /** Why this app instance was launched. Synchronous; never throws. */
    getLaunchDetails(): PicoLaunchDetails;
    /** First page of the destinations declared in the developer console. */
    getDestinations(): Promise<DestinationListResult>;
    /** The page after the one that returned `cursor`. */
    getNextDestinations(cursor: SocialPageCursor): Promise<DestinationListResult>;
    /**
     * First page of the users invitable to the current destination.
     * `suggestedUserIds` biases the list and does not filter it.
     */
    getInvitableUsers(suggestedUserIds?: string[]): Promise<InvitableUsersResult>;
    /** The page after the one that returned `cursor`. */
    getNextInvitableUsers(cursor: SocialPageCursor): Promise<InvitableUsersResult>;
    /** First page of the invites this user has sent. */
    getSentInvites(): Promise<SentInviteListResult>;
    /** The page after the one that returned `cursor`. */
    getNextSentInvites(cursor: SocialPageCursor): Promise<SentInviteListResult>;
    /** Launches another PICO app. Resolves with the raw PPS result string. */
    launchApp(options: LaunchAppOptions): Promise<string>;
    /**
     * Fires when the launch intent changes while the app is running — e.g. the
     * user accepts an invite without the app restarting. PPS holds one callback,
     * so listeners are multiplexed. The native side also hands PPS the launch
     * activity and every `onNewIntent`, without which PPS never sees an intent.
     */
    addLaunchDetailsListener(listener: (details: PicoLaunchDetails) => void): number;
    /** Opens the system invite panel for the current presence. */
    launchPresenceInvitePanel(): Promise<boolean>;
    /** Opens the system flow inviting friends into `roomId`. */
    launchInviteUserJoinRoomFlow(roomId: string): Promise<boolean>;
    /** Opens the system flow inviting friends into the challenge `challengeId`. */
    launchInviteUserJoinChallengeFlow(challengeId: string): Promise<boolean>;
    /** Opens the PICO store. Resolves with the raw PPS result string. */
    launchStore(): Promise<string>;
    /** Shares a video to the PICO social feed. */
    shareVideo(videoPath: string, description: string): Promise<boolean>;
    /** Shares up to a handful of images to the PICO social feed. */
    shareImages(imagePaths: string[]): Promise<boolean>;
    /** Removes a listener registered with {@link PicoSocial.addLaunchDetailsListener}. */
    removeListener(id: number): void;
}
export * from '#nitro/PicoSocial';
//# sourceMappingURL=PicoSocial.nitro.d.ts.map