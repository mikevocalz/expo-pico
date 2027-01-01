import { createA2fTrack, isPerformance, toRigFrames } from '../a2fFace';
import { channelsFor } from '../arkit';
import { createEmotionState, emotionOfWords, NEUTRAL } from '../emotion';
import { SPEECH_MOUTH_CHANNELS } from '../motionPacket';
import { createPersonaFace, type PersonaFaceInput } from '../personaFace';
import { createTranscriptLips, lipsOf } from '../transcriptLips';
import { createVisemeStream, VISEMES } from '../visemes';
import { CLOSURES, mamaPapa, RATE } from './fixtures-mamaPapa';

const PP = VISEMES.indexOf('PP');

describe('ARKit names on the rig', () => {
  it('finds channels by name in any case, and nothing for a stranger', () => {
    expect(channelsFor('jawOpen')).toEqual([24]);
    expect(channelsFor('MouthSmileLeft')).toEqual([32]);
    expect(channelsFor('mouthPucker')).toEqual([40, 41]);
    expect(channelsFor('hairWave')).toEqual([]);
  });
});

describe('emotion', () => {
  it.each([
    ['That is amazing, I love it!', 'happiness'],
    ['Hey, good to see you.', 'happiness'],
    ['Wow, no way!', 'surprise'],
    ["I'm so sorry, that's a great deal to carry.", 'sadness'],
    ['That was not great, honestly.', 'neutral'],
    ['The meeting is on Tuesday.', 'neutral'],
  ])('reads %j as %s', (text, category) => {
    expect(emotionOfWords(text).category).toBe(category);
  });

  it('eases in and back out over 0.4 s', () => {
    const e = createEmotionState();
    e.set({ category: 'happiness', intensity: 1 });
    expect(e.step(0.1).mouthSmileLeft).toBeLessThan(0.15);
    expect(e.step(0.4).mouthSmileLeft).toBeCloseTo(0.55);
    e.set(NEUTRAL);
    expect(e.step(0.2).mouthSmileLeft).toBeCloseTo(0.275);
    expect(e.step(0.3).mouthSmileLeft).toBeUndefined();
  });
});

describe('the face', () => {
  const run = (over: Partial<PersonaFaceInput>, seconds = 1) => {
    const face = createPersonaFace();
    for (let t = 0; t <= seconds; t += 1 / 72)
      face.step({
        now: t,
        mouth: new Array(68).fill(0),
        mouthChannels: SPEECH_MOUTH_CHANNELS,
        speaking: false,
        energy: 0,
        ...over,
      });
    return face;
  };
  const pressed = new Array(68).fill(0);
  pressed[38] = pressed[39] = 0.35;

  it('carries a smile to the cheeks and eyes, a little unevenly', () => {
    const { weights, tracked } = run({ emotion: { category: 'happiness', intensity: 1 } });
    expect(weights[32]).toBeGreaterThan(0.5);
    expect(weights[4]).toBeGreaterThan(0.25);
    expect(weights[28]).toBeGreaterThan(0.2);
    expect(weights[33]).toBeLessThan(weights[32]);
    expect(tracked[12]).toBe(0);
  });

  it('lets no feeling part lips that are saying b', () => {
    const input = { mouth: pressed, speaking: true, energy: 0.5 };
    for (const category of ['sadness', 'surprise', 'fear'] as const) {
      const { weights } = run({ ...input, emotion: { category, intensity: 1 } });
      for (const c of [24, 51, 52, 61, 62]) expect(weights[c]).toBeLessThan(0.02);
      expect(weights[22]).toBeGreaterThan(0.4);
    }
  });

  it('lifts the brows as a phrase starts, then lets them down', () => {
    expect(run({ speaking: true, energy: 0.6 }, 0.15).weights[22]).toBeGreaterThan(0.05);
    expect(run({ speaking: true, energy: 0.6 }, 6).weights[22]).toBeLessThan(0.03);
  });

  it('takes Audio2Face frames as the whole face', () => {
    const performance = new Float32Array(68);
    performance[24] = 0.7;
    performance[55] = 0.4;
    const { weights } = run({ mouth: pressed, performance, speaking: true, energy: 0.5 });
    expect(weights[24]).toBeCloseTo(0.7);
    expect(weights[55]).toBeCloseTo(0.4);
    expect(weights[38]).toBeCloseTo(0);
  });
});

describe('Audio2Face', () => {
  const names = ['jawOpen', 'eyeBlinkLeft', 'mouthSmileLeft', 'mouthSmileRight'];
  const answer = {
    fps: 30,
    names,
    frames: Array.from({ length: 30 }, (_, i) => [i / 30, 1, 0, 0]),
  };
  const settle = async () => {
    for (let i = 0; i < 6; i += 1) await Promise.resolve();
  };
  const second = new Float32Array(24000).fill(0.1);

  it('refuses a malformed answer and leaves blinks alone', () => {
    expect(isPerformance(answer)).toBe(true);
    expect(isPerformance({ ...answer, frames: [[1]] })).toBe(false);
    expect(isPerformance({ ...answer, fps: 0 })).toBe(false);
    expect(toRigFrames(answer)[29][12]).toBe(0);
  });

  it('sends the voice in stretches and plays each on the media clock', async () => {
    const fetcher = jest.fn(async () => ({ ok: true, json: async () => answer }));
    const track = createA2fTrack({
      url: 'https://face.test/',
      token: 'k',
      fetcher: fetcher as never,
      longest: 1,
    });
    track.feed(second, 24000, 6);
    track.feed(second, 24000, 7);
    await settle();
    expect(fetcher).toHaveBeenCalledTimes(2);
    const [url, init] = fetcher.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://face.test/v1/face');
    expect((init.headers as Record<string, string>)['content-type']).toContain('rate=24000');
    expect((init.body as ArrayBuffer).byteLength).toBe(48000);
    expect(track.sample(4.9)).toBeNull();
    expect(track.sample(5.5)![24]).toBeCloseTo(0.5, 1);
    expect(track.sample(6.2)![24]).toBeCloseTo(0.2, 1);
    track.reset();
    expect(track.sample(5.5)).toBeNull();
  });

  it('is only ever missing, never in the way', async () => {
    const warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const track = createA2fTrack({
      url: 'https://face.test',
      fetcher: jest.fn(async () => ({ ok: false, status: 503 })) as never,
    });
    track.feed(second, 24000, 1);
    await settle();
    expect(track.sample(0.5)).toBeNull();
    warn.mockRestore();
  });
});

describe('lips that know the words', () => {
  const spelt = (word: string) => lipsOf(word).map((v) => (v < 0 ? 'V' : VISEMES[v]));

  it.each([
    ['maybe', ['PP', 'V', 'PP', 'V']],
    ['phone', ['FF', 'V', 'DD']],
    ['of', ['V', 'FF']],
    ['enough', ['V', 'DD', 'V', 'FF']],
    ['comb', ['kk', 'V', 'PP']],
    ['though', ['TH', 'V']],
    ['the', ['TH', 'V']],
    ['5', ['FF', 'V', 'FF']],
    ['你好', []],
  ])('spells %s', (word, lips) => {
    expect(spelt(word)).toEqual(lips);
  });

  const read = (say: (lips: ReturnType<typeof createTranscriptLips>, at: number) => void) => {
    const stream = createVisemeStream();
    const lips = createTranscriptLips();
    const clip = mamaPapa();
    stream.feed(clip, RATE, clip.length / RATE);
    for (let i = 0; stream.work(1) > 0; i += 1) {
      say(lips, i * 0.02);
      lips.follow(stream.frames(-1));
    }
    const odds = (v: number, from: number, to: number) =>
      Math.max(
        ...stream
          .frames(-1)
          .filter((f) => f.t >= from && f.t <= to)
          .map((f) => f.odds[v])
      );
    return { lips, odds };
  };

  it.each([0, 0.7])('keeps every closure it heard, told the words at %s s', (when) => {
    let told = false;
    const { lips, odds } = read((l, at) => {
      if (told || at < when) return;
      told = true;
      l.say('Mama, papa, may');
      l.say('be. ');
    });
    expect(lips.agrees).toBe(true);
    for (const [from, to] of CLOSURES)
      expect(odds(PP, from - 0.02, to + 0.02)).toBeGreaterThan(0.5);
  });

  it('shuts the lips on a "b" the ear took for a "d", and not on a vowel', () => {
    // "pal bet fish" as heard, five frames a sound; the b comes in as a d.
    const heard = ['PP', 'aa', 'DD', 'DD', 'E', 'DD', 'FF', 'ih', 'CH', 'sil'] as const;
    const frames = heard.flatMap((v, k) =>
      Array.from({ length: 5 }, (_, i) => {
        const odds = new Float32Array(VISEMES.length).fill(0.01);
        odds[VISEMES.indexOf(v)] = 0.8;
        // The ear half hears an "m" in the vowel of "fish".
        if (k === 7) odds[PP] = 0.4;
        return { t: (k * 5 + i) * 0.02, odds };
      })
    );
    const lips = createTranscriptLips();
    lips.say('Pal bet fish. ');
    for (let i = 1; i <= frames.length; i += 1) lips.follow(frames.slice(0, i));
    const most = (k: number) => Math.max(...frames.slice(k * 5, k * 5 + 5).map((f) => f.odds[PP]));
    expect(most(2) > 0.7 || most(3) > 0.7).toBe(true);
    expect(most(7)).toBeLessThan(0.15);
    expect(most(0)).toBeGreaterThan(0.7);
  });

  it('changes nothing until there are words', () => {
    const { odds } = read(() => {});
    expect(odds(PP, 1.22, 1.33)).toBeLessThan(0.2);
  });
});
