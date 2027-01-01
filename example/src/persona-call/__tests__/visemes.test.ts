import { MOUTH_PARTS } from '../mouthShapes';
import { createSpeechAnimator, GNM68_MOUTH } from '../speechAnim';
import { createVisemeStream, VISEMES } from '../visemes';
import { CLOSURES, mamaPapa, OPEN, RATE } from './fixtures-mamaPapa';

const clip = mamaPapa();
const PP = VISEMES.indexOf('PP');
const AA = VISEMES.indexOf('aa');
const HZ = 72;

const PRESS = MOUTH_PARTS.press[0];
const JAW = MOUTH_PARTS.jaw[0];

/** The clip played at 72 frames a second, fed in chunks `ahead` seconds early. */
function play(chunk: number, ahead: number, clock = (t: number) => t) {
  const animator = createSpeechAnimator({
    expressionCount: 68,
    channels: GNM68_MOUTH,
    visemes: createVisemeStream(),
  });
  let fed = 0;
  const rows: number[][] = [];
  for (let f = 0; f < 2.4 * HZ; f += 1) {
    const t = f / HZ;
    while (fed + chunk <= clip.length && (fed + chunk) / RATE <= t + ahead) {
      fed += chunk;
      animator.feed(clip.subarray(fed - chunk, fed), RATE, ahead > 0 ? fed / RATE : clock(t));
    }
    rows.push([...animator.sample(t)]);
  }
  /** The highest or lowest weight of `channel` between two times. */
  const over = (channel: number, from: number, to: number) =>
    rows.slice(Math.round(from * HZ), Math.round(to * HZ) + 1).map((row) => row[channel]);
  return { rows, over };
}

describe('viseme stream', () => {
  it('names the sounds of real speech', () => {
    const stream = createVisemeStream();
    stream.feed(clip, RATE, clip.length / RATE);
    stream.work(1000);
    const frames = stream.frames(-1);
    const peak = (viseme: number, from: number, to: number) =>
      Math.max(
        ...frames.filter((f) => f.t >= from - 0.02 && f.t <= to + 0.02).map((f) => f.odds[viseme])
      );
    for (const [from, to] of CLOSURES) expect(peak(PP, from, to)).toBeGreaterThan(0.3);
    for (const t of OPEN) expect(peak(AA, t, t)).toBeGreaterThan(0.5);
    for (const f of frames) {
      expect(f.odds.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 4);
    }
  });

  it('says the same however the audio is cut up', () => {
    const read = (chunk: number, steps: number) => {
      const stream = createVisemeStream();
      for (let at = 0; at < clip.length; at += chunk) {
        const part = clip.subarray(at, at + chunk);
        stream.feed(part, RATE, (at + part.length) / RATE);
        stream.work(steps);
      }
      stream.work(1000);
      return stream.frames(-1);
    };
    const whole = read(clip.length, 1000);
    const pieces = read(777, 1);
    expect(pieces).toHaveLength(whole.length);
    pieces.forEach((frame, i) => {
      expect(frame.t).toBeCloseTo(whole[i].t, 3);
      expect(frame.odds[PP]).toBeCloseTo(whole[i].odds[PP], 4);
    });
  });

  it('never does more than it is asked to in one go', () => {
    const stream = createVisemeStream();
    stream.feed(clip, RATE, clip.length / RATE);
    expect(stream.work(2)).toBe(2);
    expect(stream.frames(-1).length).toBeLessThanOrEqual(2);
  });

  it('starts over after a gap in the audio', () => {
    const stream = createVisemeStream();
    stream.feed(clip, RATE, clip.length / RATE);
    stream.feed(clip, RATE, 10 + clip.length / RATE);
    stream.work(1000);
    const frames = stream.frames(-1);
    const second = frames.filter((f) => f.t > 9.9);
    const first = frames.filter((f) => f.t < 9.9);
    expect(second).toHaveLength(first.length);
    second.forEach((f, i) => expect(f.odds[AA]).toBeCloseTo(first[i].odds[AA], 5));
  });

  it('rests in silence, and is quiet about it', () => {
    const stream = createVisemeStream();
    stream.feed(new Float32Array(RATE * 4), RATE, 4);
    // 200 steps of audio for far fewer steps of work.
    expect(stream.work(60)).toBeLessThan(60);
    expect(stream.readyUntil()).toBeGreaterThan(3.8);
    const last = stream.frames(-1).at(-1)!;
    expect(last.odds[VISEMES.indexOf('sil')]).toBe(1);
  });

  it('ignores audio it cannot place', () => {
    const stream = createVisemeStream();
    stream.feed(clip, 0, 1);
    stream.feed(clip, RATE, NaN);
    stream.feed(new Float32Array(0), RATE, 1);
    expect(stream.work(10)).toBe(0);
    expect(stream.readyUntil()).toBe(-Infinity);
  });
});

describe('speech mouth with visemes', () => {
  it('shuts the lips on m, p and b, and opens between them', () => {
    const { over } = play(640, 0.4);
    for (const [from, to] of CLOSURES)
      expect(Math.max(...over(PRESS, from - 0.02, to + 0.03))).toBeGreaterThan(0.25);
    for (const t of OPEN) {
      expect(Math.max(...over(JAW, t - 0.03, t + 0.05))).toBeGreaterThan(0.25);
      expect(Math.min(...over(PRESS, t - 0.03, t + 0.05))).toBeLessThan(0.08);
    }
  });

  it('does so for a live mic too, a moment late', () => {
    let wobble = 0;
    const { over } = play(320, 0, (t) => t + ((wobble += 1) % 3) * 0.008);
    for (const [from, to] of CLOSURES)
      expect(Math.max(...over(PRESS, from + 0.04, to + 0.2))).toBeGreaterThan(0.2);
  });

  it('keeps every weight in range and closes when the speech is over', () => {
    const { rows } = play(4000, 0.5);
    for (const row of rows) for (const w of row) expect(w >= 0 && w <= 1).toBe(true);
    const end = rows[rows.length - 1];
    for (const channels of Object.values(MOUTH_PARTS))
      for (const c of channels) expect(end[c]).toBeLessThan(0.03);
  });

  it('falls back to loudness when there is only a level', () => {
    const animator = createSpeechAnimator({
      expressionCount: 68,
      channels: GNM68_MOUTH,
      visemes: createVisemeStream(),
    });
    let last: readonly number[] = [];
    for (let f = 0; f < 30; f += 1) {
      animator.feedLevel(0.08, f / HZ);
      last = animator.sample(f / HZ);
    }
    expect(last[JAW]).toBeGreaterThan(0.2);
  });
});
