import { createSpeechAnimator, GNM68_MOUTH, isSpeaking } from '../speechAnim';

const RATE = 24000;

/** A tone burst: alternating sign gives a high zero-crossing rate. */
const buzz = (seconds: number, amplitude = 0.12): Float32Array => {
  const n = Math.floor(seconds * RATE);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 1) out[i] = (i % 2 ? -1 : 1) * amplitude;
  return out;
};

const make = () => createSpeechAnimator({ expressionCount: 383 });

it('writes nothing before audio arrives', () => {
  const a = make();
  expect(Array.from(a.sample(0)).every((v) => v === 0)).toBe(true);
  expect(isSpeaking(a)).toBe(false);
});

/** A steady tone: 1 kHz reads as an open vowel, 250 Hz as rounded, 6 kHz as a hiss. */
const tone = (seconds: number, hz: number, amplitude = 0.1): Float32Array =>
  Float32Array.from(
    { length: Math.floor(seconds * RATE) },
    (_, i) => amplitude * Math.sin((2 * Math.PI * hz * i) / RATE)
  );

/** The frame at `until`, sampled at 90 Hz from 0, after `sound` is fed to end at its length. */
const settled = (sound: Float32Array, until: number, channels = GNM68_MOUTH) => {
  const a = createSpeechAnimator({ expressionCount: 68, channels });
  a.feed(sound, RATE, sound.length / RATE);
  let frame: readonly number[] = [];
  for (let t = 0; t <= until; t += 1 / 90) frame = a.sample(t);
  return frame;
};

it('opens the jaw on speech energy and eases it shut', () => {
  const a = make();
  a.feed(tone(0.4, 1000), RATE, 0.4);
  let open = 0;
  for (let t = 0; t <= 0.3; t += 1 / 90) open = a.sample(t)[200];
  expect(open).toBeGreaterThan(0.5);
  let later = open;
  for (let t = 0.3; t <= 0.9; t += 1 / 90) later = a.sample(t)[200];
  expect(later).toBeLessThan(0.02);
  expect(later).toBeGreaterThanOrEqual(0);
});

it('shapes the mouth by the sound: open vowel, rounded vowel, hiss', () => {
  const [jaw, spread, pucker] = [24, 42, 40];
  const ah = settled(tone(0.5, 1000), 0.35);
  const oo = settled(tone(0.5, 250), 0.35);
  const ss = settled(tone(0.5, 6000), 0.35);
  // An open vowel drops the jaw most; a hiss is said through nearly closed teeth.
  expect(ah[jaw]).toBeGreaterThan(oo[jaw]);
  expect(oo[jaw]).toBeGreaterThan(ss[jaw] * 1.5);
  expect(ss[jaw]).toBeLessThan(ah[jaw] * 0.4);
  // Only the rounded vowel purses the lips; the hiss stretches them most.
  expect(oo[pucker]).toBeGreaterThan(0.2);
  expect(ah[pucker]).toBe(0);
  expect(ss[pucker]).toBe(0);
  expect(ss[spread]).toBeGreaterThan(ah[spread]);
  expect(oo[spread]).toBe(0);
});

it('opens less than twice as far for a voice four times as loud', () => {
  const quiet = settled(tone(0.5, 1000, 0.02), 0.35)[24];
  const loud = settled(tone(0.5, 1000, 0.08), 0.35)[24];
  expect(quiet).toBeGreaterThan(0.1);
  expect(loud / quiet).toBeLessThan(2.4);
  expect(loud / quiet).toBeGreaterThan(1.5);
});

it('moves the mouth for a live microphone, whose audio ends at the present', () => {
  const a = createSpeechAnimator({ expressionCount: 68, channels: GNM68_MOUTH });
  let jaw = 0;
  let peak = 0;
  // 100 ms mic chunks, each stamped at the moment it arrives, sampled at 72 Hz.
  for (let frame = 0; frame < 72; frame += 1) {
    const t = frame / 72;
    if (frame % 7 === 0) a.feed(tone(0.1, 1000), RATE, t);
    jaw = a.sample(t)[24];
    peak = Math.max(peak, jaw);
  }
  expect(peak).toBeGreaterThan(0.3);
  expect(jaw).toBeGreaterThan(0.2);
  for (let t = 1; t <= 1.8; t += 1 / 72) jaw = a.sample(t)[24];
  expect(jaw).toBeLessThan(0.02);
});

it('keeps a face alive while its play-head is stopped between sentences', () => {
  const a = createSpeechAnimator({ expressionCount: 68, channels: GNM68_MOUTH });
  a.feed(tone(1, 1000), RATE, 1);
  let frame: readonly number[] = [];
  // The sentence plays for a second of real time.
  for (let now = 10; now <= 11; now += 1 / 72) frame = a.sample(now - 10, { now });
  expect(frame[24]).toBeGreaterThan(0.2);
  // Then the play-head sits at 1 s, run dry, for five more.
  const jaw: number[] = [];
  const smile: number[] = [];
  let blinked = 0;
  for (let now = 11; now <= 16; now += 1 / 72) {
    frame = a.sample(1, { now, silent: true });
    jaw.push(frame[24]);
    smile.push(frame[32]);
    blinked = Math.max(blinked, frame[12]);
  }
  // The jaw eases shut within half a second, a frame at a time.
  expect(jaw[36]).toBeLessThan(0.02);
  expect(Math.max(...jaw.slice(1).map((v, i) => Math.abs(v - jaw[i])))).toBeLessThan(0.12);
  // The smile keeps moving and the eyes blink.
  expect(Math.max(...smile) - Math.min(...smile)).toBeGreaterThan(0.05);
  expect(Math.min(...smile)).toBeGreaterThan(0.03);
  expect(blinked).toBeGreaterThan(0.8);
});

it('starts a sound before it is heard and eases instead of snapping', () => {
  const a = createSpeechAnimator({ expressionCount: 68, channels: GNM68_MOUTH });
  // Half a second of silence, then a vowel from 0.5 s to 1 s.
  a.feed(tone(0.5, 1000), RATE, 1);
  const jaw: number[] = [];
  for (let t = 0; t <= 0.75; t += 1 / 90) jaw.push(a.sample(t)[24]);
  const at = (t: number) => jaw[Math.round(t * 90)];
  expect(at(0.4)).toBe(0);
  // About half open as the sound starts.
  expect(at(0.5)).toBeGreaterThan(at(0.7) * 0.3);
  expect(at(0.5)).toBeLessThan(at(0.7) * 0.7);
  // No frame moves the jaw more than a sixth of its travel.
  const steps = jaw.slice(1).map((v, i) => Math.abs(v - jaw[i]));
  expect(Math.max(...steps)).toBeLessThan(at(0.7) / 6);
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

it('speaks with the jaw and lips, never the sideways mouth', () => {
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
  // mouth_left/right move the whole mouth sideways.
  for (const c of [53, 54]) expect(out[c]).toBe(0);
});

it('wears a faint smile in a call, warmer as speech starts and as it ends', () => {
  const a = createSpeechAnimator({ expressionCount: 68, channels: GNM68_MOUTH });
  expect(a.sample(0)[32]).toBe(0);
  // Two seconds of silence from the microphone, a second of speech, then silence.
  a.feed(new Float32Array(2 * RATE), RATE, 2);
  a.feed(tone(1, 1000), RATE, 3);
  a.feed(new Float32Array(3 * RATE), RATE, 6);
  const smile: number[] = [];
  for (let t = 0; t <= 6; t += 1 / 60) smile.push(a.sample(t)[32]);
  const at = (t: number) => smile[Math.round(t * 60)];
  const resting = at(1.9);
  expect(resting).toBeGreaterThan(0.05);
  expect(resting).toBeLessThan(0.25);
  expect(Math.max(...smile.slice(120, 180))).toBeGreaterThan(resting + 0.03);
  expect(at(3.5)).toBeGreaterThan(resting + 0.08);
  expect(at(5.9)).toBeLessThan(at(3.5));
  expect(Math.max(...smile)).toBeLessThan(0.5);
  // Both corners rise together, a frame at a time.
  expect(a.sample(6)[33]).toBe(a.sample(6)[32]);
  const steps = smile.slice(1).map((v, i) => Math.abs(v - smile[i]));
  expect(Math.max(...steps)).toBeLessThan(0.03);
});
