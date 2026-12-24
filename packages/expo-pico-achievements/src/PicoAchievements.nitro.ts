import { Android, type HybridObject } from 'react-native-nitro-modules';

/**
 * The PPS `ppfAchievementType` of a definition. `'unknown'` is PPS's own
 * `TypeUnknown`, and also any value this version of the bridge has no name for.
 */
export type AchievementType = 'simple' | 'count' | 'bitfield' | 'unknown';
export type AchievementVisibility = 'always-visible' | 'hidden';

/**
 * An achievement definition joined to the signed-in player's progress on it.
 *
 * PPS keeps the two apart: `AchievementDefinition` has the title, type and
 * target, and `AchievementProgress` has the player's state. An optional field
 * is absent when PPS sent none.
 */
export interface Achievement {
  apiName: string;
  title?: string;
  /** The unlocked description once unlocked, when the definition has one. */
  description?: string;
  type: AchievementType;
  /** `'hidden'` when the definition is marked secret. */
  visibility: AchievementVisibility;
  /** `'count'` type only: the count that unlocks it. */
  target?: number;
  /** `'bitfield'` type only: the number of bits. */
  bitfieldLength?: number;
  /** The unlocked image once unlocked, the locked image before. */
  iconUrl?: string;
  /** False when PPS has no progress row for the player. */
  isUnlocked: boolean;
  /**
   * Epoch milliseconds. Absent when locked, and when PPS sends no unlock
   * time. PPS does not state the unit of its `unlockTime`: a value below 1e12
   * is read as seconds, because as milliseconds it would fall before 2001.
   */
  unlockedAtMs?: number;
  /**
   * 0 to 1, computed from the progress row. Count: count / target. Bitfield:
   * bits set / length. `1` once unlocked, `0` with no progress row.
   */
  progress: number;
}

export interface UnlockAchievementResult {
  apiName: string;
  /** What PPS answered: whether this call unlocked it. */
  justUnlocked: boolean;
  /** Read back after the write. Absent when PPS sends no unlock time. */
  unlockedAtMs?: number;
}

export interface AddCountResult {
  apiName: string;
  /** The count on the progress row, read back after the write. */
  currentCount: number;
  /** The definition's target. */
  targetCount: number;
  /** What PPS answered: whether this call unlocked it. */
  justUnlocked: boolean;
}

export interface AddBitfieldResult {
  apiName: string;
  /** Bits set on the progress row, read back after the write. */
  currentBitsSet: number;
  /** The definition's bitfield length. */
  totalBits: number;
  /** What PPS answered: whether this call unlocked it. */
  justUnlocked: boolean;
}

/** @see {@linkcode PicoAchievements.addAchievementUnlockedListener} */
export interface AchievementUnlockedEvent {
  apiName: string;
  /** Absent when the read-back failed or PPS sent no unlock time. */
  unlockedAtMs?: number;
}

// Android only: PICO OS is Android. On other platforms `new PicoAchievements()` throws,
// and the package's resolver turns that into its native-absent default.
@Android({ language: 'kotlin', implementation: { className: 'HybridPicoAchievements' } })
export declare class PicoAchievements extends HybridObject {
  constructor();

  readonly available: boolean;
  readonly sdkVersion: string;

  /** Every live definition, joined to the player's progress. Reads every page. */
  getAllAchievements(): Promise<Achievement[]>;
  /** {@linkcode getAllAchievements}, keeping the unlocked ones. */
  getUnlockedAchievements(): Promise<Achievement[]>;
  /** The named achievements, joined to the player's progress. */
  getAchievementProgress(apiNames: string[]): Promise<Achievement[]>;

  /**
   * Unlocks an achievement, then reads it back for the unlock time.
   *
   * @throws `NOT_FOUND` when the write went through and PPS returned no row
   *   for the achievement on the read-back. A read-back that fails rejects
   *   with that failure. In both cases the unlock itself has happened.
   */
  unlockAchievement(apiName: string): Promise<UnlockAchievementResult>;
  /**
   * Adds to a count achievement, then reads the count and target back.
   *
   * @throws `NOT_FOUND` when the write went through and PPS returned no row
   *   for the achievement on the read-back. A read-back that fails rejects
   *   with that failure. In both cases the count has been added.
   */
  addAchievementCount(apiName: string, count: number): Promise<AddCountResult>;
  /**
   * Sets bits on a bitfield achievement, then reads the bits back.
   *
   * @param bitfield A string of `'0'` and `'1'` characters.
   * @throws `NOT_FOUND` when the write went through and PPS returned no row
   *   for the achievement on the read-back. A read-back that fails rejects
   *   with that failure. In both cases the bits have been set.
   */
  addAchievementBitfield(apiName: string, bitfield: string): Promise<AddBitfieldResult>;

  /**
   * Calls `listener` when a write made through this object reports that it
   * unlocked an achievement. PPS pushes no unlock event, so an unlock made
   * anywhere else (the PICO server, another device, another app session)
   * never reaches it.
   *
   * @returns A listener id for {@linkcode removeAchievementUnlockedListener}.
   */
  addAchievementUnlockedListener(listener: (event: AchievementUnlockedEvent) => void): number;
  removeAchievementUnlockedListener(id: number): void;
}

export * from '#nitro/PicoAchievements';
