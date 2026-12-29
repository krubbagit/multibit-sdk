// Where things stand. The rows keep the numbers as the server sent them; what they mean depends on the kind of game,
// which only the save knows.

import type { Inventory, StartProcessRequest } from './domain';
import { BackendError } from './errors';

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

/** What a request says about where a thing goes. */
export type Point = Pick<StartProcessRequest, 'locX' | 'locY' | 'locZ' | 'locRot'>;

/** The server's limit in metres. A turn beyond it is a mistake too. */
const FARTHEST = 1_000_000;

/** Half away from zero, and never -0. */
const round = (n: number, unit: number): number => (Math.sign(n) * Math.round(Math.abs(n) * unit)) / unit || 0;

/**
 * A spot of a 3D game for a request, or throws. It is rounded as the server does it, so that what is shown before the
 * answer does not jump: metres to 3 decimals; a turn to 2, above -180 up to 180, and 0 when it is under half a degree.
 */
export function pointOf(at: Spot | undefined): Point {
  const { x, y, z = 0, yaw } = at ?? ({} as Spot);
  if (![x, y, z, yaw ?? 0].every(n => Number.isFinite(n) && Math.abs(n) <= FARTHEST)) {
    throw new BackendError('precondition', 'A spot needs x and y, and numbers up to 1,000,000.');
  }
  const point = { locX: round(x, 1000), locY: round(y, 1000), locZ: round(z, 1000) };
  if (yaw === undefined) return point;
  const turn = round(yaw, 100);
  const locRot = round(turn - 360 * Math.ceil(turn / 360 - 0.5), 100); // rounded again: the subtraction is not exact
  return { ...point, locRot: Math.abs(locRot) < 0.5 ? 0 : locRot };
}

/** Whether a row of a 3D game stands where a request of ours puts it, which can be nowhere. A turn counts only when it has one. */
export function standsAt(row: Parameters<typeof placementOf>[0], { locX, locY, locZ, locRot }: Point): boolean {
  const at = placementOf(row, true);
  return at?.x === locX && at?.y === locY && at?.z === locZ && (locRot === undefined || at?.yaw === locRot);
}
