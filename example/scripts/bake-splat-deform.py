#!/usr/bin/env python3
"""bake-splat-deform.py — bake a per-splat sparse expression-deform basis (.spd)
for a GaussianExpo gnmpack rig + a deployed SPZ.

The render pass draws SPZ splats in baked world space; the GNM rig stores
68 sparse int16 blendshape channels over its mesh vertices. This script
collapses both onto the SPZ's splat order:

    delta_world[splat] = sum_i coef[i] * B[splat, i]
    B[splat, i] = s * R @ ( sum_k w_k * bs[i, idx_k] )

where idx/w are 5-NN IDW bindings of each splat to rig vertices (same rule
as the study's show.py: sigma 0.42mm, positions in meters), s/R/T is the
similarity transform the SPZ bake applied to the ply (recovered by least
squares — verifies row-order correspondence before baking).

Requires numpy + scipy (e.g. `python3 -m venv /tmp/ge && /tmp/ge/bin/pip
install numpy scipy`).

Usage:
    bake-splat-deform.py RIG.gnmpack SPLATS.ply TARGET.spz OUT.spd

.spd layout (little-endian):
    u32 magic 0x31445053 ('SPD1')
    u32 version (1)
    u32 splatCount
    u32 channelCount
    u32 reserved
    u32 rowStart[splatCount + 1]          # entry index ranges per splat
    entries: u16 channel, i16 dx, i16 dy, i16 dz   # 8 bytes each
             deltas in world metres * DELTA_SCALE
"""

import struct
import sys

import numpy as np
from scipy.spatial import cKDTree

MAGIC = 0x31445053
VERSION = 1
DELTA_SCALE = 4e-6      # metres per i16 unit -> ±0.131 m range, ~4 µm res
K_MAX = 24              # max basis entries kept per splat
MIN_NORM = 1e-5         # drop |delta| < 0.01 mm model-space before transform
BIND_K = 5
BIND_SIGMA = 0.00042    # metres (show.py)
CHUNK = 25000


def read_gnmpack(path):
    f = open(path, "rb")
    assert f.read(8) == b"GNMP\1\0\0\0"

    def read(t, n=1):
        return np.fromfile(f, t, n)

    def arr(t, k=1):
        return read(t, k * int(read("<u4")[0])).reshape(-1, k)

    v = arr("<f4", 3)
    arr("u1")
    arr("<f4")
    tri = arr("<u4", 3)
    bones, channels = list(read("<u4", 2))
    assert bones == 0, "bone rigs not supported"
    bs = np.zeros((channels, len(v), 3), "f4")
    for b in bs:
        step = read("<f4")[0]
        ii = arr("<u2").ravel()
        b[ii] = arr("<i2", 3) * step
    return v, bs


def read_ply_positions(path):
    f = open(path, "rb")
    header = b""
    while not header.endswith(b"end_header\n"):
        header += f.read(1)
    count = int(header.split(b"element vertex ")[1].split(b"\n")[0])
    props = [l.split()[-1] for l in header.splitlines() if l.startswith(b"property")]
    off = {p: i for i, p in enumerate(props)}
    a = np.fromfile(f, "<f4", count * len(props)).reshape(count, len(props))
    return np.stack([a[:, off[b"x"]], a[:, off[b"y"]], a[:, off[b"z"]]], axis=1)


def read_spz_positions(path):
    d = open(path, "rb").read()
    assert d[:4] == b"NGSP" and struct.unpack("<I", d[4:8])[0] == 2
    n = struct.unpack("<I", d[8:12])[0]
    frac = d[13]
    raw = np.frombuffer(d, np.uint8, offset=16, count=n * 9)
    raw = raw.reshape(n, 3, 3).astype(np.int32)
    b = raw[:, :, 0] | raw[:, :, 1] << 8 | raw[:, :, 2] << 16
    b = np.where(b & 0x800000, b - (1 << 24), b)
    return b.reshape(n, 3) / (1 << frac)


def fit_similarity(src, dst):
    cs, cd = src.mean(0), dst.mean(0)
    X, Y = src - cs, dst - cd
    U, S, Vt = np.linalg.svd(X.T @ Y)
    R = Vt.T @ U.T
    if np.linalg.det(R) < 0:
        Vt[-1] *= -1
        R = Vt.T @ U.T
    s = S.sum() / np.trace(X.T @ X)
    return s, R, cd - s * (R @ cs)


def main():
    rig_path, ply_path, spz_path, out_path = sys.argv[1:5]
    v, bs = read_gnmpack(rig_path)
    channels = bs.shape[0]
    p = read_ply_positions(ply_path)
    spz = read_spz_positions(spz_path)
    n = len(p)
    assert len(spz) == n, f"spz count {len(spz)} != ply count {n}"

    # Verify row-order correspondence and recover the bake transform.
    probe = np.r_[np.arange(5000), np.arange(n - 1000, n)]
    s, R, T = fit_similarity(p[probe], spz[probe])
    err = np.linalg.norm(s * (p[probe] @ R.T) + T - spz[probe], axis=1)
    assert np.percentile(err, 99) < 0.001, f"row-order mismatch, err99={np.percentile(err, 99)}"
    print(f"transform: scale={s:.4f} T={np.round(T, 4)} err99={np.percentile(err, 99)*1000:.3f}mm")

    # 5-NN IDW binding to the rig mesh (matches show.py).
    dist, idx = cKDTree(v).query(p, BIND_K, workers=4)
    w = 1.0 / (dist ** 2 + BIND_SIGMA ** 2)
    w = (w / w.sum(1, keepdims=True)).astype("f4")

    # Per-splat sparse basis over the 68 channels, chunked for memory.
    rows = []
    kept, dropped = 0, 0
    for lo in range(0, n, CHUNK):
        hi = min(lo + CHUNK, n)
        g = bs[:, idx[lo:hi].reshape(-1), :].reshape(channels, hi - lo, BIND_K, 3)
        B = np.einsum("sk,iskc->sic", w[lo:hi], g)  # (count, ch, 3) model-space
        norms = np.linalg.norm(B, axis=2)
        for r, nm in zip(B, norms):
            keep = np.flatnonzero(nm > MIN_NORM)
            if len(keep) > K_MAX:
                order = keep[np.argsort(nm[keep])[-K_MAX:]]
                dropped += len(keep) - K_MAX
                keep = np.sort(order)
            rows.append([(int(c), s * (R @ r[c])) for c in keep])
            kept += len(keep)
    print(f"basis: {kept} entries kept, {dropped} tail-truncated, "
          f"avg {kept / n:.1f}/splat")

    row_start = np.zeros(n + 1, "<u4")
    total = 0
    for i, row in enumerate(rows):
        total += len(row)
        row_start[i + 1] = total
    entries = np.zeros((total, 4), "<i2")
    j = 0
    for row in rows:
        for ch, d in row:
            q = np.clip(np.round(d / DELTA_SCALE), -32767, 32767).astype(np.int16)
            entries[j] = (ch, q[0], q[1], q[2])
            j += 1

    with open(out_path, "wb") as o:
        o.write(struct.pack("<5I", MAGIC, VERSION, n, channels, 0))
        row_start.tofile(o)
        entries.tofile(o)
    print(f"wrote {out_path}: {n} splats, {total} entries, "
          f"{(20 + 4 * (n + 1) + 8 * total) / 1e6:.1f}MB")


if __name__ == "__main__":
    main()
