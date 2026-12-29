// Where things stand. The rows keep the numbers as the server sent them; what they mean depends on the kind of game,
// which only the save knows.

import type { Inventory } from './domain';

/** A point in a place. In a 3D game metres from the place's origin, z up; in a 2D game pixels of the scene, and z is 0. */
export interface Spot {
  readonly x: number;
  readonly y: number;
  readonly z?: number;
  /** Degrees. Positive turns +x toward +y. */
  readonly yaw?: number;
}

/** Where something stands, how it is turned, and how big it is drawn. */
export interface Placement extends Required<Spot> {
  /** 1 is its normal size. */
  readonly scale: number;
  /** Mirrored left to right, before it is turned. */
  readonly mirror: boolean;
}

/** Where a place is in the world of a 3D game, in metres, and how it is turned, in degrees. */
export interface Frame {
  readonly origin: { readonly x: number; readonly y: number; readonly z: number };
  readonly yaw: number;
}

type Position = Pick<Inventory, 'x' | 'y'>;

/** In a 3D game every number is a position. In a 2D game 0 and less mean that it has none, as does null in both. */
export const isPlaced = ({ x, y }: Position, is3d: boolean): boolean => x !== null && y !== null && (is3d || (x > 0 && y > 0));

export function placementOf(row: Position & Pick<Inventory, 'z' | 'rot' | 'sc' | 'fx'>, is3d: boolean): Placement | undefined {
  const { x, y, z = 0, rot: yaw = 0, sc: scale = 1, fx: mirror = false } = row;
  return isPlaced(row, is3d) ? { x: x as number, y: y as number, z, yaw, scale, mirror } : undefined;
}
