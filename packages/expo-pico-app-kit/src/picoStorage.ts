// Device-local key/value storage on react-native-mmkv.
//
// PICO publishes no player cloud-storage service, so nothing here leaves the
// device. For state that must follow a player across headsets, write it to
// your own backend keyed by `getUserProfile().userId` from
// `@expo-pico/account` and use this store as the local cache.
//
// Reads and writes are synchronous. `useStorageEntry` re-renders its
// component when the key changes, including changes made outside React.

import { useSyncExternalStore } from 'react';

import { createMMKV } from 'react-native-mmkv';

// react-native-mmkv 4.x replaced `new MMKV(...)` with a factory, and
// `delete` with `remove`.
const mmkv = createMMKV({ id: 'pico-hybrid-storage' });

export function getString(key: string): string | undefined {
  return mmkv.getString(key);
}

export function setString(key: string, value: string): void {
  mmkv.set(key, value);
}

export function getNumber(key: string): number | undefined {
  return mmkv.getNumber(key);
}

export function setNumber(key: string, value: number): void {
  mmkv.set(key, value);
}

export function getBoolean(key: string): boolean | undefined {
  return mmkv.getBoolean(key);
}

export function setBoolean(key: string, value: boolean): void {
  mmkv.set(key, value);
}

export function getJSON<T = unknown>(key: string): T | null {
  const raw = mmkv.getString(key);
  if (raw == null) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function setJSON(key: string, value: unknown): void {
  mmkv.set(key, JSON.stringify(value));
}

export function remove(key: string): void {
  mmkv.remove(key);
}

export function getAllKeys(): string[] {
  return mmkv.getAllKeys();
}

/**
 * Reads `key` and re-renders when it changes. The setter stores the value as
 * a string, and the type of `initialValue` decides how it is parsed back.
 */
export function useStorageEntry<T extends string | number | boolean>(
  key: string,
  initialValue?: T
): [T | undefined, (next: T) => void] {
  const raw = useSyncExternalStore(
    (onStoreChange) => {
      const listener = mmkv.addOnValueChangedListener((changedKey: string) => {
        if (changedKey === key) onStoreChange();
      });
      return () => listener.remove();
    },
    () => mmkv.getString(key)
  );

  let value: T | undefined;
  if (raw == null) {
    value = initialValue;
  } else if (typeof initialValue === 'number') {
    value = Number(raw) as T;
  } else if (typeof initialValue === 'boolean') {
    value = (raw === 'true') as T;
  } else {
    value = raw as T;
  }

  return [value, (next: T) => mmkv.set(key, String(next))];
}

export const picoStorage = {
  /** The MMKV instance, for batch operations the helpers do not cover. */
  raw: mmkv,
  getString,
  setString,
  getNumber,
  setNumber,
  getBoolean,
  setBoolean,
  getJSON,
  setJSON,
  remove,
  getAllKeys,
};
