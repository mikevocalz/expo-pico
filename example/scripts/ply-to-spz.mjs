#!/usr/bin/env node
// ply-to-spz.mjs — converts a standard 3DGS binary_little_endian PLY to the
// Niantic SPZ v2 layout SpzReader.cpp decodes (positions 3×i24, alpha u8,
// color 3×u8 quantized SH-DC, scale 3×u8 log, rotation FirstThree 3×u8,
// then shDegree×3-channel SH tail bytes).
//
// Usage:
//   node scripts/ply-to-spz.mjs input.ply out.spz \
//     [--translate x,y,z] [--scale s] [--yaw deg] [--max-splats n] [--stats]
//
// --scale also scales splat covariance (log-scale += ln s) and --yaw rotates
// both positions and per-splat quaternions, so the baked output is a true
// world-transformed copy — required because the render pass has no transform.

import { readFileSync, writeFileSync } from 'node:fs';

const [,, inPath, outPath, ...rest] = process.argv;
if (!inPath || !outPath) {
  console.error('usage: ply-to-spz.mjs in.ply out.spz [--translate x,y,z] [--scale s] [--yaw deg] [--max-splats n] [--stats]');
  process.exit(2);
}
const arg = (name, dflt) => {
  const i = rest.indexOf(name);
  return i >= 0 ? rest[i + 1] : dflt;
};
const translate = (arg('--translate', '0,0,0')).split(',').map(Number);
const userScale = Number(arg('--scale', '1'));
const yawDeg = Number(arg('--yaw', '0'));
const maxSplats = Number(arg('--max-splats', '0'));
const wantStats = rest.includes('--stats');

// World rotation about +Y. Positions rotate and each splat's quaternion is
// premultiplied by the same rotation (q' = qYaw * q).
const yawRad = (yawDeg * Math.PI) / 180;
const cy = Math.cos(yawRad / 2), sy = Math.sin(yawRad / 2);
const cosY = Math.cos(yawRad), sinY = Math.sin(yawRad);
const logScaleDelta = Math.log(userScale);

// ---- PLY parse ----------------------------------------------------------
const buf = readFileSync(inPath);
const headerEnd = buf.indexOf('end_header\n') + 'end_header\n'.length;
const header = buf.subarray(0, headerEnd).toString('latin1');
if (!header.includes('format binary_little_endian 1.0')) {
  throw new Error('expected binary_little_endian PLY');
}
const vertexCount = Number(header.match(/element vertex (\d+)/)[1]);
const props = [...header.matchAll(/property float (\S+)/g)].map((m) => m[1]);
const FLOATS = props.length;
const need = ['x', 'y', 'z', 'f_dc_0', 'f_dc_1', 'f_dc_2', 'opacity', 'scale_0', 'scale_1', 'scale_2', 'rot_0', 'rot_1', 'rot_2', 'rot_3'];
for (const p of need) {
  if (!props.includes(p)) throw new Error(`missing PLY property ${p}`);
}
const idx = Object.fromEntries(need.map((p) => [p, props.indexOf(p)]));
const shDegree = props.includes('f_rest_8') ? 1 : props.includes('f_rest_23') ? 2 : props.includes('f_rest_44') ? 3 : 0;
const n = maxSplats > 0 ? Math.min(vertexCount, maxSplats) : vertexCount;

const body = Buffer.alloc(vertexCount * FLOATS * 4);
buf.copy(body, 0, headerEnd, headerEnd + body.length);
const verts = new Float32Array(body.buffer, body.byteOffset, vertexCount * FLOATS);

// ---- stats --------------------------------------------------------------
const min = [Infinity, Infinity, Infinity];
const max = [-Infinity, -Infinity, -Infinity];
let rot0AbsSum = 0, rot3AbsSum = 0;
for (let i = 0; i < n; i++) {
  const o = i * FLOATS;
  for (let c = 0; c < 3; c++) {
    const v = verts[o + idx[['x', 'y', 'z'][c]]];
    if (v < min[c]) min[c] = v;
    if (v > max[c]) max[c] = v;
  }
  rot0AbsSum += Math.abs(verts[o + idx.rot_0]);
  rot3AbsSum += Math.abs(verts[o + idx.rot_3]);
}
// 3DGS convention stores the quaternion real part in rot_0. Verify: the real
// component dominates |q| for nearly-aligned splats, so its mean |rot_0|
// should clearly exceed mean |rot_3|.
const rot0IsW = rot0AbsSum / n > rot3AbsSum / n;
console.error(
  `${vertexCount} splats, ${FLOATS} floats/vtx, shDegree ${shDegree}\n` +
    `bounds x[${min[0].toFixed(3)},${max[0].toFixed(3)}] y[${min[1].toFixed(3)},${max[1].toFixed(3)}] z[${min[2].toFixed(3)},${max[2].toFixed(3)}]\n` +
    `quat: mean|rot_0|=${(rot0AbsSum / n).toFixed(3)} mean|rot_3|=${(rot3AbsSum / n).toFixed(3)} -> rot_0 is ${rot0IsW ? 'w' : 'x'}`,
);
if (wantStats) process.exit(0);

// ---- SPZ v2 encode ------------------------------------------------------
const FRACTIONAL_BITS = 12;
const posBytes = n * 9;
const alphaBytes = n;
const colorBytes = n * 3;
const scaleBytes = n * 3;
const rotBytes = n * 3;
const shTailPerSplat = shDegree === 1 ? 9 : shDegree === 2 ? 24 : shDegree === 3 ? 45 : 0;
const shBytes = n * shTailPerSplat;
const out = Buffer.alloc(16 + posBytes + alphaBytes + colorBytes + scaleBytes + rotBytes + shBytes);

out[0] = 0x4e; out[1] = 0x47; out[2] = 0x53; out[3] = 0x50; // 'NGSP'
out.writeUInt32LE(2, 4);
out.writeUInt32LE(n, 8);
out[12] = shDegree;
out[13] = FRACTIONAL_BITS;
out[14] = 0; out[15] = 0;

const pPos = 16;
const pAlpha = pPos + posBytes;
const pColor = pAlpha + alphaBytes;
const pScale = pColor + colorBytes;
const pRot = pScale + scaleBytes;
const pSh = pRot + rotBytes;

const sigmoid = (v) => 1 / (1 + Math.exp(-v));
const clamp255 = (v) => Math.max(0, Math.min(255, v));

for (let i = 0; i < n; i++) {
  const o = i * FLOATS;
  // position: scale, rotate about Y, translate; pack i24 fixed-point
  {
    const px = verts[o + idx.x] * userScale;
    const py = verts[o + idx.y] * userScale;
    const pz = verts[o + idx.z] * userScale;
    const rx = px * cosY + pz * sinY;
    const rz = -px * sinY + pz * cosY;
    const m = [rx + translate[0], py + translate[1], rz + translate[2]];
    for (let c = 0; c < 3; c++) {
      let q = Math.round(m[c] * (1 << FRACTIONAL_BITS));
      if (q > 0x7fffff) q = 0x7fffff;
      if (q < -0x800000) q = -0x800000;
      if (q < 0) q += 0x1000000;
      const p = pPos + i * 9 + c * 3;
      out[p] = q & 0xff; out[p + 1] = (q >> 8) & 0xff; out[p + 2] = (q >> 16) & 0xff;
    }
  }
  // alpha: PLY stores logit; SPZ stores post-sigmoid u8
  out[pAlpha + i] = clamp255(Math.round(sigmoid(verts[o + idx.opacity]) * 255));
  // color: byte = f_dc * 0.15 * 255 + 127.5 (SH-DC quantized)
  for (let c = 0; c < 3; c++) {
    out[pColor + i * 3 + c] = clamp255(Math.round(verts[o + idx[`f_dc_${c}`]] * 0.15 * 255 + 127.5));
  }
  // scale: PLY stores log-scale; world scale adds ln(s). byte = (s + 10) * 16
  for (let c = 0; c < 3; c++) {
    out[pScale + i * 3 + c] = clamp255(Math.round((verts[o + idx[`scale_${c}`]] + logScaleDelta + 10) * 16));
  }
  // rotation: FirstThree v2 — normalize, w>=0, (v+1)*127.5 for x,y,z
  let qx = verts[o + idx.rot_1], qy = verts[o + idx.rot_2], qz = verts[o + idx.rot_3];
  let qw = verts[o + idx.rot_0];
  if (!rot0IsW) { // defensive: unexpected ordering — treat rot_3 as w
    qw = verts[o + idx.rot_3]; qz = verts[o + idx.rot_0];
  }
  const norm = Math.hypot(qx, qy, qz, qw) || 1;
  qx /= norm; qy /= norm; qz /= norm; qw /= norm;
  // premultiply by the yaw rotation: q' = (0,sy,0,cy) * q
  if (yawRad !== 0) {
    const wx = cy * qx + sy * qz;
    const wy = cy * qy + sy * qw;
    const wz = cy * qz - sy * qx;
    const ww = cy * qw - sy * qy;
    qx = wx; qy = wy; qz = wz; qw = ww;
  }
  if (qw < 0) { qx = -qx; qy = -qy; qz = -qz; }
  out[pRot + i * 3 + 0] = clamp255(Math.round((qx + 1) * 127.5));
  out[pRot + i * 3 + 1] = clamp255(Math.round((qy + 1) * 127.5));
  out[pRot + i * 3 + 2] = clamp255(Math.round((qz + 1) * 127.5));
  // SH tail: Niantic quantize round(f * 128 + 128), f_rest in coeff-major order
  for (let s = 0; s < shTailPerSplat; s++) {
    const coeff = verts[o + idx.f_rest_0 + s] ?? 0;
    out[pSh + i * shTailPerSplat + s] = clamp255(Math.round(coeff * 128 + 128));
  }
}

writeFileSync(outPath, out);
console.error(`wrote ${out.length} bytes (${n} splats) to ${outPath}`);
