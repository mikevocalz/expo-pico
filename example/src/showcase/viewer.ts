/**
 * Where the viewer last faced, in degrees on the scene's arc (right is
 * positive). Written every camera update and read only when something is
 * pressed, so it stays out of the store.
 */
export const viewer = { heading: 0 };

type Direction = readonly number[];

export const headingOf = (forward: Direction): number =>
  (Math.atan2(forward[0] ?? 0, -(forward[2] ?? -1)) * 180) / Math.PI;

const DOWN = Math.sin((32 * Math.PI) / 180);
const LEVEL = Math.sin((18 * Math.PI) / 180);

/**
 * Tells a deliberate look down from a gaze that was already there. The Hide
 * button sits below eye level, so the viewer has to look level again first.
 */
export function createLookDown(): { reset: () => void; update: (forward: Direction) => boolean } {
  let armed = false;
  return {
    reset: () => {
      armed = false;
    },
    update: (forward) => {
      const drop = -(forward[1] ?? 0);
      if (drop < LEVEL) armed = true;
      if (!armed || drop < DOWN) return false;
      armed = false;
      return true;
    },
  };
}
