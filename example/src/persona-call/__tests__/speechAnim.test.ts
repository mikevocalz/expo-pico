import { createSpeechAnimator, GNM68_MOUTH, isSpeaking } from '../speechAnim';

const RATE = 24000;

/** A tone burst: alternating sign gives a high zero-crossing rate. */
const buzz = (seconds: number, amplitude = 0.12): Float32Array => {
  const n = Math.floor(seconds * RATE);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) out[i] = (i % 2 ? -1 : 1) * amplitude;
  return out;
};

const flat = (seconds: number): Float32Array => new Float32Array(Math.floor(seconds * RATE));

const make = () => createSpeechAnimator({ expressionCount: 383 });

it('writes nothing before audio arrives', () => {
  const a = make();
  expect(Array.from(a.sample(0)).every((v) => v === 0)).toBe(true);
  expect(isSpeaking(a)).toBe(false);
});

it('opens the jaw on speech energy and eases it shut', () => {
  const a = make();
  a.feed(buzz(0.2), RATE, 0);
  const open = a.sample(0.06)[200];
  expect(open).toBeGreaterThan(0.5);
  // Feed silence, then give the release time to close.
  a.feed(flat(0.2), RATE, 0.2);
  const later = a.sample(0.6)[200];
  expect(later).toBeLessThan(open);
  expect(later).toBeGreaterThanOrEqual(0);
});

it('decays to silence after a feed gap — never stuck open mid-word', () => {
  const a = make();
  a.feed(buzz(0.2), RATE, 0);
  a.sample(0.05);
  const late = a.sample(2.0)[200];
  expect(late).toBeLessThan(0.05);
});

it('is deterministic for the same feeds', () => {
  const a = make();
  const b = make();
  a.feed(buzz(0.1), RATE, 0);
  b.feed(buzz(0.1), RATE, 0);
  expect(Array.from(a.sample(0.04))).toEqual(Array.from(b.sample(0.04)));
});

it('returns exactly expressionCount channels', () => {
  const a = make();
  expect(a.sample(0)).toHaveLength(383);
});

it('reports speaking while energy is up, quiet after decay', () => {
  const a = make();
  a.feed(buzz(0.3), RATE, 0);
  a.sample(0.05);
  expect(isSpeaking(a)).toBe(true);
  a.sample(3);
  expect(isSpeaking(a)).toBe(false);
});

it('opens the jaw from a measured level and closes it when levels stop', () => {
  const anim = createSpeechAnimator({ expressionCount: 68, channels: { jaw: 24 } });
  for (let i = 1; i <= 10; i += 1) {
    anim.feedLevel(0.06, i / 30);
    anim.sample(i / 30);
  }
  expect(anim.sample(10 / 30)[24]).toBeGreaterThan(0.4);
  expect(isSpeaking(anim)).toBe(true);
  anim.feedLevel(NaN, 11 / 30);
  expect(anim.sample(2)[24]).toBeLessThan(0.01);
});

it('follows audio as it plays when a sentence arrives faster than real time', () => {
  const a = createSpeechAnimator({ expressionCount: 68, channels: GNM68_MOUTH });
  const rate = 24000;
  const chunk = (amp: number) =>
    Float32Array.from({ length: rate / 2 }, (_, i) => amp * Math.sin(i * 0.3));
  // Three seconds of speech then a second of silence, all received by t=0.2.
  const amps = [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0, 0];
  amps.forEach((amp, i) => a.feed(chunk(amp), rate, (i + 1) * 0.5));
  const jawAt = (t: number) => {
    for (let s = Math.max(0, t - 0.3); s < t; s += 1 / 90) a.sample(s);
    return a.sample(t)[24];
  };
  expect(jawAt(1)).toBeGreaterThan(0.3);
  expect(jawAt(2.5)).toBeGreaterThan(0.3);
  expect(jawAt(3.9)).toBeLessThan(0.05);
});

it('speaks with the jaw and lips, never the smile or the sideways mouth', () => {
  const a = createSpeechAnimator({ expressionCount: 68, channels: GNM68_MOUTH });
  a.feed(
    Float32Array.from({ length: 12000 }, (_, i) => 0.1 * Math.sin(i * 0.3)),
    24000,
    0.5
  );
  let out: readonly number[] = [];
  for (let t = 0; t <= 0.45; t += 1 / 90) out = a.sample(t);
  expect(out[24]).toBeGreaterThan(0.3);
  expect(out[51]).toBeGreaterThan(0.1);
  // lip_corner_puller (smile) and mouth_left/right (the whole mouth sideways).
  for (const c of [32, 33, 53, 54]) expect(out[c]).toBe(0);
});
