import { type GetEntriesByIdsOptions, type GetEntriesOptions, type LeaderboardPageOptions, type WriteScoreOptions } from './PicoLeaderboards.nitro';
export type { Leaderboard, LeaderboardEntry, LeaderboardEntryPage, LeaderboardFilter, LeaderboardStartAt, LeaderboardPageOptions, GetEntriesOptions, GetEntriesByIdsOptions, WriteScoreOptions, } from './types';
export declare function isLeaderboardsAvailable(): boolean;
export declare function getLeaderboardsSdkVersion(): string;
export declare function getAllLeaderboards(): Promise<import("./PicoLeaderboards.nitro").Leaderboard[]>;
export declare function getEntries(apiName: string, options?: GetEntriesOptions): Promise<import("./PicoLeaderboards.nitro").LeaderboardEntryPage>;
/** One page of a board, limited to the given PICO open user ids. */
export declare function getEntriesByIds(apiName: string, userIds: string[], options?: GetEntriesByIdsOptions): Promise<import("./PicoLeaderboards.nitro").LeaderboardEntryPage>;
export declare function getEntriesAfterRank(apiName: string, afterRank: number, options?: LeaderboardPageOptions): Promise<import("./PicoLeaderboards.nitro").LeaderboardEntryPage>;
/** Resolves what PPS answers: whether the write updated the board. */
export declare function writeScore(apiName: string, score: number, options?: WriteScoreOptions): Promise<boolean>;
//# sourceMappingURL=index.d.ts.map