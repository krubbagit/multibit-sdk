import { describe, expect, it } from 'vitest';
import { isPlaced, placementOf } from '../placement';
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
