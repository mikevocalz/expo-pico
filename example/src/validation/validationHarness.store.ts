import { create } from 'zustand';
import { getPicoRuntimeInfo, getPicoTargetProfile, getSpatialMode } from '@expo-pico/core';
import {
  getContainerType,
  getSpaceState,
  getSpatialCapabilities,
  getSpatialSdkVersion,
} from '@expo-pico/spatial';
import { getAccountSdkVersion, isAccountAvailable } from '@expo-pico/account';
import { getIapSdkVersion, isIapAvailable } from '@expo-pico/iap';
import {
  getNotificationPermissionStatus,
  getNotificationsSdkVersion,
  isNotificationsAvailable,
} from '@expo-pico/notifications';
import { getSubscriptionSdkVersion, isSubscriptionAvailable } from '@expo-pico/subscription';
import { getRoomsSdkVersion, isRoomsAvailable } from '@expo-pico/rooms';
import { getSocialSdkVersion, isSocialAvailable } from '@expo-pico/social';
import { getAchievementsSdkVersion, isAchievementsAvailable } from '@expo-pico/achievements';
import { getLeaderboardsSdkVersion, isLeaderboardsAvailable } from '@expo-pico/leaderboards';

import type { ValidationEnvironment } from './catalog';

export type EvidenceStatus = 'pass' | 'block' | 'deferred';

export type ActionState = {
  status: 'idle' | 'running' | EvidenceStatus;
  summary: string;
  detail?: string;
  at?: string;
};

export type EvidenceEntry = {
  id: string;
  packageId: string;
  action: string;
  runtime: ValidationEnvironment;
  status: EvidenceStatus;
  summary: string;
  detail?: string;
  at: string;
};

export type EnvironmentSnapshot = {
  runtimeInfo: ReturnType<typeof getPicoRuntimeInfo>;
  spatial: {
    mode: ReturnType<typeof getSpatialMode>;
    targetProfile: ReturnType<typeof getPicoTargetProfile>;
    spaceState: ReturnType<typeof getSpaceState>;
    containerType: ReturnType<typeof getContainerType>;
    capabilities: ReturnType<typeof getSpatialCapabilities>;
    sdkVersion: ReturnType<typeof getSpatialSdkVersion>;
  };
  availability: {
    account: boolean;
    iap: boolean;
    notifications: boolean;
    subscription: boolean;
    rooms: boolean;
    social: boolean;
    achievements: boolean;
    leaderboards: boolean;
  };
  versions: {
    account: string;
    iap: string;
    notifications: string;
    subscription: string;
    rooms: string;
    social: string;
    achievements: string;
    leaderboards: string;
  };
  notificationPermission: string;
};

export type InputState = {
  iapSkus: string;
  purchaseToken: string;
  subscriptionSkus: string;
  entitlementSku: string;
  roomId: string;
  socialUserId: string;
  presenceRichText: string;
  presenceDestination: string;
  inviteDestination: string;
  inviteUserIds: string;
  achievementIds: string;
  achievementApiName: string;
  achievementCount: string;
  achievementBits: string;
  leaderboardApiName: string;
  leaderboardAfterRank: string;
  leaderboardScore: string;
};

export const defaultInputs: InputState = {
  iapSkus: 'coins_100,premium_upgrade',
  purchaseToken: 'purchase-token-demo',
  subscriptionSkus: 'premium_monthly,premium_yearly',
  entitlementSku: 'premium_monthly',
  roomId: 'room-demo',
  socialUserId: 'friend-demo',
  presenceRichText: 'Validation in progress',
  presenceDestination: 'demo-destination',
  inviteDestination: 'demo-destination',
  inviteUserIds: 'friend-a,friend-b',
  achievementIds: 'first_win,combo_count,bitfield_master',
  achievementApiName: 'first_win',
  achievementCount: '1',
  achievementBits: '1010',
  leaderboardApiName: 'daily-score',
  leaderboardAfterRank: '10',
  leaderboardScore: '42',
};

export function collectEnvironmentSnapshot(): EnvironmentSnapshot {
  return {
    runtimeInfo: getPicoRuntimeInfo(),
    spatial: {
      mode: getSpatialMode(),
      targetProfile: getPicoTargetProfile(),
      spaceState: getSpaceState(),
      containerType: getContainerType(),
      capabilities: getSpatialCapabilities(),
      sdkVersion: getSpatialSdkVersion(),
    },
    availability: {
      account: isAccountAvailable(),
      iap: isIapAvailable(),
      notifications: isNotificationsAvailable(),
      subscription: isSubscriptionAvailable(),
      rooms: isRoomsAvailable(),
      social: isSocialAvailable(),
      achievements: isAchievementsAvailable(),
      leaderboards: isLeaderboardsAvailable(),
    },
    versions: {
      account: getAccountSdkVersion(),
      iap: getIapSdkVersion(),
      notifications: getNotificationsSdkVersion(),
      subscription: getSubscriptionSdkVersion(),
      rooms: getRoomsSdkVersion(),
      social: getSocialSdkVersion(),
      achievements: getAchievementsSdkVersion(),
      leaderboards: getLeaderboardsSdkVersion(),
    },
    notificationPermission: getNotificationPermissionStatus(),
  };
}

const EVIDENCE_LIMIT = 120;
let nextEvidenceId = 0;

interface ValidationState {
  environment: EnvironmentSnapshot;
  inputs: InputState;
  actionStates: Record<string, ActionState>;
  /** Newest first, capped at {@link EVIDENCE_LIMIT} entries. */
  evidenceLog: EvidenceEntry[];
  /** Re-reads every availability and version getter and returns the snapshot. */
  refreshEnvironment: () => EnvironmentSnapshot;
  updateInput: <K extends keyof InputState>(key: K, value: InputState[K]) => void;
  setActionState: (key: string, state: ActionState) => void;
  appendEvidence: (entry: Omit<EvidenceEntry, 'id' | 'at'>) => void;
  /** Drops the evidence log and every action result. */
  clearEvidence: () => void;
}

/** The harness's session state. In memory only: evidence is exported, not kept. */
export const useValidationStore = create<ValidationState>((set) => ({
  environment: collectEnvironmentSnapshot(),
  inputs: defaultInputs,
  actionStates: {},
  evidenceLog: [],
  refreshEnvironment: () => {
    const environment = collectEnvironmentSnapshot();
    set({ environment });
    return environment;
  },
  updateInput: (key, value) => set((state) => ({ inputs: { ...state.inputs, [key]: value } })),
  setActionState: (key, actionState) =>
    set((state) => ({ actionStates: { ...state.actionStates, [key]: actionState } })),
  appendEvidence: (entry) =>
    set((state) => {
      const next: EvidenceEntry = {
        ...entry,
        id: `e-${nextEvidenceId++}`,
        at: new Date().toISOString(),
      };
      return { evidenceLog: [next, ...state.evidenceLog].slice(0, EVIDENCE_LIMIT) };
    }),
  clearEvidence: () => set({ evidenceLog: [], actionStates: {} }),
}));
