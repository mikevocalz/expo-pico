import { fitText, textBlockHeight } from '../fitText';

// The kit's estimate: ems a box holds at 48 pt.
const boxEms = (width: number, fontSize = 48) => width / 0.115 / (fontSize * 0.0099);
const emsOf = (s: string) =>
  [...s].reduce(
    (n, c) =>
      n +
      (c === ' '
        ? 0.25
        : "ijl.,:;'!|".includes(c)
          ? 0.24
          : 'frtI()-"/'.includes(c)
            ? 0.33
            : 'mwMW%@'.includes(c)
              ? 0.85
              : c !== c.toLowerCase()
                ? 0.65
                : 0.54),
    0
  );

const LONG = 'Power Rangers Cosmic Fury | E01 | Full Episode | Action Show | Power Rangers Kids';

it('leaves a title that fits alone', () => {
  expect(fitText('Lightning', 0.5)).toBe('Lightning');
  expect(fitText('  Two   words ', 0.5)).toBe('Two words');
});

it('cuts a long title to one line ending in an ellipsis', () => {
  const cut = fitText(LONG, 0.45);
  expect(cut.endsWith('…')).toBe(true);
  expect(LONG.startsWith(cut.slice(0, -1))).toBe(true);
  expect(emsOf(cut)).toBeLessThanOrEqual(boxEms(0.45));
  expect(cut.length).toBeGreaterThan(8);
});

it('fills two lines before cutting, and each line fits', () => {
  const one = fitText(LONG, 0.45, { fontSize: 40 });
  const two = fitText(LONG, 0.45, { lines: 2, fontSize: 40 });
  expect(two.length).toBeGreaterThan(one.length);
  expect(two.endsWith('…')).toBe(true);
  // Re-wrap greedily as Viro does: no more than two lines.
  let lines = 1;
  let used = 0;
  for (const word of two.split(' ')) {
    const w = emsOf(word);
    if (used > 0 && used + 0.25 + w <= boxEms(0.45, 40)) used += 0.25 + w;
    else {
      if (used > 0) lines += 1;
      used = w;
    }
  }
  expect(lines).toBeLessThanOrEqual(2);
});

it('cuts one word longer than the box, and bold fits less', () => {
  const cut = fitText('Supercalifragilisticexpialidocious', 0.2);
  expect(cut.endsWith('…')).toBe(true);
  expect(emsOf(cut)).toBeLessThanOrEqual(boxEms(0.2));
  expect(fitText(LONG, 0.45, { bold: true }).length).toBeLessThanOrEqual(
    fitText(LONG, 0.45).length
  );
});

it('returns nothing for an empty title or a box with no room', () => {
  expect(fitText('   ', 0.5)).toBe('');
  expect(fitText('Title', 0)).toBe('');
});

it('reports the height the kit reserves', () => {
  expect(textBlockHeight(2, 40)).toBeCloseTo(40 * 0.013 * 2 * 0.115, 6);
});
