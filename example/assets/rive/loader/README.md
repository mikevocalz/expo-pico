# Scene loader

The H-Lynk scanner loader from [mikevocalz/nyc-mon](https://github.com/mikevocalz/nyc-mon/tree/main/packages/ui/rive/loader), unchanged: `scene.rml` is the source and `loader.riv` the signed build.

It shows while an immersive scene loads. Artboard `RiveLoader`, state machine `Loader`, view model `RiveLoader`.

`@reactvision/react-viro` 3.6.0 has nothing that draws a `.riv` inside a scene, so the scene plays `assets/showcase/loader.gif`: one 3 s turn of the `Loading` animation, 60 frames from the Rive CLI, on the loader card's color. When Viro exports a Rive panel, give it `loader.riv` in `src/showcase/SceneLoader.tsx` and delete the GIF.
