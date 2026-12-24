import {
  isHapticsAvailable,
  isPassthroughAvailable,
  pulseHaptic,
  setPassthrough,
} from '@expo-pico/core';
import {
  getBodyTrackingSupportState,
  getEyeGazeSupportState,
  type TrackingSupportState,
} from '@expo-pico/spatial';

/** The headset calls the scenes make, in one file so nothing else imports them. */

/** A short tick. Silent when this renderer build has no haptics call. */
export function tick(amplitude = 0.4, durationMs = 20): void {
  if (!isHapticsAvailable()) return;
  pulseHaptic('both', amplitude, durationMs).catch(warn('haptic pulse'));
}

export const hasHaptics = isHapticsAvailable;
export const hasPassthrough = isPassthroughAvailable;

export function showRoom(visible: boolean): void {
  if (!isPassthroughAvailable()) return;
  setPassthrough(visible).catch(warn('passthrough'));
}

const warn = (what: string) => (error: unknown) => console.warn(`Showcase: ${what} failed`, error);

const NEEDS: Record<TrackingSupportState, string> = {
  supported: 'Ready',
  'device-not-supported': 'Not on this headset',
  'not-in-full-space': 'Needs Full Space on PICO OS 6',
  'without-permission': 'Needs permission',
  'sdk-not-linked': 'Needs the PICO Spatial SDK',
  'not-spatial-platform': 'Needs PICO OS 6',
  'native-module-unavailable': 'Needs a PICO build',
  unknown: 'Unknown',
};

export const eyeGazeNeeds = (): string => NEEDS[getEyeGazeSupportState()];
export const bodyNeeds = (): string => NEEDS[getBodyTrackingSupportState()];
