# Scene loader

The loading animation for each immersive scene, written in RML for the Rive CLI 1.16.

- Preview: `rive example/assets/rive/scene-loader`
- Check: `rive example/assets/rive/scene-loader --verify`
- Export: `rive login`, then `rive example/assets/rive/scene-loader --publish`. Writes `build/scene-loader.riv`.

View model `Loader`: `primary` (color), `ready` (boolean, plays the exit), `still` (boolean, reduced motion).

The example plays `assets/showcase/loader-*.gif`, 36 frames at 20 fps taken from these artboards with `rive --screenshot` and placed on the loader card's color. The published `@reactvision/react-viro` 3.6.0 has no Rive panel. When it has one, load the exported `.riv` in `src/showcase/SceneLoader.tsx` and delete the GIFs.
