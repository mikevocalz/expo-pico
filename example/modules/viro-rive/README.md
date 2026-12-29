# viro-rive

Plays a `.riv` inside a Viro scene on Android, on the published `@reactvision/react-viro`. Private to the example app.

Viro's public `AndroidViewTexture` owns an Android `Surface` whose content shows on a material. Viro normally fills it by drawing a view in software, which Rive's GPU view cannot do. This module keeps that drawing off and gives the surface to Rive's runtime (`app.rive:rive-android`), which renders to it directly.

```ts
const panel = new ViroRivePanel();
await panel.load(
  { uri, artboard, stateMachine, viewModel },
  { material, width, height, background }
);
panel.setPlaying(true);
```

It compiles against Viro 3.6.0's classes. One accessor it needs, `AndroidViewTexture.getTextureRenderSurface()`, is package-private, so `ViewTextureSurface.java` sits in Viro's package. Check that file when Viro is updated.
