// Wrapper over @expo-pico/spatial: window container properties, Full Space,
// eye gaze and body tracking, all backed by the public PICO Spatial SDK 6
// artifacts. Each helper degrades when its surface is unavailable: listeners
// stay quiet, snapshot getters resolve null, async calls resolve to false.

import { getPicoCapabilities, refreshPicoCapabilities } from './picoCapabilities';

export type Subscription = { remove: () => void };

const NULL_SUB: Subscription = { remove: () => {} };

let spatialModuleCache: any | null | undefined;

function spatial(): any | null {
  if (spatialModuleCache !== undefined) return spatialModuleCache;
  try {
    spatialModuleCache = require('@expo-pico/spatial');
  } catch {
    spatialModuleCache = null;
  }
  return spatialModuleCache;
}

let warnedTable: Record<string, boolean> = {};
function warnOnce(feature: string, reason: string) {
  if (warnedTable[feature]) return;
  warnedTable[feature] = true;

  console.warn(`[pico/spatial] ${feature}: ${reason}`);
}

// ───────── Window container ─────────

/** Sizes are in dp. `widthDp` and `heightDp` go together. */
export type WindowProperties = {
  widthDp?: number;
  heightDp?: number;
  /** `true` minimizes the window, `false` restores it. Needs Full Space. */
  minimized?: boolean;
};

/**
 * Resizes, minimizes or restores the window hosting the app. Resolves false
 * when the Spatial SDK is not linked or `@expo-pico/spatial` rejects, for
 * example for a size outside the OS limits.
 */
export async function setWindowContainerProperties(props: WindowProperties): Promise<boolean> {
  if (!getPicoCapabilities().windowContainer) {
    warnOnce(
      'windowContainer',
      'PICO Spatial SDK is not linked, so the manifest <layout> size applies. Set enableSpatialSdk: true on the @expo-pico/spatial plugin to resize at runtime.'
    );
    return false;
  }
  try {
    await spatial().setWindowContainerProperties(props);
    return true;
  } catch {
    return false;
  }
}

// ───────── Eye gaze ─────────

export type GazePose = {
  position: { x: number; y: number; z: number };
  rotation: { x: number; y: number; z: number; w: number };
  direction: { x: number; y: number; z: number };
  timestamp: number;
};

// Not gated on getPicoCapabilities(): that snapshot is cached, and eye
// tracking becomes supported later, once the app is in Full Space and the
// permission is granted. A listener registered early starts receiving then.
export function onGaze(cb: (g: GazePose) => void): Subscription {
  try {
    const s = spatial();
    const sub = s.addGazeListener?.(cb);
    return sub && typeof sub.remove === 'function' ? sub : NULL_SUB;
  } catch {
    return NULL_SUB;
  }
}

/** Latest gaze frame, or null when eye tracking is unavailable or has no frame yet. */
export async function getGazeSnapshot(): Promise<GazePose | null> {
  try {
    return (await spatial()?.getGazeSnapshot?.()) ?? null;
  } catch {
    return null;
  }
}

// ───────── Body tracking ─────────

export type BodyJoint = {
  /** The PICO Spatial SDK joint name, for example `left-wrist`. */
  name: string;
  position: [number, number, number];
  rotation: [number, number, number, number];
};

export function onBody(cb: (joints: BodyJoint[], timestamp: number) => void): Subscription {
  try {
    const sub = spatial()?.addBodyListener?.(cb);
    return sub && typeof sub.remove === 'function' ? sub : NULL_SUB;
  } catch {
    return NULL_SUB;
  }
}

// ───────── Space transitions ─────────

// Eye and body tracking only report `supported` in Full Space, so the cached
// capability snapshot is rebuilt after each transition.
async function changeSpace(method: 'requestFullSpace' | 'exitFullSpace'): Promise<boolean> {
  if (!getPicoCapabilities().windowContainer) return false;
  try {
    await spatial()[method]();
    return true;
  } catch {
    return false;
  } finally {
    refreshPicoCapabilities();
  }
}

/** Asks PICO OS for Full Space. Resolves true once the OS allows it. */
export function requestFullSpace(): Promise<boolean> {
  return changeSpace('requestFullSpace');
}

/** Leaves the Full Space `requestFullSpace` entered. */
export function exitFullSpace(): Promise<boolean> {
  return changeSpace('exitFullSpace');
}
