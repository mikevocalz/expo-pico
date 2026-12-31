// gen-persona-spz.mjs — emits the bundled placeholder persona bust as a
// v2 SPZ binary (NGSP container, the layout SpzReader.cpp decodes).
//
// `node example/scripts/gen-persona-spz.mjs` → example/assets/persona/persona.spz
//
// Deterministic (seeded RNG): the committed asset is reproducible byte
// for byte. The bust is authored in world space at the persona anchor —
// eye point [0, 1.35, -1.5] — since the splat pass has no transform and
// renders authored coordinates. A head ball, a neck column and a torso
// ellipsoid in the scene's cyan palette: a presence, still not a fake
// face.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const FRACTIONAL_BITS = 12; // divisor 4096
const SCALE_BIAS = 10;      // value/16 - 10  =>  encode = (s+10) * 16

const OUT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'assets',
  'persona',
  'persona.spz'
);

// mulberry32 — tiny deterministic PRNG.
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function writeI24LE(buf, offset, v) {
  buf[offset]     =  v        & 0xff;
  buf[offset + 1] = (v >> 8)  & 0xff;
  buf[offset + 2] = (v >> 16) & 0xff;
}

function packPositionMeters(meters) {
  let q = Math.round(meters * (1 << FRACTIONAL_BITS));
  if (q >  0x7fffff) q =  0x7fffff;
  if (q < -0x800000) q = -0x800000;
  if (q < 0) q += 0x1000000;
  return q;
}

function packScaleMeters(scaleM) {
  const s = Math.log(Math.max(1e-6, scaleM));
  return Math.max(0, Math.min(255, Math.round((s + SCALE_BIAS) * 16)));
}

// Niantic SPZ v2 FirstThree pack: byte = (q + 1) * 127.5, w implicit.
function packQuat(qx, qy, qz) {
  const wsq = Math.max(0, 1 - qx * qx - qy * qy - qz * qz);
  const w = Math.sqrt(wsq);
  let [x, y, z] = [qx, qy, qz];
  if (w < 0) { x = -x; y = -y; z = -z; }
  const toByte = (v) => Math.max(0, Math.min(255, Math.round((v + 1) * 127.5)));
  return [toByte(x), toByte(y), toByte(z)];
}

// Niantic SH-DC color pack.
function packColor(L) {
  const sh = (L - 0.5) / 0.2820947917;
  return Math.max(0, Math.min(255, Math.round(sh * 0.15 * 255 + 127.5)));
}

// Uniform point inside an ellipsoid centered at c with radii r.
function sampleEllipsoid(rand, c, r) {
  // Marsaglia: direction on the sphere * cube-root radius for volume.
  const u = rand() * 2 - 1;
  const phi = rand() * 2 * Math.PI;
  const s = Math.sqrt(Math.max(0, 1 - u * u));
  const d = Math.cbrt(rand());
  return [
    c[0] + s * Math.cos(phi) * r[0] * d,
    c[1] + u * r[1] * d,
    c[2] + s * Math.sin(phi) * r[2] * d,
  ];
}

function emitSpz(splats) {
  const POS_BYTES = 9;
  const REST_BYTES = 1 + 3 + 3 + 3;
  const n = splats.length;
  const buf = Buffer.alloc(16 + n * (POS_BYTES + REST_BYTES));

  buf[0] = 0x4e; buf[1] = 0x47; buf[2] = 0x53; buf[3] = 0x50; // 'NGSP'
  buf.writeUInt32LE(2, 4);
  buf.writeUInt32LE(n, 8);
  buf[12] = 0;               // shDegree
  buf[13] = FRACTIONAL_BITS;
  buf[14] = 0;               // flags
  buf[15] = 0;               // reserved

  const pPos = 16;
  const pAlpha = pPos + n * POS_BYTES;
  const pColor = pAlpha + n;
  const pScale = pColor + n * 3;
  const pRot = pScale + n * 3;

  for (let i = 0; i < n; i++) {
    const s = splats[i];
    writeI24LE(buf, pPos + i * POS_BYTES + 0, packPositionMeters(s.pos[0]));
    writeI24LE(buf, pPos + i * POS_BYTES + 3, packPositionMeters(s.pos[1]));
    writeI24LE(buf, pPos + i * POS_BYTES + 6, packPositionMeters(s.pos[2]));
    buf[pAlpha + i] = s.alpha & 0xff;
    buf[pColor + i * 3 + 0] = packColor(s.color[0]);
    buf[pColor + i * 3 + 1] = packColor(s.color[1]);
    buf[pColor + i * 3 + 2] = packColor(s.color[2]);
    buf[pScale + i * 3 + 0] = packScaleMeters(s.scale[0]);
    buf[pScale + i * 3 + 1] = packScaleMeters(s.scale[1]);
    buf[pScale + i * 3 + 2] = packScaleMeters(s.scale[2]);
    const [rx, ry, rz] = packQuat(s.quat[0], s.quat[1], s.quat[2]);
    // i8 on the wire — the packed byte can hit 0x80, which writeInt8 rejects.
    buf.writeUInt8(rx & 0xff, pRot + i * 3 + 0);
    buf.writeUInt8(ry & 0xff, pRot + i * 3 + 1);
    buf.writeUInt8(rz & 0xff, pRot + i * 3 + 2);
  }
  return buf;
}

function buildBust() {
  const rand = rng(0x5eed);
  const splats = [];
  const push = (pos, color, scaleM, alpha) =>
    splats.push({ pos, alpha: Math.round(alpha * 255), color, scale: [scaleM, scaleM, scaleM], quat: [0, 0, 0] });

  // Scene palette — linear-light channels around #4FE3FF, dimmed.
  const cyanHi = [0.30, 0.86, 1.0];
  const cyanLo = [0.10, 0.42, 0.62];
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  // Head: ball at the eye point [0, 1.35, -1.5], radius 0.11.
  for (let i = 0; i < 14000; i++) {
    const p = sampleEllipsoid(rand, [0, 1.35, -1.5], [0.105, 0.115, 0.105]);
    push(p, mix(cyanHi, cyanLo, rand() * 0.5), 0.012 + rand() * 0.008, 0.8);
  }
  // Neck column.
  for (let i = 0; i < 3000; i++) {
    const p = sampleEllipsoid(rand, [0, 1.21, -1.5], [0.045, 0.07, 0.045]);
    push(p, mix(cyanHi, cyanLo, 0.5 + rand() * 0.3), 0.012 + rand() * 0.008, 0.75);
  }
  // Torso / shoulders: ellipsoid centered [0, 1.02, -1.5].
  for (let i = 0; i < 20000; i++) {
    const p = sampleEllipsoid(rand, [0, 1.02, -1.5], [0.17, 0.26, 0.10]);
    push(p, mix(cyanLo, cyanHi, rand() * 0.35), 0.014 + rand() * 0.01, 0.7);
  }
  return splats;
}

const splats = buildBust();
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, emitSpz(splats));
console.log(`persona.spz: ${splats.length} splats -> ${OUT}`);
