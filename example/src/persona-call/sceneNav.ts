/**
 * The native tag of the mounted `ViroVRSceneNavigator`, captured by
 * VrSceneRoot through `findNodeHandle`. Native render passes
 * (`registerSplatPass`, future orb/spatial passes) resolve this tag back
 * to the VRT3DSceneNavigator view to reach its VROChoreographer — there
 * is no other way to address the right Viro view when several exist.
 *
 * Module-level like `headBus`: a single navigator mounts once per
 * immersive activity, so there is nothing to subscribe to.
 */

let tag: number | null = null;

export function setSceneNavTag(next: number | null): void {
  tag = typeof next === 'number' && next > 0 ? next : null;
}

export function getSceneNavTag(): number | null {
  return tag;
}
