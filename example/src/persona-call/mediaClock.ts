/**
 * One monotonic media clock for the whole call. Audio, lip sync and
 * animation all read the same clock so they cannot drift apart: lip sync
 * is driven by the play head's media position, never by packet arrival.
 * Pure, so it is unit tested.
 */

export interface Clock {
  /** Seconds, monotonically increasing. */
  now(): number;
}

export const systemClock: Clock = { now: () => Date.now() / 1000 };

/** A clock rebased to zero at construction, so sessions read in seconds. */
export function createMediaClock(clock: Clock = systemClock): Clock {
  const origin = clock.now();
  return { now: () => clock.now() - origin };
}

export interface AudioTimeline {
  /**
   * Media seconds the play head is on right now. This is the value a
   * viseme/expression sampler must be sampled at — `seconds()` and the
   * speaker's cone share one origin.
   */
  position(): number;
  /** Media seconds queued ahead of the play head. */
  buffered(): number;
  /** True once playout has begun and the backlog has not run dry. */
  playing(): boolean;
  /** True when the play head caught up with everything fed so far. */
  starving(): boolean;
  /** `seconds` of decoded media arrived from the network. */
  feed(seconds: number): void;
  /** Barge-in: drop the whole backlog and stop the play head at once. */
  interrupt(): void;
}

export interface TimelineOptions {
  /** Backlog required before playout starts (jitter buffer), seconds. */
  minBuffer?: number;
}

/**
 * Models a jitter-buffered audio play head. `feed` only records arrival;
 * `position` is the clock-derived media offset, so a stalled feed leaves
 * animation at the last spoken frame instead of free-running ahead.
 */
export function createAudioTimeline(clock: Clock, opts: TimelineOptions = {}): AudioTimeline {
  const minBuffer = opts.minBuffer ?? 0.1;
  let fed = 0;
  let baseMedia = 0;
  let baseClock = 0;
  let started = false;

  const position = (): number =>
    started ? Math.min(baseMedia + clock.now() - baseClock, fed) : baseMedia;
  const starving = (): boolean => started && position() >= fed;

  return {
    position,
    buffered: () => Math.max(0, fed - position()),
    playing: () => started && !starving(),
    starving,
    feed: (seconds: number) => {
      if (seconds <= 0) return;
      // An underrun ends the current run: the next burst restarts playout
      // from where the buffer refills, keeping positions contiguous.
      if (starving()) {
        baseMedia = fed;
        started = false;
      }
      fed += seconds;
      if (!started && fed - baseMedia >= minBuffer) {
        started = true;
        baseClock = clock.now();
      }
    },
    interrupt: () => {
      // Nothing may keep animating after an interruption: the backlog is
      // dropped and the play head holds at the reset position.
      fed = 0;
      baseMedia = 0;
      started = false;
    },
  };
}

/** Drift between the audio play head and an animation sampled at `at`. */
export function driftMs(timeline: AudioTimeline, at: number): number {
  return (timeline.position() - at) * 1000;
}
