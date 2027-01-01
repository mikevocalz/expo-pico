import { assignSeats, createFloor, createGlide, pcmLevel } from '../groupCall';
import { callSeats, groupSeats, spawnPersona, type RemoteId } from '../layout';

const anchor = spawnPersona(null);
const apart = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[2] - b[2]);

describe('seats', () => {
  it('leaves a pair exactly where it was', () => {
    const seats = groupSeats(anchor, ['remote']);
    expect(seats.get('remote')).toEqual(callSeats(anchor).remote);
    expect(seats.get('self')).toEqual(callSeats(anchor).self);
    expect(seats.size).toBe(2);
  });

  it.each([
    [['remote', 'remote2']],
    [['remote', 'remote2', 'remote3']],
    [['remote', 'remote3']],
  ] as RemoteId[][][])('seats %j apart, in view and turned in', (taken) => {
    const seats = [...groupSeats(anchor, taken).values()];
    expect(seats).toHaveLength(taken.length + 1);
    for (let i = 1; i < seats.length; i += 1) {
      // The gap a pair keeps, so shoulders never touch.
      expect(apart(seats[i].position, seats[i - 1].position)).toBeCloseTo(0.74, 2);
      expect(seats[i].position[0]).toBeGreaterThan(seats[i - 1].position[0]);
    }
    for (const seat of seats) {
      const angle = (Math.atan2(seat.position[0], -seat.position[2]) * 180) / Math.PI;
      expect(Math.abs(angle)).toBeLessThan(40);
      // Everyone faces the viewer's side of the room and towards the middle.
      expect(Math.abs(seat.yaw)).toBeLessThan(75);
      if (Math.abs(angle) > 5) expect(Math.sign(seat.yaw)).toBe(-Math.sign(angle));
    }
  });

  it('fills in join order and keeps people where they sit', () => {
    let seats = assignSeats([], ['a', 'b', 'c'], false);
    expect(seats.map((s) => s.id + s.peerId)).toEqual(['remotea', 'remote2b', 'remote3c']);
    seats = assignSeats(seats, ['a', 'c'], false);
    expect(seats.map((s) => s.id + s.peerId)).toEqual(['remotea', 'remote3c']);
    seats = assignSeats(seats, ['a', 'c', 'd'], false);
    expect(seats.map((s) => s.id + s.peerId)).toEqual(['remotea', 'remote2d', 'remote3c']);
  });

  it('never leaves the first seat empty, and turns nobody away from it', () => {
    const seats = assignSeats(assignSeats([], ['a', 'b', 'c'], false), ['b', 'c'], false);
    expect(seats.map((s) => s.id + s.peerId)).toEqual(['remotec', 'remote2b']);
    expect(assignSeats([], ['a', 'b', 'c', 'd'], false)).toHaveLength(3);
  });

  it('keeps the first seat for a named AI', () => {
    const seats = assignSeats([], ['a', 'b', 'c'], true);
    expect(seats.map((s) => s.id + s.peerId)).toEqual(['remote2a', 'remote3b']);
  });
});

describe('the floor', () => {
  it('turns to who is talking, not to a cough', () => {
    const floor = createFloor<string>();
    const at = (t: number, a: number, b: number) =>
      floor.step(
        t,
        new Map([
          ['a', a],
          ['b', b],
        ])
      );
    expect(at(0, 0.1, 0)).toBeNull();
    expect(at(0.4, 0.1, 0)).toBe('a');
    expect(at(0.5, 0.02, 0.2)).toBe('a');
    expect(at(0.6, 0.1, 0)).toBe('a');
    expect(at(1, 0, 0.1)).toBe('a');
    expect(at(1.4, 0, 0.1)).toBe('b');
    expect(at(3, 0, 0)).toBe('b');
    expect(at(5, 0, 0)).toBeNull();
  });

  it('forgets someone who left', () => {
    const floor = createFloor<string>();
    floor.step(0, new Map([['a', 1]]));
    expect(floor.step(1, new Map([['a', 1]]))).toBe('a');
    expect(floor.step(1.1, new Map([['b', 0]]))).toBeNull();
  });
});

it('slides a seat over instead of jumping, and arrives', () => {
  const glide = createGlide<string>();
  const from = { position: [0, 1, 0] as [number, number, number], yaw: 170 };
  const to = { position: [1, 1, 0] as [number, number, number], yaw: -170 };
  expect(glide.step('a', from, 0.01)).toBe(from);
  const first = glide.step('a', to, 1 / 72);
  expect(first.position[0]).toBeGreaterThan(0);
  expect(first.position[0]).toBeLessThan(0.1);
  // The short way round, through 180.
  expect(first.yaw).toBeGreaterThan(170);
  let last = first;
  for (let i = 0; i < 200; i += 1) last = glide.step('a', to, 1 / 72);
  expect(last).toBe(to);
});

it('measures a voice', () => {
  expect(pcmLevel(new Int16Array(100).buffer)).toBe(0);
  expect(pcmLevel(new Int16Array(100).fill(16384).buffer)).toBeCloseTo(0.5);
  expect(pcmLevel(new ArrayBuffer(0))).toBe(0);
});
