// expo-pico-spatial uses resolveNativeModule which calls requireNativeModule
// from 'expo'. Stubs are provided via jest.config.js moduleNameMapper.
// All native modules are absent in the test environment — every SDK call
// must reject gracefully (SERVICE_UNAVAILABLE), never crash.

import { PicoErrorCode, isPicoServiceError } from '@expo-pico/platform-service-common';

import * as api from '../index';

describe('expo-pico-spatial — SDK family contract', () => {
  // ── Sync accessors with fallback values ──────────────────────────────────────
  describe('sync accessors — safe fallback when native absent', () => {
    it('getSpaceState() returns unknown when native is absent', () => {
      expect(api.getSpaceState()).toBe('unknown');
    });

    it('getContainerType() returns none when native is absent', () => {
      expect(api.getContainerType()).toBe('none');
    });

    it('getSpatialCapabilities() returns all-false when native is absent', () => {
      const caps = api.getSpatialCapabilities();
      expect(caps).toEqual({ spatialSdkAvailable: false, spaceStates: false });
    });

    it('getSpatialSdkVersion() returns null when native is absent', () => {
      expect(api.getSpatialSdkVersion()).toBeNull();
    });
  });

  // ── Availability flags — all false when SDK absent ─────────────────────────
  describe('availability flags — false when SDK absent', () => {
    it('isEyeGazeAvailable() returns false', () => {
      expect(api.isEyeGazeAvailable()).toBe(false);
    });

    it('isBodyTrackingAvailable() returns false', () => {
      expect(api.isBodyTrackingAvailable()).toBe(false);
    });
  });

  // ── Spatial SDK async calls — reject with SERVICE_UNAVAILABLE ─────────────────
  describe('async SDK calls — SERVICE_UNAVAILABLE when native absent', () => {
    const sdkCases: [string, unknown[]][] = [
      ['setWindowContainerProperties', [{ widthDp: 800, heightDp: 600 }]],
      ['requestFullSpace', []],
      ['exitFullSpace', []],
    ];

    for (const [name, args] of sdkCases) {
      it(`${name}() rejects with PicoServiceError`, async () => {
        const fn = (api as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[name];
        expect(typeof fn).toBe('function');
        try {
          await fn(...args);
          fail(`${name} should have rejected`);
        } catch (e) {
          expect(isPicoServiceError(e)).toBe(true);
        }
      });

      it(`${name}() rejects with code SERVICE_UNAVAILABLE`, async () => {
        const fn = (api as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>)[name];
        await expect(fn(...args)).rejects.toMatchObject({
          code: PicoErrorCode.SERVICE_UNAVAILABLE,
        });
      });
    }
  });

  // ── getGazeSnapshot — returns null when eye gaze absent ──────────────────────
  describe('getGazeSnapshot — null when native absent', () => {
    it('resolves to null (not rejected) when NativeEyeGaze is null', async () => {
      await expect(api.getGazeSnapshot()).resolves.toBeNull();
    });
  });

  // ── Listener APIs — return valid subscription objects ────────────────────────
  describe('listener APIs — return { remove() } without throwing', () => {
    const listenerCases: [string, [unknown]][] = [
      ['addGazeListener', [() => {}]],
      ['addSpaceStateListener', [() => {}]],
      ['addBodyListener', [() => {}]],
    ];

    for (const [name, args] of listenerCases) {
      it(`${name}() returns a Subscription with remove()`, () => {
        const fn = (api as unknown as Record<string, (...a: unknown[]) => unknown>)[name];
        expect(typeof fn).toBe('function');
        let sub: unknown;
        expect(() => {
          sub = fn(...args);
        }).not.toThrow();
        expect(sub).toBeDefined();
        expect(typeof (sub as { remove(): void }).remove).toBe('function');
        expect(() => (sub as { remove(): void }).remove()).not.toThrow();
      });
    }
  });

  // ── No-throw guarantee ────────────────────────────────────────────────────────
  describe('sync methods — never throw when native absent', () => {
    it('getSpaceState() does not throw', () => {
      expect(() => api.getSpaceState()).not.toThrow();
    });

    it('getContainerType() does not throw', () => {
      expect(() => api.getContainerType()).not.toThrow();
    });

    it('getSpatialCapabilities() does not throw', () => {
      expect(() => api.getSpatialCapabilities()).not.toThrow();
    });

    it('getSpatialSdkVersion() does not throw', () => {
      expect(() => api.getSpatialSdkVersion()).not.toThrow();
    });

    it('isEyeGazeAvailable() does not throw', () => {
      expect(() => api.isEyeGazeAvailable()).not.toThrow();
    });

    it('getWindowContainerConstraints() returns null', () => {
      expect(api.getWindowContainerConstraints()).toBeNull();
    });

    it('isBodyTrackingAvailable() does not throw', () => {
      expect(() => api.isBodyTrackingAvailable()).not.toThrow();
    });

    it('openWindowContainer() returns ok: false instead of throwing', () => {
      expect(api.openWindowContainer('main').ok).toBe(false);
    });

    it('closeWindowContainer() returns ok: false instead of throwing', () => {
      expect(api.closeWindowContainer('main').ok).toBe(false);
    });
  });

  // ── Export completeness ───────────────────────────────────────────────────────
  describe('export completeness', () => {
    const syncExports = [
      'getSpaceState',
      'getContainerType',
      'getSpatialCapabilities',
      'getSpatialSdkVersion',
      'isEyeGazeAvailable',
      'getWindowContainerConstraints',
      'isBodyTrackingAvailable',
      'getLayoutBridgeStatus',
      'openWindowContainer',
      'closeWindowContainer',
    ];
    const asyncExports = [
      'setWindowContainerProperties',
      'requestFullSpace',
      'exitFullSpace',
      'getGazeSnapshot',
    ];
    const listenerExports = ['addSpaceStateListener', 'addGazeListener', 'addBodyListener'];

    for (const name of [...syncExports, ...asyncExports, ...listenerExports]) {
      it(`exports ${name}`, () => {
        expect(typeof (api as Record<string, unknown>)[name]).toBe('function');
      });
    }

    // Removed in 3.0.0: PICO Spatial SDK 6.3.4 has no API behind them.
    const removedExports = [
      'createSpatialAnchor',
      'getSceneMesh',
      'addSceneMeshUpdateListener',
      'isSceneMeshAvailable',
      'addFaceListener',
      'isFaceTrackingAvailable',
    ];

    for (const name of removedExports) {
      it(`no longer exports ${name}`, () => {
        expect((api as Record<string, unknown>)[name]).toBeUndefined();
      });
    }

    it('does not re-export raw Error constructor', () => {
      expect((api as Record<string, unknown>).Error).toBeUndefined();
    });
  });
});
