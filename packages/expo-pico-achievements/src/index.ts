import {
  guardService,
  wrapNativeCall,
  resolveHybridObject,
  NULL_SUBSCRIPTION,
  type Subscription,
} from '@expo-pico/platform-service-common';
import { PicoAchievements, type AchievementUnlockedEvent } from './PicoAchievements.nitro';

export type {
  Achievement,
  AchievementType,
  AchievementVisibility,
  AchievementUnlockedEvent,
  UnlockAchievementResult,
  AddCountResult,
  AddBitfieldResult,
} from './types';

const PKG = '@expo-pico/achievements';

function native(): PicoAchievements | null {
  return resolveHybridObject('PicoAchievements', () => new PicoAchievements());
}

export function isAchievementsAvailable(): boolean {
  return native()?.available ?? false;
}

export function getAchievementsSdkVersion(): string {
  return native()?.sdkVersion ?? 'unavailable';
}

export async function getAllAchievements() {
  guardService(isAchievementsAvailable(), PKG, 'getAllAchievements');
  return wrapNativeCall(PKG, 'getAllAchievements', native()!.getAllAchievements());
}

export async function getUnlockedAchievements() {
  guardService(isAchievementsAvailable(), PKG, 'getUnlockedAchievements');
  return wrapNativeCall(PKG, 'getUnlockedAchievements', native()!.getUnlockedAchievements());
}

export async function getAchievementProgress(apiNames: string[]) {
  guardService(isAchievementsAvailable(), PKG, 'getAchievementProgress');
  return wrapNativeCall(PKG, 'getAchievementProgress', native()!.getAchievementProgress(apiNames));
}

export async function unlockAchievement(apiName: string) {
  guardService(isAchievementsAvailable(), PKG, 'unlockAchievement');
  return wrapNativeCall(PKG, 'unlockAchievement', native()!.unlockAchievement(apiName));
}

export async function addAchievementCount(apiName: string, count: number) {
  guardService(isAchievementsAvailable(), PKG, 'addAchievementCount');
  return wrapNativeCall(PKG, 'addAchievementCount', native()!.addAchievementCount(apiName, count));
}

export async function addAchievementBitfield(apiName: string, bits: string) {
  guardService(isAchievementsAvailable(), PKG, 'addAchievementBitfield');
  return wrapNativeCall(
    PKG,
    'addAchievementBitfield',
    native()!.addAchievementBitfield(apiName, bits)
  );
}

/**
 * Calls `listener` when a write made through this package reports that it
 * unlocked an achievement. PPS pushes no unlock event, so an unlock made
 * anywhere else never reaches it.
 */
export function addAchievementUnlockedListener(
  listener: (event: AchievementUnlockedEvent) => void
): Subscription {
  const hybrid = native();
  if (!hybrid?.available) return NULL_SUBSCRIPTION;
  const id = hybrid.addAchievementUnlockedListener(listener);
  return { remove: () => hybrid.removeAchievementUnlockedListener(id) };
}
