// `screenshot` and `compare`, with a PNG decoder small enough to read in one sitting.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { inflateSync } from 'node:zlib';
import {
  PicoError,
  EXIT,
  deviceSerial,
  failed,
  fraction,
  insideCwd,
  integer,
  ok,
  usageError,
} from './core.mjs';

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const unsupported = (message) => new PicoError(EXIT.USAGE, 'unsupported-image', message);

// Decodes 8-bit RGB or RGBA, non-interlaced PNG: what `adb screencap` and the
// CLI's spatial capture write. Anything else is rejected by name.
export function decodePng(buffer, label = 'image') {
  if (buffer.subarray(0, 2).equals(Buffer.from([0xff, 0xd8])))
    throw unsupported(
      `${label} is a JPEG. Real-device captures through App Function are JPEG; capture to a .png path or convert it first.`
    );
  if (!buffer.subarray(0, 8).equals(PNG_SIGNATURE)) throw unsupported(`${label} is not a PNG file`);
  let header;
  const data = [];
  for (let offset = 8; offset + 8 <= buffer.length;) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('latin1', offset + 4, offset + 8);
    const body = buffer.subarray(offset + 8, offset + 8 + length);
    if (body.length !== length) throw unsupported(`${label} is truncated in its ${type} chunk`);
    if (type === 'IHDR') header = body;
    else if (type === 'IDAT') data.push(body);
    else if (type === 'IEND') break;
    offset += 12 + length;
  }
  if (!header || data.length === 0) throw unsupported(`${label} has no IHDR or IDAT chunk`);
  const width = header.readUInt32BE(0);
  const height = header.readUInt32BE(4);
  const [depth, colorType, , , interlace] = header.subarray(8);
  const channels = { 2: 3, 6: 4 }[colorType];
  if (depth !== 8 || !channels || interlace !== 0)
    throw unsupported(
      `${label} is bit depth ${depth}, color type ${colorType}, interlace ${interlace}; only 8-bit RGB or RGBA non-interlaced PNG is supported`
    );
  const stride = width * channels;
  const raw = inflateSync(Buffer.concat(data));
  if (raw.length !== (stride + 1) * height)
    throw unsupported(`${label} pixel data does not match ${width}x${height}`);
  const pixels = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = y * stride;
    for (let x = 0; x < stride; x++) {
      const value = raw[y * (stride + 1) + 1 + x];
      const left = x >= channels ? pixels[line + x - channels] : 0;
      const up = y > 0 ? pixels[line - stride + x] : 0;
      const upLeft = x >= channels && y > 0 ? pixels[line - stride + x - channels] : 0;
      let predicted = 0;
      if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const [a, b, c] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - upLeft)];
        predicted = a <= b && a <= c ? left : b <= c ? up : upLeft;
      } else if (filter !== 0) throw unsupported(`${label} uses unknown PNG filter ${filter}`);
      pixels[line + x] = (value + predicted) & 0xff;
    }
  }
  return { width, height, channels, pixels };
}

// A pixel counts as changed when any colour channel differs by more than `tolerance`.
export function comparePng(baseline, current, tolerance = 0) {
  if (baseline.width !== current.width || baseline.height !== current.height)
    return {
      sameSize: false,
      baseline: `${baseline.width}x${baseline.height}`,
      current: `${current.width}x${current.height}`,
    };
  let changed = 0;
  const total = baseline.width * baseline.height;
  for (let i = 0; i < total; i++) {
    const a = i * baseline.channels;
    const b = i * current.channels;
    for (let c = 0; c < 3; c++)
      if (Math.abs(baseline.pixels[a + c] - current.pixels[b + c]) > tolerance) {
        changed += 1;
        break;
      }
  }
  return { sameSize: true, changedPixels: changed, totalPixels: total, ratio: changed / total };
}

const meanLuminance = ({ pixels, channels, width, height }) => {
  let sum = 0;
  for (let i = 0; i < width * height; i++)
    sum += (pixels[i * channels] + pixels[i * channels + 1] + pixels[i * channels + 2]) / 3;
  return sum / (width * height);
};

export const compare = {
  summary: 'Compare two PNG files and fail when too many pixels changed',
  options: {
    baseline: { type: 'string' },
    current: { type: 'string' },
    threshold: { type: 'string' },
    tolerance: { type: 'string' },
  },
  usage: `  --baseline FILE   Reference PNG
  --current FILE    PNG to check
  --threshold R     Largest allowed changed-pixel ratio, 0 to 1, default 0.01
  --tolerance N     Per-channel difference that still counts as equal, 0 to 255, default 0
Needs no device. 8-bit RGB or RGBA non-interlaced PNG only.`,
  run(args, ctx) {
    const threshold = fraction(args.threshold, '--threshold', 0.01);
    const tolerance = integer(args.tolerance, '--tolerance', { max: 255, fallback: 0 });
    const load = (flag) => {
      if (!args[flag]) throw usageError(`--${flag} is required`);
      const file = path.resolve(ctx.cwd, args[flag]);
      if (!existsSync(file)) throw usageError(`--${flag} not found: ${file}`);
      return decodePng(readFileSync(file), `--${flag}`);
    };
    const result = {
      ...comparePng(load('baseline'), load('current'), tolerance),
      threshold,
      tolerance,
    };
    if (!result.sameSize)
      return failed(
        'size-mismatch',
        [`baseline is ${result.baseline}, current is ${result.current}`],
        result
      );
    const line = `${result.changedPixels} of ${result.totalPixels} pixels changed (ratio ${result.ratio.toFixed(6)}, threshold ${threshold})`;
    return result.ratio > threshold ? failed('pixels-changed', [line], result) : ok([line], result);
  },
};

export const screenshot = {
  summary: 'Capture a screenshot with `capture screenshot` and validate the file',
  options: {
    device: { type: 'string' },
    out: { type: 'string' },
    replace: { type: 'boolean' },
    spatial: { type: 'boolean' },
    size: { type: 'string' },
    'camera-text': { type: 'string' },
    'allow-blank': { type: 'boolean' },
  },
  usage: `  --device SERIAL      Required
  --out FILE           Required, inside the working directory. Use .png for \`compare\`.
  --replace            Overwrite an existing file
  --spatial            Raw spatial screencap; needs --size
  --size WxH           Spatial capture size, for example 1920x1080
  --camera-text TEXT   English camera instruction passed to the CLI's --text (camera viewpoint capture)
  --allow-blank        Accept a frame whose mean luminance is under 10 of 255`,
  run(args, ctx) {
    const serial = deviceSerial(args.device);
    const out = insideCwd(args.out, '--out', ctx.cwd);
    if (args.size && !/^\d+x\d+$/.test(args.size))
      throw usageError(`--size must be WxH: ${args.size}`);
    if (Boolean(args.spatial) !== Boolean(args.size))
      throw usageError('--spatial and --size go together');
    const cliArgs = [
      'capture',
      'screenshot',
      '--device',
      serial,
      '--out',
      out,
      ...(args.replace ? ['--replace'] : []),
      ...(args.spatial ? ['--spatial', '--size', args.size] : []),
      ...(args['camera-text'] ? ['--text', args['camera-text']] : []),
      '--format',
      'json',
    ];
    let result;
    let fallbackNote = null;
    try {
      result = ctx.cli(cliArgs, { timeout: 5 * 60 * 1000 });
    } catch (error) {
      // PICO CLI 1.0.1 fails on PICO OS 5 ROMs in two ways before it captures anything: it runs
      // `cmd power wakeup`, which the ROM rejects, or it passes `screencap` an option the ROM's
      // screencap does not know. Plain `adb screencap -p` still captures the compositor there, so
      // a display capture (not --spatial, not a camera move) falls back to it.
      if (!shouldFallBack(error, args)) throw error;
      fallbackNote = `PICO CLI capture failed on this ROM (${firstLine(error.message)}); captured with adb screencap instead`;
      result = adbScreencap(ctx, serial, pngPath(out), args.replace);
    }
    if (result.dry) return ok([], {});
    const file = result.data?.outPath ?? result.data?.result?.outPath ?? out;
    const data = { serial, file, route: result.data?.result?.route ?? null };
    if (fallbackNote && file !== out)
      fallbackNote += `; adb writes PNG, so it was saved as ${file}`;
    if (fallbackNote) data.fallback = fallbackNote;
    if (!existsSync(file))
      return failed('file-missing', [`the CLI reported success but ${file} does not exist`], data);
    const bytes = readFileSync(file);
    data.bytes = bytes.length;
    if (bytes.subarray(0, 2).equals(Buffer.from([0xff, 0xd8]))) {
      data.format = 'jpeg';
      return ok(
        [`saved ${file} (JPEG, ${bytes.length} bytes, route ${data.route}); not decoded`],
        data
      );
    }
    const image = decodePng(bytes, file);
    Object.assign(data, {
      format: 'png',
      width: image.width,
      height: image.height,
      meanLuminance: Number(meanLuminance(image).toFixed(2)),
    });
    const line = `saved ${file} (PNG ${image.width}x${image.height}, route ${data.route}, mean luminance ${data.meanLuminance})`;
    const lines = fallbackNote ? [line, fallbackNote] : [line];
    return data.meanLuminance < 10 && !args['allow-blank']
      ? failed(
          'blank-frame',
          [
            ...lines,
            'the frame is almost black: the display may be asleep or the scene not rendered yet',
          ],
          data
        )
      : ok(lines, data);
  },
};

// Only the two known OS 5 failures fall back, and only for a plain display capture.
const FALLBACK_PATTERNS = [
  /Unknown command: wakeup/,
  /screencap: invalid option/,
  // A .png path on a headset: the CLI only writes JPEG there, through an App Function that
  // PICO OS 5 does not have.
  /Real-device screenshots use the App Function/,
];
function shouldFallBack(error, args) {
  if (args.spatial || args['camera-text']) return false;
  if (!(error instanceof PicoError) || error.code !== 'cli-failed') return false;
  return FALLBACK_PATTERNS.some((pattern) => pattern.test(error.message));
}

// adb writes PNG, so a .jpg/.jpeg path gets a .png sibling instead of PNG bytes under a JPEG name.
const pngPath = (file) => file.replace(/\.jpe?g$/i, '.png');

const firstLine = (message) => String(message).split('\n')[0].slice(0, 200);

// `adb screencap -p` on the device, then `adb pull`: stdout stays text, so the PNG never passes
// through a UTF-8 decode.
function adbScreencap(ctx, serial, out, replace) {
  if (existsSync(out) && !replace)
    throw new PicoError(EXIT.USAGE, 'usage', `${out} exists; pass --replace to overwrite it`);
  const remote = '/data/local/tmp/expo-pico-screenshot.png';
  const step = (args, what) => {
    const result = ctx.exec('adb', ['-s', serial, ...args], { timeout: 60 * 1000 });
    if (result.dry) return result;
    if (result.status !== 0)
      throw new PicoError(
        EXIT.CLI_FAILED,
        'capture-failed',
        `adb ${what} failed (exit ${result.status}): ${(result.stderr || result.stdout || '').trim()}`
      );
    return result;
  };
  const shot = step(['shell', 'screencap', '-p', remote], 'screencap');
  if (shot.dry) return shot;
  step(['pull', remote, out], 'pull');
  ctx.exec('adb', ['-s', serial, 'shell', 'rm', '-f', remote], { soft: true, timeout: 30 * 1000 });
  return { data: { outPath: out, result: { outPath: out, route: 'adb-screencap' } } };
}
