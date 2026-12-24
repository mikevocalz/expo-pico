// Haptics wrapper. Maps semantic feedback names to durations/amplitudes
// so call sites don't reach for raw millisecond values. No-ops when
// @expo-pico/core reports that a pulse cannot be attempted: outside the
// immersive scene, or on a Viro renderer build without the haptic call.

export type HapticHand = 'left' | 'right' | 'both';

type HapticPattern = { amplitude: number; durationMs: number };

const PATTERNS: Record<string, HapticPattern> = {
  // Subtle touch — for hover entry, finger-grazing a button.
  tap: { amplitude: 0.35, durationMs: 30 },
  // Confirmation — successful click / drop / select.
  confirm: { amplitude: 0.7, durationMs: 80 },
  // Stronger signal — error, boundary violation, "you cannot".
  warn: { amplitude: 0.9, durationMs: 140 },
  // Drag start — a brief click as the user grabs.
  grab: { amplitude: 0.55, durationMs: 60 },
  // Drag release — slightly softer than confirm.
  drop: { amplitude: 0.5, durationMs: 50 },
};

// Read on every pulse. The answer changes as the app enters and leaves the
// immersive scene, so the boot-time snapshot in picoCapabilities would pin it
// to whatever the 2D panel reported.
function isAvailable(): boolean {
  try {
    return require('@expo-pico/core').isHapticsAvailable?.() === true;
  } catch {
    return false;
  }
}

async function pulse(hand: HapticHand, p: HapticPattern): Promise<void> {
  if (!isAvailable()) return;
  try {
    await require('@expo-pico/core').pulseHaptic(hand, p.amplitude, p.durationMs);
  } catch {
    // The immersive view can go away between the check and the call. Haptic
    // failures must not bubble into app code.
  }
}

export const haptics = {
  tap: (hand: HapticHand = 'both') => pulse(hand, PATTERNS.tap),
  confirm: (hand: HapticHand = 'both') => pulse(hand, PATTERNS.confirm),
  warn: (hand: HapticHand = 'both') => pulse(hand, PATTERNS.warn),
  grab: (hand: HapticHand = 'both') => pulse(hand, PATTERNS.grab),
  drop: (hand: HapticHand = 'both') => pulse(hand, PATTERNS.drop),
  pulse: (hand: HapticHand, amplitude: number, durationMs: number) =>
    pulse(hand, { amplitude, durationMs }),
  isAvailable,
};
