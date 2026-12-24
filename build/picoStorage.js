"use strict";
// Device-local key/value storage on react-native-mmkv.
//
// PICO publishes no player cloud-storage service, so nothing here leaves the
// device. For state that must follow a player across headsets, write it to
// your own backend keyed by `getUserProfile().userId` from
// `@expo-pico/account` and use this store as the local cache.
//
// Reads and writes are synchronous. `useStorageEntry` re-renders its
// component when the key changes, including changes made outside React.
Object.defineProperty(exports, "__esModule", { value: true });
exports.picoStorage = void 0;
exports.getString = getString;
exports.setString = setString;
exports.getNumber = getNumber;
exports.setNumber = setNumber;
exports.getBoolean = getBoolean;
exports.setBoolean = setBoolean;
exports.getJSON = getJSON;
exports.setJSON = setJSON;
exports.remove = remove;
exports.getAllKeys = getAllKeys;
exports.useStorageEntry = useStorageEntry;
const react_1 = require("react");
const react_native_mmkv_1 = require("react-native-mmkv");
// react-native-mmkv 4.x replaced `new MMKV(...)` with a factory, and
// `delete` with `remove`.
const mmkv = (0, react_native_mmkv_1.createMMKV)({ id: 'pico-hybrid-storage' });
function getString(key) {
    return mmkv.getString(key);
}
function setString(key, value) {
    mmkv.set(key, value);
}
function getNumber(key) {
    return mmkv.getNumber(key);
}
function setNumber(key, value) {
    mmkv.set(key, value);
}
function getBoolean(key) {
    return mmkv.getBoolean(key);
}
function setBoolean(key, value) {
    mmkv.set(key, value);
}
function getJSON(key) {
    const raw = mmkv.getString(key);
    if (raw == null)
        return null;
    try {
        return JSON.parse(raw);
    }
    catch {
        return null;
    }
}
function setJSON(key, value) {
    mmkv.set(key, JSON.stringify(value));
}
function remove(key) {
    mmkv.remove(key);
}
function getAllKeys() {
    return mmkv.getAllKeys();
}
/**
 * Reads `key` and re-renders when it changes. The setter stores the value as
 * a string, and the type of `initialValue` decides how it is parsed back.
 */
function useStorageEntry(key, initialValue) {
    const raw = (0, react_1.useSyncExternalStore)((onStoreChange) => {
        const listener = mmkv.addOnValueChangedListener((changedKey) => {
            if (changedKey === key)
                onStoreChange();
        });
        return () => listener.remove();
    }, () => mmkv.getString(key));
    let value;
    if (raw == null) {
        value = initialValue;
    }
    else if (typeof initialValue === 'number') {
        value = Number(raw);
    }
    else if (typeof initialValue === 'boolean') {
        value = (raw === 'true');
    }
    else {
        value = raw;
    }
    return [value, (next) => mmkv.set(key, String(next))];
}
exports.picoStorage = {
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
//# sourceMappingURL=picoStorage.js.map