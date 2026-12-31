import {
  XR_HAND_JOINTS,
  bundleSource,
  conversationOf,
  eyeAnchor,
  handSample,
  lookDirectionTo,
  mouthFace,
  splatPlacement,
} from '../gaussianPersona';
import type { Vec3 } from '../layout';

const rotateY = (v: Vec3, q: [number, number, number, number]): Vec3 => {
  const angle = 2 * Math.atan2(q[1], q[3]);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
};

describe('handSample', () => {
  it('is undefined for an untracked hand', () => {
    expect(handSample(null)).toBeUndefined();
  });

  it('puts Viro joints in OpenXR order and marks the palm invalid', () => {
    const sample = handSample({
      at: 1,
      joints: {
        wrist: { position: [0, 0, 0], orientation: [0, 0, 0, 1], radius: 0.01 },
        indexTip: { position: [0, 0, 0], orientation: [0.1, 0.2, 0.3, 0.9], radius: 0.01 },
        thumbTip: { position: [0, 0, 0], radius: 0.01 },
      },
    });
    expect(sample).toBeDefined();
    const q = new Float32Array(sample!.orientations);
    const valid = new Uint8Array(sample!.orientationValid);
    expect(q).toHaveLength(26 * 4);
    expect(valid).toHaveLength(26);
    const tip = XR_HAND_JOINTS.indexOf('index-tip');
    expect(Array.from(q.slice(tip * 4, tip * 4 + 4))).toEqual(
      [0.1, 0.2, 0.3, 0.9].map((v) => Math.fround(v))
    );
    expect(valid[tip]).toBe(1);
    expect(valid[XR_HAND_JOINTS.indexOf('wrist')]).toBe(1);
    expect(valid[XR_HAND_JOINTS.indexOf('palm')]).toBe(0);
    expect(valid[XR_HAND_JOINTS.indexOf('thumb-tip')]).toBe(0);
  });

  it('is undefined when no joint has an orientation', () => {
    expect(
      handSample({ at: 0, joints: { wrist: { position: [0, 0, 0], radius: 0 } } })
    ).toBeUndefined();
  });
});

describe('mouthFace', () => {
  it('tracks only the mouth channels and copies their weights', () => {
    const expression = new Array(68).fill(0.5);
    const face = mouthFace(expression, [24, 32, 99], 68);
    const weights = new Float32Array(face.weights);
    const tracked = new Uint8Array(face.trackedChannels!);
    expect(weights).toHaveLength(68);
    expect(weights[24]).toBe(0.5);
    expect(weights[32]).toBe(0.5);
    expect(weights[12]).toBe(0);
    expect(tracked.reduce((a, b) => a + b, 0)).toBe(2);
    expect(tracked[12]).toBe(0);
  });
});

describe('eyeAnchor and splatPlacement', () => {
  it('puts the eye point of the scene at the placement, facing its yaw', () => {
    const eye = eyeAnchor([-0.1, 1.4, -0.12], [0.1, 1.72, 0.1]);
    expect(eye[1]).toBeCloseTo(1.6);
    for (const yaw of [0, 90, -135]) {
      const target: Vec3 = [0.4, 1.5, -1.5];
      const placement = splatPlacement({ position: target, yaw }, eye);
      const world = rotateY(eye, placement.rotation).map((v, i) => v + placement.position[i]);
      world.forEach((v, i) => expect(v).toBeCloseTo(target[i]));
      // +Z (where the persona faces) turns to the yaw direction.
      const forward = rotateY([0, 0, 1], placement.rotation);
      expect(forward[0]).toBeCloseTo(Math.sin((yaw * Math.PI) / 180));
      expect(forward[2]).toBeCloseTo(Math.cos((yaw * Math.PI) / 180));
    }
  });
});

describe('lookDirectionTo', () => {
  it('looks straight ahead at a target in front at eye height', () => {
    const d = lookDirectionTo({ position: [0, 1.5, 0], yaw: 0 }, [0, 1.5, 2]);
    expect(d.yawRadians).toBeCloseTo(0);
    expect(d.pitchRadians).toBeCloseTo(0);
  });

  it('turns toward +X with positive yaw and looks up at a higher target', () => {
    const d = lookDirectionTo({ position: [0, 1.5, 0], yaw: 0 }, [0.3, 1.7, 2]);
    expect(d.yawRadians).toBeGreaterThan(0);
    expect(d.pitchRadians).toBeGreaterThan(0);
  });

  it('clamps targets behind to a comfortable range', () => {
    const d = lookDirectionTo({ position: [0, 1.5, 0], yaw: 0 }, [1, 1.5, -2]);
    expect(d.yawRadians).toBe(0.42);
  });
});

describe('conversationOf', () => {
  it('maps speech and AI state', () => {
    expect(conversationOf('listening', true)).toBe('speaking');
    expect(conversationOf('thinking', false)).toBe('thinking');
    expect(conversationOf('idle', false)).toBe('listening');
  });
});

describe('bundleSource', () => {
  const ok = (bytes: number) =>
    ({
      ok: true,
      status: 200,
      headers: { get: () => null },
      arrayBuffer: async () => new ArrayBuffer(bytes),
    }) as unknown as Response;

  it('reads files next to the manifest and checks their size', async () => {
    const fetcher = jest.fn(async () => ok(8));
    const src = bundleSource('https://cdn.test/mina/manifest.json', '{}', fetcher as never);
    await expect(src.read('splats.ply', 8)).resolves.toHaveProperty('byteLength', 8);
    expect(fetcher).toHaveBeenCalledWith('https://cdn.test/mina/splats.ply');
    await expect(src.read('splats.ply', 9)).rejects.toThrow('manifest says 9');
  });

  it('refuses paths outside the bundle folder', async () => {
    const fetcher = jest.fn(async () => ok(1));
    const src = bundleSource('https://cdn.test/mina/manifest.json', '{}', fetcher as never);
    for (const path of ['../secret', '/etc/passwd', 'https://evil.test/x', 'a/../../b']) {
      await expect(src.read(path, 1)).rejects.toThrow('not inside the bundle');
    }
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('stays on the manifest host when the manifest sits at the root', async () => {
    const fetcher = jest.fn(async () => ok(1));
    const src = bundleSource('https://cdn.test/manifest.json', '{}', fetcher as never);
    await src.read('evil.test/x', 1);
    expect(fetcher).toHaveBeenCalledWith('https://cdn.test/evil.test/x');
    expect(() => bundleSource('https://cdn.test', '{}', fetcher as never)).toThrow('has no folder');
  });

  it('rejects a declared length that disagrees before reading the body', async () => {
    const arrayBuffer = jest.fn(async () => new ArrayBuffer(4));
    const fetcher = jest.fn(async () => ({
      ok: true,
      status: 200,
      headers: { get: () => '4' },
      arrayBuffer,
    }));
    const src = bundleSource('https://cdn.test/mina/manifest.json', '{}', fetcher as never);
    await expect(src.read('splats.ply', 8)).rejects.toThrow('4 bytes, manifest says 8');
    expect(arrayBuffer).not.toHaveBeenCalled();
  });
});
