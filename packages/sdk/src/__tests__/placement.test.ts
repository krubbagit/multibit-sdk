import { describe, expect, it } from 'vitest';
import { isPlaced, placementOf, pointOf, type Spot } from '../placement';
import { mapInventory } from '../wire';

/** As a row arrives: `at` is what the server wrote of the position. */
const row = (at: object) => mapInventory({ inventoryGuid: 'i', resourceLevelId: 1, quantity: 1, ...at });

describe('what counts as a position', () => {
  it.each<[string, object, { in2d: boolean; in3d: boolean }]>([
    ['whole numbers', { x: 7, y: 9 }, { in2d: true, in3d: true }],
    ['decimals', { x: 12.5, y: 0.5 }, { in2d: true, in3d: true }],
    ['0 on both', { x: 0, y: 0 }, { in2d: false, in3d: true }],
    ['0 on one', { x: 0, y: 7 }, { in2d: false, in3d: true }],
    ['-1 on both', { x: -1, y: -1 }, { in2d: false, in3d: true }],
    ['a negative on one', { x: 7, y: -0.5 }, { in2d: false, in3d: true }],
    ['null on both', { x: null, y: null }, { in2d: false, in3d: false }],
    ['no keys', {}, { in2d: false, in3d: false }],
    ['one key only', { x: 7 }, { in2d: false, in3d: false }],
    ['null on one', { x: null, y: 7 }, { in2d: false, in3d: false }],
    ['only a height', { x: null, y: null, z: 2 }, { in2d: false, in3d: false }],
  ])('%s', (_, at, expected) => {
    expect({ in2d: isPlaced(row(at), false), in3d: isPlaced(row(at), true) }).toEqual(expected);
    expect({ in2d: !!placementOf(row(at), false), in3d: !!placementOf(row(at), true) }).toEqual(expected);
  });

  it('gives what the server left out its normal value', () => {
    expect(placementOf(row({ x: 1.25, y: -0.5 }), true)).toEqual({ x: 1.25, y: -0.5, z: 0, yaw: 0, scale: 1, mirror: false });
    expect(placementOf(row({ x: 3, y: 4, z: null, rot: null, sc: null, fx: null }), false)).toEqual({ x: 3, y: 4, z: 0, yaw: 0, scale: 1, mirror: false });
  });

  it('gives the height, the turn, the size and the mirror as they are', () => {
    expect(placementOf(row({ x: -2, y: 0, z: -0.25, rot: -90, sc: 0.5, fx: true }), true)).toEqual({
      x: -2, y: 0, z: -0.25, yaw: -90, scale: 0.5, mirror: true,
    });
  });
});

describe('a point to send', () => {
  const p = (at: unknown) => pointOf(at as Spot);

  it('is made of the spot, with 0 for a height that is left out, and a turn only when it has one', () => {
    expect(p({ x: 1, y: -2, z: 3, yaw: 45 })).toStrictEqual({ locX: 1, locY: -2, locZ: 3, locRot: 45 });
    expect(p({ x: 0, y: 0 })).toStrictEqual({ locX: 0, locY: 0, locZ: 0 });
    expect(p({ x: 0, y: 0, z: undefined, yaw: undefined })).toStrictEqual({ locX: 0, locY: 0, locZ: 0 });
    expect(p({ x: 0, y: 0, yaw: 0 })).toStrictEqual({ locX: 0, locY: 0, locZ: 0, locRot: 0 });
  });

  it.each([
    [1.0005, 1.001], [-1.0005, -1.001], [1.23456, 1.235], [-0.0004, 0], [-0.00049, 0], [0.0005, 0.001], [-0, 0],
    [509, 509], [1e6, 1e6], [-1e6, -1e6], [2.6755, 2.676], [999999.9995, 1e6],
  ])('%d metres are sent as %d', (metres, sent) => {
    expect(p({ x: metres, y: metres, z: metres })).toStrictEqual({ locX: sent, locY: sent, locZ: sent });
  });

  it.each([
    [270, -90], [359.999, 0], [-180, 180], [-179.999, 180], [180.004, 180], [540, 180], [0.4, 0], [-0.4, 0], [0.5, 0.5], [-0.5, -0.5], [0.496, 0.5],
    [-0, 0], [-0.001, 0], [360, 0], [270.13, -89.87], [45.678, 45.68], [-720.25, 0], [1e6, -80],
  ])('a yaw of %d is sent as %d', (yaw, sent) => {
    expect(p({ x: 0, y: 0, yaw })).toStrictEqual({ locX: 0, locY: 0, locZ: 0, locRot: sent });
  });

  it.each<[string, unknown]>([
    ['nothing', undefined], ['null', null], ['no x', { y: 1 }], ['no y', { x: 1 }], ['a text', { x: '1', y: 1 }], ['null on one', { x: 1, y: null }],
    ['NaN', { x: NaN, y: 1 }], ['no end', { x: 1, y: Infinity }], ['a height that is no number', { x: 1, y: 1, z: NaN }], ['a yaw that is none', { x: 1, y: 1, yaw: NaN }],
    ['too far', { x: 1_000_000.001, y: 1 }], ['too far down', { x: 1, y: 1, z: -1_000_001 }], ['far too far', { x: 1e300, y: 1 }], ['a yaw without sense', { x: 1, y: 1, yaw: 1e300 }],
  ])('%s is a mistake in the call', (_, at) => {
    expect(() => p(at)).toThrow(expect.objectContaining({ name: 'BackendError', kind: 'precondition' }));
  });
});
