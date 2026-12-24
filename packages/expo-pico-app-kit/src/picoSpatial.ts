// Wrapper over @expo-pico/spatial: window container resize, eye gaze, scene
// mesh, face tracking, body tracking. Eye gaze and body tracking are backed
// by the public PICO Spatial SDK 6 tracking artifact; the other surfaces
// have no native implementation yet. Each helper degrades when its surface
// is unavailable: listeners stay quiet, snapshot getters resolve null, async
// calls resolve to false.

import { getPicoCapabilities } from './picoCapabilities';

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

export type WindowProperties = {
  width?: number; // dp
  height?: number; // dp
  minWidth?: number;
  minHeight?: number;
  distanceM?: number;
  userResizable?: boolean;
};

export async function setWindowContainerProperties(props: WindowProperties): Promise<boolean> {
  if (!getPicoCapabilities().windowContainer) {
    warnOnce(
      'windowContainer',
      'Spatial SDK AAR not on classpath. Manifest <layout> defaults apply on first install; subsequent launches use Pico spatial-container cache. Drop pico-spatial-sdk-*.aar into android/app/libs/ to enable runtime resize.'
    );
    return false;
  }
  try {
    const s = spatial();
    await s.setWindowContainerProperties?.(props);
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

// ───────── Scene mesh ─────────

export type SceneMesh = {
  vertices: number[] | Float32Array;
  indices: number[] | Uint32Array;
  normals?: number[] | Float32Array;
};

export async function getSceneMesh(): Promise<SceneMesh | null> {
  if (!getPicoCapabilities().sceneMesh) {
    warnOnce('sceneMesh', 'Spatial SDK AAR not on classpath — room mesh unavailable.');
    return null;
  }
  try {
    return (await spatial()?.getSceneMesh?.()) ?? null;
  } catch {
    return null;
  }
}

export function onSceneMeshUpdate(cb: (m: SceneMesh) => void): Subscription {
  if (!getPicoCapabilities().sceneMesh) return NULL_SUB;
  try {
    const sub = spatial()?.addSceneMeshUpdateListener?.(cb);
    return sub && typeof sub.remove === 'function' ? sub : NULL_SUB;
  } catch {
    return NULL_SUB;
  }
}

// ───────── Face tracking ─────────

export type FaceBlendShapes = Record<string, number>;

export function onFace(cb: (b: FaceBlendShapes) => void): Subscription {
  if (!getPicoCapabilities().faceTracking) {
    warnOnce('faceTracking', 'Spatial SDK AAR not on classpath — face blendshapes unavailable.');
    return NULL_SUB;
  }
  try {
    const sub = spatial()?.addFaceListener?.(cb);
    return sub && typeof sub.remove === 'function' ? sub : NULL_SUB;
  } catch {
    return NULL_SUB;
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

export async function requestFullSpace(): Promise<boolean> {
  if (!getPicoCapabilities().windowContainer) return false;
  try {
    await spatial()?.requestFullSpace?.();
    return true;
  } catch {
    return false;
  }
}

// ───────── Anchors ─────────

export type AnchorPose = {
  position: { x: number; y: number; z: number };
  orientation: { x: number; y: number; z: number; w: number };
};

export type SpatialAnchor = {
  id: string;
  position: { x: number; y: number; z: number };
  orientation: { x: number; y: number; z: number; w: number };
};

export async function createAnchor(pose: AnchorPose): Promise<SpatialAnchor | null> {
  if (!getPicoCapabilities().windowContainer) return null;
  try {
    const result = await spatial()?.createSpatialAnchor?.(pose);
    return result ?? null;
  } catch {
    return null;
  }
}
