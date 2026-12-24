# Scene loader

The H-Lynk scanner loader from [mikevocalz/nyc-mon](https://github.com/mikevocalz/nyc-mon/tree/main/packages/ui/rive/loader), unchanged: `scene.rml` is the source and `loader.riv` the signed build.

It is the Suspense fallback of every immersive scene. Rive's Android runtime draws `loader.riv` live onto the loader card through `example/modules/viro-rive`. Artboard `RiveLoader`, state machine `Loader`, view model `RiveLoader`.

`assets/showcase/loader.gif` is one 3 s turn of the same file's `Loading` animation, 60 frames from the Rive CLI on the card's color. It shows until the live one is ready, and where it cannot run. Render it again when `loader.riv` changes.
