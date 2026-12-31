/**
 * Viro cannot measure text and the UI kit's text does not clip, so a title
 * longer than its box spills over what is below it. This cuts a string to the
 * lines a box holds, ending in an ellipsis, with the kit's own glyph-width
 * estimate (Roboto's widths in ems; a text unit holds EM x fontSize ems).
 */
const TEXT_SCALE = 0.115;
const EM = 0.0099;
const BOLD_W = 1.04;
/** The estimate runs a little narrow on wide titles; keep that much spare. */
const SPARE = 0.94;
const ELLIPSIS = '…';

const glyphEms = (c: string): number =>
  c === ' '
    ? 0.25
    : "ijl.,:;'!|".includes(c)
      ? 0.24
      : 'frtI()-"/'.includes(c)
        ? 0.33
        : 'mwMW%@'.includes(c)
          ? 0.85
          : c !== c.toLowerCase()
            ? 0.65
            : 0.54;

const ems = (s: string): number => [...s].reduce((sum, c) => sum + glyphEms(c), 0);

export interface FitOptions {
  lines?: number;
  fontSize?: number;
  bold?: boolean;
}

/** The height in metres the kit gives `lines` of text at `fontSize`. */
export const textBlockHeight = (lines: number, fontSize = 48): number =>
  fontSize * 0.013 * lines * TEXT_SCALE;

/** `text` cut to fit `lines` lines of a box `width` metres wide. */
export function fitText(
  text: string,
  width: number,
  { lines = 1, fontSize = 48, bold = false }: FitOptions = {}
): string {
  const box = (width / TEXT_SCALE / (fontSize * EM * (bold ? BOLD_W : 1))) * SPARE;
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (!(box > 1) || lines < 1 || words.length === 0) return '';
  const out: string[] = [];
  let line = '';
  let next = 0;
  while (next < words.length && out.length < lines) {
    const word = words[next]!;
    const joined = line ? `${line} ${word}` : word;
    if (ems(joined) <= box) {
      line = joined;
      next += 1;
    } else if (line) {
      out.push(line);
      line = '';
    } else {
      // A word longer than a line takes the line alone and is cut below.
      out.push(word);
      next += 1;
    }
  }
  if (line && out.length < lines) out.push(line);
  if (next >= words.length && ems(out[out.length - 1]!) <= box) return out.join(' ');
  let last = [...out[out.length - 1]!];
  if (next < words.length) last = [...`${last.join('')} ${words[next]!}`];
  while (last.length > 0 && ems(last.join('') + ELLIPSIS) > box) last.pop();
  out[out.length - 1] = last.join('').trimEnd() + ELLIPSIS;
  return out.join(' ');
}
