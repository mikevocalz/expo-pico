// The Nitro spec is the single definition of these shapes; this module keeps
// the `./types` import path that callers and the package barrel use.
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
} from './PicoLeaderboards.nitro';
