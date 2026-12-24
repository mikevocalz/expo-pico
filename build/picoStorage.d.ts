export declare function getString(key: string): string | undefined;
export declare function setString(key: string, value: string): void;
export declare function getNumber(key: string): number | undefined;
export declare function setNumber(key: string, value: number): void;
export declare function getBoolean(key: string): boolean | undefined;
export declare function setBoolean(key: string, value: boolean): void;
export declare function getJSON<T = unknown>(key: string): T | null;
export declare function setJSON(key: string, value: unknown): void;
export declare function remove(key: string): void;
export declare function getAllKeys(): string[];
/**
 * Reads `key` and re-renders when it changes. The setter stores the value as
 * a string, and the type of `initialValue` decides how it is parsed back.
 */
export declare function useStorageEntry<T extends string | number | boolean>(key: string, initialValue?: T): [T | undefined, (next: T) => void];
export declare const picoStorage: {
    /** The MMKV instance, for batch operations the helpers do not cover. */
    raw: import("react-native-mmkv").MMKV;
    getString: typeof getString;
    setString: typeof setString;
    getNumber: typeof getNumber;
    setNumber: typeof setNumber;
    getBoolean: typeof getBoolean;
    setBoolean: typeof setBoolean;
    getJSON: typeof getJSON;
    setJSON: typeof setJSON;
    remove: typeof remove;
    getAllKeys: typeof getAllKeys;
};
//# sourceMappingURL=picoStorage.d.ts.map