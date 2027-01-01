/**
 * Who sits where in a call of up to four, whose voice is loudest, and how a
 * seat change looks. Pure, so it is unit tested.
 *
 * A person keeps their seat for as long as they stay: someone else leaving
 * must not make them jump. The one exception is the first seat, which is never
 * left empty while others are taken, because the call's plate, status and
 * persona all speak for whoever is in it.
 */
import { REMOTE_IDS, type PersonaPlacement, type RemoteId } from './layout';

export interface SeatedPeer {
  id: RemoteId;
  peerId: string;
}

/**
 * Seats for `humans`, in join order. `aiSeated` keeps the first seat for the
 * AI participant. People past the last seat are heard but not seated.
 */
export function assignSeats(
  previous: readonly SeatedPeer[],
  humans: readonly string[],
  aiSeated: boolean
): SeatedPeer[] {
  const open = REMOTE_IDS.filter((id) => !(aiSeated && id === 'remote'));
  const seats = new Map<RemoteId, string>();
  for (const s of previous)
    if (open.includes(s.id) && humans.includes(s.peerId)) seats.set(s.id, s.peerId);
  const seated = () => [...seats.values()];
  for (const peerId of humans) {
    if (seated().includes(peerId)) continue;
    const free = open.find((id) => !seats.has(id));
    if (!free) break;
    seats.set(free, peerId);
  }
  if (!aiSeated && !seats.has('remote') && seats.size > 0) {
    const last = open.filter((id) => seats.has(id)).pop() as RemoteId;
    seats.set('remote', seats.get(last) as string);
    seats.delete(last);
  }
  return open.filter((id) => seats.has(id)).map((id) => ({ id, peerId: seats.get(id) as string }));
}

/** RMS of 16-bit PCM, 0 to 1. */
export function pcmLevel(pcm: ArrayBuffer): number {
  const ints = new Int16Array(pcm);
  let sum = 0;
  for (let i = 0; i < ints.length; i += 1) sum += ints[i] * ints[i];
  return ints.length > 0 ? Math.sqrt(sum / ints.length) / 32768 : 0;
}

/** Quieter than this is not talking. */
const TALKING = 0.012;
/** A new speaker must hold the floor this long before heads turn, in seconds. */
const TURN_AFTER = 0.35;
/** The last speaker keeps the attention this long into a silence, in seconds. */
const LINGER = 2.5;

/** Picks whom the group looks at, without snapping to every cough. */
export function createFloor<Id extends string>() {
  let holder: Id | null = null;
  let heldAt = -Infinity;
  let rival: Id | null = null;
  let rivalSince = 0;
  return {
    /** The speaker at `now`, given each participant's voice level. */
    step(now: number, levels: ReadonlyMap<Id, number>): Id | null {
      let loudest: Id | null = null;
      for (const [id, level] of levels)
        if (level > TALKING && (loudest === null || level > (levels.get(loudest) ?? 0)))
          loudest = id;
      if (holder !== null && !levels.has(holder)) holder = null;
      if (loudest === null) {
        rival = null;
        if (holder !== null && now - heldAt > LINGER) holder = null;
      } else if (loudest === holder) {
        heldAt = now;
        rival = null;
      } else if (loudest !== rival) {
        rival = loudest;
        rivalSince = now;
      } else if (now - rivalSince >= TURN_AFTER) {
        holder = loudest;
        heldAt = now;
        rival = null;
      }
      return holder;
    },
    reset() {
      holder = null;
      rival = null;
    },
  };
}

/** Seconds a persona takes, roughly, to glide to a seat that moved. */
const GLIDE = 0.25;

/** Eases seats, so one more person joining slides the others over. */
export function createGlide<Id extends string>() {
  const at = new Map<Id, PersonaPlacement>();
  return {
    step(id: Id, to: PersonaPlacement, dt: number): PersonaPlacement {
      const from = at.get(id);
      if (!from) {
        at.set(id, to);
        return to;
      }
      const k = 1 - Math.exp(-Math.max(0, dt) / GLIDE);
      const turn = ((((to.yaw - from.yaw) % 360) + 540) % 360) - 180;
      const next: PersonaPlacement = {
        position: [0, 1, 2].map(
          (i) => from.position[i] + (to.position[i] - from.position[i]) * k
        ) as PersonaPlacement['position'],
        yaw: from.yaw + turn * k,
      };
      const left = Math.hypot(...next.position.map((v, i) => to.position[i] - v));
      const settled = left < 0.001 && Math.abs(turn * (1 - k)) < 0.05;
      at.set(id, settled ? to : next);
      return settled ? to : next;
    },
    /** Someone who left takes a fresh seat if they return. */
    keep(ids: readonly Id[]) {
      for (const id of [...at.keys()]) if (!ids.includes(id)) at.delete(id);
    },
    reset: () => at.clear(),
  };
}
