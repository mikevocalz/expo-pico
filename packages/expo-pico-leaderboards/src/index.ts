import {
  guardService,
  wrapNativeCall,
  resolveHybridObject,
} from '@expo-pico/platform-service-common';
import {
  PicoLeaderboards,
  type GetEntriesByIdsOptions,
  type GetEntriesOptions,
  type LeaderboardPageOptions,
  type WriteScoreOptions,
} from './PicoLeaderboards.nitro';

export type {
  Leaderboard,
  LeaderboardEntry,
  LeaderboardEntryPage,
  LeaderboardFilter,
  LeaderboardStartAt,
  LeaderboardPageOptions,
  GetEntriesOptions,
  GetEntriesByIdsOptions,
  WriteScoreOptions,
} from './types';

const PKG = '@expo-pico/leaderboards';

function native(): PicoLeaderboards | null {
  return resolveHybridObject('PicoLeaderboards', () => new PicoLeaderboards());
}

export function isLeaderboardsAvailable(): boolean {
  return native()?.available ?? false;
}

export function getLeaderboardsSdkVersion(): string {
  return native()?.sdkVersion ?? 'unavailable';
}

export async function getAllLeaderboards() {
  guardService(isLeaderboardsAvailable(), PKG, 'getAllLeaderboards');
  return wrapNativeCall(PKG, 'getAllLeaderboards', native()!.getAllLeaderboards());
}

export async function getEntries(apiName: string, options?: GetEntriesOptions) {
  guardService(isLeaderboardsAvailable(), PKG, 'getEntries');
  return wrapNativeCall(PKG, 'getEntries', native()!.getEntries(apiName, options));
}

/** One page of a board, limited to the given PICO open user ids. */
export async function getEntriesByIds(
  apiName: string,
  userIds: string[],
  options?: GetEntriesByIdsOptions
) {
  guardService(isLeaderboardsAvailable(), PKG, 'getEntriesByIds');
  return wrapNativeCall(
    PKG,
    'getEntriesByIds',
    native()!.getEntriesByIds(apiName, userIds, options)
  );
}

export async function getEntriesAfterRank(
  apiName: string,
  afterRank: number,
  options?: LeaderboardPageOptions
) {
  guardService(isLeaderboardsAvailable(), PKG, 'getEntriesAfterRank');
  return wrapNativeCall(
    PKG,
    'getEntriesAfterRank',
    native()!.getEntriesAfterRank(apiName, afterRank, options)
  );
}

/** Resolves what PPS answers: whether the write updated the board. */
export async function writeScore(apiName: string, score: number, options?: WriteScoreOptions) {
  guardService(isLeaderboardsAvailable(), PKG, 'writeScore');
  return wrapNativeCall(PKG, 'writeScore', native()!.writeScore(apiName, score, options));
}
