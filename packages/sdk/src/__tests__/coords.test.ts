// The expected values come from the engine's contract (E-8) and from how Three.js turns things, not from the code.
import { describe, expect, it } from 'vitest';
import { fromThree, toLocal, toThree, toWorld, type Frame } from '../coords';

type Point = { x: number; y: number; z: number };

/** What Three.js does with a point inside an object at `at` with `rotation.y`: +x goes to (cos, 0, -sin). */
const inGroup = (at: Point, rotationY: number, p: Point): Point => ({
  x: at.x + p.x * Math.cos(rotationY) + p.z * Math.sin(rotationY),
  y: at.y + p.y,
  z: at.z - p.x * Math.sin(rotationY) + p.z * Math.cos(rotationY),
});

function expectPoint(got: Point, want: Point, digits = 9): void {
  for (const axis of ['x', 'y', 'z'] as const) expect(got[axis]).toBeCloseTo(want[axis], digits);
}

/** The place of the test value in E-8. */
const quarter = { origin: { x: 10, y: 20, z: 0 }, yaw: 90 };
const frames = [
  quarter,
  { origin: { x: 0, y: 0, z: 0 }, yaw: 0 },
  { origin: { x: -7.25, y: 3.5, z: 1.5 }, yaw: 37.5 },
  { origin: { x: 1, y: 2, z: -3 }, yaw: -179.99 },
  { origin: { x: 1, y: 2, z: 3 }, yaw: 180 },
  { origin: { x: 5, y: 5, z: 5 }, yaw: 540 },
  { origin: { x: 900_000, y: -900_000, z: 1000 }, yaw: 123.45 },
];
const spots = [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 2 }, { x: -3.125, y: 4.5, z: -0.5, yaw: 90 }, { x: 0.001, y: -20, yaw: -170 }];

describe('the test value of E-8', () => {
  it('local (1, 0, 2) in a place at (10, 20, 0) with yaw 90', () => {
    expectPoint(toWorld({ x: 1, y: 0, z: 2 }, quarter), { x: 10, y: 21, z: 2 });
    expectPoint(toThree({ x: 1, y: 0, z: 2 }, quarter), { x: 10, y: 2, z: 21 });
    expectPoint(toLocal({ x: 10, y: 21, z: 2 }, quarter), { x: 1, y: 0, z: 2 });
    expectPoint(fromThree({ x: 10, y: 2, z: 21 }, quarter), { x: 1, y: 0, z: 2 });
  });
});

describe('the way things turn', () => {
  it('yaw 90 turns +x toward +y, which is +z in Three.js', () => {
    const { rotationY } = toThree({ x: 0, y: 0, yaw: 90 });
    expect(rotationY).toBeCloseTo(-Math.PI / 2, 12);
    expectPoint(inGroup({ x: 0, y: 0, z: 0 }, rotationY, { x: 1, y: 0, z: 0 }), { x: 0, y: 0, z: 1 });
  });

  it.each(frames)('a group for a place shows its things where the world has them: yaw $yaw', place => {
    const group = toThree({ x: 0, y: 0 }, place);
    for (const spot of spots) {
      const child = toThree(spot);
      const inWorld = toThree(spot, place);
      expectPoint(inGroup(group, group.rotationY, child), inWorld, 6);
      const turns = (group.rotationY + child.rotationY - inWorld.rotationY) / (2 * Math.PI);
      expect(turns).toBeCloseTo(Math.round(turns), 9); // the same direction
    }
  });

  it('the turns of place and thing add up, and stay above -180 up to 180', () => {
    const sum = (yaw: number, placeYaw: number) => toWorld({ x: 0, y: 0, yaw }, { ...quarter, yaw: placeYaw }).yaw;
    expect([sum(170, 20), sum(-90, -90), sum(90, 90), sum(0, 540), sum(10, 20)]).toEqual([-170, 180, 180, 180, 30]);
    expect(fromThree({ x: 0, y: 0, z: 0, rotationY: Math.PI }).yaw).toBeCloseTo(180, 9);
    expect(fromThree({ x: 0, y: 0, z: 0, rotationY: 7 * Math.PI - 0.1 }).yaw).toBeCloseTo(-180 + (0.1 * 180) / Math.PI, 9);
  });
});

describe('there and back', () => {
  it.each(frames)('gives the same spot: yaw $yaw', place => {
    for (const { yaw, ...point } of spots) {
      const spot = { z: 0, ...point, yaw: yaw ?? 0 };
      for (const back of [toLocal(toWorld(spot, place), place), fromThree(toThree(spot, place), place)]) {
        expectPoint(back, spot, 8);
        expect(back.yaw).toBeCloseTo(spot.yaw, 9);
      }
    }
  });
});

describe('without a place, a height or a turn', () => {
  it('without a place only the axes change', () => {
    expect(toThree({ x: 1, y: 2, z: 3 })).toEqual({ x: 1, y: 3, z: 2, rotationY: 0 });
    expect(fromThree({ x: 1, y: 3, z: 2 })).toEqual({ x: 1, y: 2, z: 3 });
  });

  it('a missing height is the ground of the place', () => {
    const place = { origin: { x: 0, y: 0, z: 1.5 }, yaw: 0 };
    expect([toWorld({ x: 1, y: 1 }, place).z, toLocal({ x: 1, y: 1 }, place).z, toThree({ x: 1, y: 1 }, place).y, toThree({ x: 1, y: 1 }).y]).toEqual([1.5, -1.5, 1.5, 0]);
  });

  it('gives no turn when none was given, so that a move with it keeps the turn of the thing', () => {
    const point = { x: 1, y: 2, z: 3 };
    for (const spot of [toWorld(point, quarter), toLocal(point, quarter), fromThree(point), fromThree(point, quarter), fromThree({ ...point, rotationY: undefined }, quarter)]) {
      expect(spot).not.toHaveProperty('yaw');
    }
    for (const spot of [point, { ...point, yaw: undefined }]) expect(toThree(spot, quarter).rotationY).toBeCloseTo(-Math.PI / 2, 12);
    expect(fromThree({ ...point, rotationY: 0 }, quarter).yaw).toBe(-90);
  });
});

describe('a place that was looked for and not found', () => {
  const missing = [quarter].find(() => false);

  it('is refused, not taken for "no place": the thing would end up metres away', () => {
    // @ts-expect-error: it can be undefined
    expect(() => toThree({ x: 1, y: 0, z: 2 }, missing)).toThrow('Place not in save.layout(): load the save again.');
    // @ts-expect-error: it can be undefined
    expect(() => fromThree({ x: 10, y: 2, z: 21 }, missing)).toThrow('Place not in save.layout(): load the save again.');
  });

  it('without a second argument both are relative to the place, and a place that may be missing compiles once it is checked', () => {
    const place = frames.find(f => f.yaw === 90) as Frame | undefined;
    if (place) expectPoint(fromThree({ x: 10, y: 2, z: 21 }, place), { x: 1, y: 0, z: 2 });
    expect([toThree({ x: 1, y: 2 }).z, fromThree({ x: 1, y: 3, z: 2 }).y]).toEqual([2, 2]);
  });
});
