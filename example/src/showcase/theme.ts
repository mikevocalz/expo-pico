import { ViroMaterials, ViroUI } from '@reactvision/react-viro';

/**
 * The neon look from the approved design. ViroUI 3.6.0 draws every button label
 * in `text`, so `primary` is a deep cyan that keeps white labels above 4.5:1,
 * and the bright cyan is used where nothing is written on it.
 */
export const NEON = '#4FE3FF';

export const PALETTE = {
  card: '#0B1424',
  panel: '#060B16',
  control: '#24405A',
  controlLit: '#30546F',
  primary: '#0B6E86',
  primaryLit: '#0C7892',
  track: '#33566F',
  fill: NEON,
  text: '#ECF7FF',
  secondaryText: '#A3BBCF',
  disabledText: '#93A8BA',
} as const;

ViroUI.setTheme(PALETTE);

ViroMaterials.createMaterials({
  showcaseEdge: { lightingModel: 'Constant', diffuseColor: '#4A86A6' },
  showcaseEdgeLit: { lightingModel: 'Constant', diffuseColor: NEON },
  showcaseHandle: { lightingModel: 'Constant', diffuseColor: '#FFFFFF' },
  showcaseGrid: { lightingModel: 'Constant', diffuseColor: '#1D3B57' },
  showcaseFloor: { lightingModel: 'Constant', diffuseColor: '#05080F' },
  showcaseDim: {
    lightingModel: 'Constant',
    diffuseColor: '#02060CB3',
    blendMode: 'Alpha',
    writesToDepthBuffer: false,
  },
  showcaseHit: {
    lightingModel: 'Constant',
    diffuseColor: '#000000',
    colorWriteMask: ['None'],
    writesToDepthBuffer: false,
  },
  tintSky: { lightingModel: 'PBR', diffuseColor: '#4E9BE0', roughness: 0.35, metalness: 0 },
  tintViolet: { lightingModel: 'PBR', diffuseColor: '#A78BFA', roughness: 0.35, metalness: 0 },
  tintMint: { lightingModel: 'PBR', diffuseColor: '#5EEAD4', roughness: 0.35, metalness: 0 },
});
