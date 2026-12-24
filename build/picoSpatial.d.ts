export type Subscription = {
    remove: () => void;
};
/** Sizes are in dp. `widthDp` and `heightDp` go together. */
export type WindowProperties = {
    widthDp?: number;
    heightDp?: number;
    /** `true` minimizes the window, `false` restores it. Needs Full Space. */
    minimized?: boolean;
};
/**
 * Resizes, minimizes or restores the window hosting the app. Resolves false
 * when the Spatial SDK is not linked or `@expo-pico/spatial` rejects, for
 * example for a size outside the OS limits.
 */
export declare function setWindowContainerProperties(props: WindowProperties): Promise<boolean>;
export type GazePose = {
    position: {
        x: number;
        y: number;
        z: number;
    };
    rotation: {
        x: number;
        y: number;
        z: number;
        w: number;
    };
    direction: {
        x: number;
        y: number;
        z: number;
    };
    timestamp: number;
};
export declare function onGaze(cb: (g: GazePose) => void): Subscription;
/** Latest gaze frame, or null when eye tracking is unavailable or has no frame yet. */
export declare function getGazeSnapshot(): Promise<GazePose | null>;
export type BodyJoint = {
    /** The PICO Spatial SDK joint name, for example `left-wrist`. */
    name: string;
    position: [number, number, number];
    rotation: [number, number, number, number];
};
export declare function onBody(cb: (joints: BodyJoint[], timestamp: number) => void): Subscription;
/** Asks PICO OS for Full Space. Resolves true once the OS allows it. */
export declare function requestFullSpace(): Promise<boolean>;
/** Leaves the Full Space `requestFullSpace` entered. */
export declare function exitFullSpace(): Promise<boolean>;
//# sourceMappingURL=picoSpatial.d.ts.map