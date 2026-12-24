import { type HybridObject } from 'react-native-nitro-modules';
/**
 * Which players a board read covers. PPS has these two and a user-id filter,
 * which {@linkcode PicoLeaderboards.getEntriesByIds} uses.
 */
export type LeaderboardFilter = 'none' | 'friends';
/**
 * Where a board read starts.
 *
 * - `'top'`: rank 1.
 * - `'centered-on-viewer'`: around the signed-in player.
 * - `'centered-on-viewer-or-top'`: around the signed-in player, or rank 1 when
 *   that player has no entry.
 */
export type LeaderboardStartAt = 'top' | 'centered-on-viewer' | 'centered-on-viewer-or-top';
/**
 * A leaderboard the app declares in the PICO developer console.
 *
 * Every field comes from the PPS `Leaderboard` message, which carries no
 * title and no sort order. An optional field is absent when PPS sent none.
 */
export interface Leaderboard {
    apiName: string;
    /** The board's 64-bit id, as a decimal string. */
    id?: string;
    /** API name of the destination linked to the board. */
    destinationApiName?: string;
    /** Display name of the destination linked to the board. */
    destinationDisplayName?: string;
    destinationDeeplinkMessage?: string;
}
/**
 * One row of a leaderboard, as the PPS `LeaderboardEntry` message has it.
 *
 * No field marks the signed-in player's own row. Compare `userId` with
 * `getUserProfile().userId` from `@expo-pico/account`, or read that player's
 * row with {@linkcode PicoLeaderboards.getEntriesByIds}.
 */
export interface LeaderboardEntry {
    rank: number;
    score: number;
    /** The score formatted by PPS for display. */
    displayScore?: string;
    /** `0` when the entry has none. PPS sends a plain integer either way. */
    supplementaryMetric: number;
    /** The bytes written with the score, decoded as UTF-8. Absent when empty. */
    extraData?: string;
    /** Absent when PPS sent the entry without a user. */
    userId?: string;
    displayName?: string;
    /**
     * When the entry was written, in epoch milliseconds. Absent when PPS sends
     * `0`. PPS does not state the unit of its `timestamp`: a value below 1e12
     * is read as seconds, because as milliseconds it would fall before 2001.
     */
    updatedAtMs?: number;
}
/** One page of leaderboard rows. */
export interface LeaderboardEntryPage {
    items: LeaderboardEntry[];
    /** Present when PPS reports another page. Pass it back as `pageToken`. */
    nextPageToken?: string;
    /** The number of entries PPS reports for the whole read. */
    totalCount: number;
}
export interface LeaderboardPageOptions {
    /** Defaults to 20. */
    pageSize?: number;
    /** `nextPageToken` of the previous page. Omit for the first page. */
    pageToken?: string;
}
export interface GetEntriesOptions {
    /** Defaults to `'none'`, the global board. */
    filter?: LeaderboardFilter;
    /** Defaults to `'centered-on-viewer'`. */
    startAt?: LeaderboardStartAt;
    /** Defaults to 20. */
    pageSize?: number;
    /** `nextPageToken` of the previous page. Omit for the first page. */
    pageToken?: string;
}
export interface GetEntriesByIdsOptions {
    /** Defaults to `'top'`. */
    startAt?: LeaderboardStartAt;
    /** Defaults to 20. */
    pageSize?: number;
    /** `nextPageToken` of the previous page. Omit for the first page. */
    pageToken?: string;
}
export interface WriteScoreOptions {
    /** Up to 2048 bytes once encoded as UTF-8. */
    extraData?: string;
    supplementaryMetric?: number;
    /** Write the score even when it is worse than the stored one. */
    forceUpdate?: boolean;
}
/**
 * The PICO leaderboard service.
 *
 * Android only: PICO OS is Android. On other platforms `new PicoLeaderboards()`
 * throws, and the package's resolver turns that into its native-absent default.
 */
export declare class PicoLeaderboards extends HybridObject {
    constructor();
    /** False when the PICO leaderboard service is not in this build. */
    readonly available: boolean;
    readonly sdkVersion: string;
    /** Every leaderboard the app declares. */
    getAllLeaderboards(): Promise<Leaderboard[]>;
    /**
     * One page of a board.
     *
     * @throws `INVALID_ARGUMENT` when `pageToken` did not come from a previous page.
     */
    getEntries(apiName: string, options?: GetEntriesOptions): Promise<LeaderboardEntryPage>;
    /**
     * One page of a board, limited to the given players.
     *
     * @param userIds PICO open user ids.
     * @throws `INVALID_ARGUMENT` when `pageToken` did not come from a previous page.
     */
    getEntriesByIds(apiName: string, userIds: string[], options?: GetEntriesByIdsOptions): Promise<LeaderboardEntryPage>;
    /**
     * One page of a board, starting below `afterRank`.
     *
     * @throws `INVALID_ARGUMENT` when `pageToken` did not come from a previous page.
     */
    getEntriesAfterRank(apiName: string, afterRank: number, options?: LeaderboardPageOptions): Promise<LeaderboardEntryPage>;
    /**
     * Writes the signed-in player's score. `score` and `supplementaryMetric`
     * are sent as 64-bit integers, so a fraction is dropped.
     *
     * @returns What PPS answers: whether the write updated the board.
     */
    writeScore(apiName: string, score: number, options?: WriteScoreOptions): Promise<boolean>;
}
export * from '#nitro/PicoLeaderboards';
//# sourceMappingURL=PicoLeaderboards.nitro.d.ts.map