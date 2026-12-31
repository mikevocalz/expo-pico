import { createAudioTimeline, createMediaClock, driftMs } from '../mediaClock';

/** A deterministic clock the test winds by hand. */
const fakeClock = () => {
  let t = 1000;
  return { now: () => t, advance: (s: number) => (t += s) };
};

it('rebases the clock to zero at construction', () => {
  const c = fakeClock();
  const media = createMediaClock(c);
  expect(media.now()).toBe(0);
  c.advance(1.5);
  expect(media.now()).toBeCloseTo(1.5);
});

it('holds playback until the jitter buffer fills', () => {
  const c = fakeClock();
  const t = createAudioTimeline(c, { minBuffer: 0.1 });
  t.feed(0.05);
  expect(t.playing()).toBe(false);
  t.feed(0.06);
  expect(t.playing()).toBe(true);
  c.advance(0.05);
  expect(t.position()).toBeCloseTo(0.05);
});

it('caps the play head at what was actually fed (stall, not free-run)', () => {
  const c = fakeClock();
  const t = createAudioTimeline(c, { minBuffer: 0 });
  t.feed(0.2);
  c.advance(0.35);
  expect(t.position()).toBeCloseTo(0.2);
  expect(t.starving()).toBe(true);
  expect(t.playing()).toBe(false);
});

it('re-arms cleanly after an underrun', () => {
  const c = fakeClock();
  const t = createAudioTimeline(c, { minBuffer: 0.05 });
  t.feed(0.2);
  c.advance(0.3); // starve
  t.feed(0.1); // backlog refills past the threshold
  expect(t.playing()).toBe(true);
  // The play head picks up where the previous run ended — contiguous media.
  expect(t.position()).toBeCloseTo(0.2);
});

it('interrupt drops everything queued and stops the play head', () => {
  const c = fakeClock();
  const t = createAudioTimeline(c, { minBuffer: 0 });
  t.feed(0.5);
  c.advance(0.1);
  t.interrupt();
  expect(t.playing()).toBe(false);
  expect(t.buffered()).toBe(0);
  expect(t.position()).toBe(0);
});

it('drift is reported in milliseconds between media and animation', () => {
  const c = fakeClock();
  const t = createAudioTimeline(c, { minBuffer: 0 });
  t.feed(0.4);
  c.advance(0.1);
  expect(driftMs(t, 0.08)).toBeCloseTo(20);
});
