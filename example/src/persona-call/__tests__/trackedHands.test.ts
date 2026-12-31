/**
 * The self persona's driver is made without handBindings, and GaussianExpo
 * refuses tracked hands then. Raising a hand must not throw out of driveFrame.
 */
const update = jest.fn((input: { hands?: { left?: unknown; right?: unknown } }) => {
  if (input.hands?.left || input.hands?.right) {
    throw new Error('[E_INVALID_ARGUMENT] hands.right needs handBindings for that side');
  }
});

jest.mock('../gaussianPersona', () => ({
  ...jest.requireActual('../gaussianPersona'),
  gaussianPersona: (id: string) =>
    id === 'self'
      ? {
          place: jest.fn(),
          poseHands: jest.fn(),
          handRig: null,
          avatar: { rig: { expressionCount: 68 } },
          driver: { update },
        }
      : null,
}));

import { usePersonaCall } from '../personaCall.store';
import { handBus, writeHandFrame } from '../tracking';

afterEach(() => {
  handBus.left = null;
  handBus.right = null;
});

it('keeps driving the self persona when a hand is tracked', () => {
  writeHandFrame(
    'right',
    { wrist: { position: [0, 1, -0.4], orientation: [0, 0, 0, 1], radius: 0.02 } },
    1
  );
  expect(() => usePersonaCall.getState().driveFrame()).not.toThrow();
  expect(update).toHaveBeenCalledTimes(1);
});
