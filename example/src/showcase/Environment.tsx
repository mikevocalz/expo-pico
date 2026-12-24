import React, { memo } from 'react';
import { Viro360Image, ViroNode, ViroPolyline, ViroQuad } from '@reactvision/react-viro';

import type { Vec3 } from './layout';

const HALF = 9;
const STEP = 1.5;
const OFFSETS = Array.from({ length: (HALF * 2) / STEP + 1 }, (_, i) => -HALF + i * STEP);

const LINES: Vec3[][] = OFFSETS.flatMap((o): Vec3[][] => [
  [
    [o, 0, -HALF],
    [o, 0, HALF],
  ],
  [
    [-HALF, 0, o],
    [HALF, 0, o],
  ],
]);

/**
 * The night city and its grid floor. `backdrop={false}` leaves only the floor,
 * for the dark cinema.
 */
export const City = memo(function CityView({ backdrop = true }: { backdrop?: boolean }) {
  return (
    <ViroNode ignoreEventHandling>
      {backdrop && (
        <Viro360Image
          source={require('../../assets/showcase/night-city.jpg')}
          rotation={[0, 0, 0]}
        />
      )}
      <ViroQuad
        position={[0, -0.01, 0]}
        rotation={[-90, 0, 0]}
        width={HALF * 2}
        height={HALF * 2}
        materials={['showcaseFloor']}
      />
      {backdrop &&
        LINES.map((points, i) => (
          <ViroPolyline key={i} points={points} thickness={0.008} materials={['showcaseGrid']} />
        ))}
    </ViroNode>
  );
});
