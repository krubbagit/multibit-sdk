// Between the positions of a 3D game and those of Three.js. Plain numbers: this needs neither Three.js nor the rest of the
// SDK, and is one file that a page without a bundler can load.
//
// MultiBit: metres, z up, `yaw` in degrees, positive from +x toward +y. Three.js: y up, `rotation.y` in radians. Taking y
// for z turns the sense of rotation around, hence the minus.

import type { Frame, Spot } from './placement';

export type { Frame, Spot } from './placement';

/** A position in Three.js. */
export interface ThreePose {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** Radians, for `rotation.y`. */
  readonly rotationY: number;
}

/** A position in Three.js, such as a `Vector3`, and a turn if it has one. */
export type ThreePoint = Omit<ThreePose, 'rotationY'> & Partial<Pick<ThreePose, 'rotationY'>>;

const RADIANS = Math.PI / 180;

/** Above -180, up to 180. */
const inRange = (yaw: number): number => yaw - 360 * Math.ceil(yaw / 360 - 0.5);

const turned = (x: number, y: number, yaw: number): { x: number; y: number } => {
  const [cos, sin] = [Math.cos(yaw * RADIANS), Math.sin(yaw * RADIANS)];
  return { x: x * cos - y * sin, y: x * sin + y * cos };
};

/** From a place to the world. `yaw` is set when the spot has one. */
export function toWorld({ x, y, z = 0, yaw }: Spot, { origin, yaw: turn }: Frame): Spot & { readonly z: number } {
  const { x: east, y: north } = turned(x, y, turn);
  return { x: east + origin.x, y: north + origin.y, z: origin.z + z, ...(yaw === undefined ? {} : { yaw: inRange(yaw + turn) }) };
}

/** From the world to a place. `yaw` is set when the spot has one. */
export function toLocal({ x, y, z = 0, yaw }: Spot, { origin, yaw: turn }: Frame): Spot & { readonly z: number } {
  return { ...turned(x - origin.x, y - origin.y, -turn), z: z - origin.z, ...(yaw === undefined ? {} : { yaw: inRange(yaw - turn) }) };
}

/** Converts when there is a place. One that was looked for and not found is a mistake: the thing would end up somewhere else. */
const within = <T extends Spot>(place: readonly Frame[], spot: T, convert: (spot: Spot, place: Frame) => T): T => {
  if (!place.length) return spot;
  if (!place[0]) throw Error('Place not in save.layout(): load the save again.');
  return convert(spot, place[0]);
};

/**
 * A spot, such as an item's `placement`, for Three.js. With the place it is in, the result is in the world. Without, it is
 * relative to the place, for a `Group` that stands at `toThree({ x: 0, y: 0 }, place)`. Throws when the place is given but
 * undefined.
 */
export function toThree(spot: Spot): ThreePose;
export function toThree(spot: Spot, place: Frame): ThreePose;
export function toThree(spot: Spot, ...place: Frame[]): ThreePose {
  const { x, y, z = 0, yaw = 0 } = within<Spot>(place, { ...spot, yaw: spot.yaw ?? 0 }, toWorld);
  return { x, y: z, z: y, rotationY: 0 - yaw * RADIANS };
}

/**
 * A position in Three.js as a spot, with `yaw` when there is a `rotationY`. With a place, the position is one in the world
 * and the spot is relative to that place. Throws when the place is given but undefined. The `rotation.y` of a camera, or of
 * anything turned by `lookAt` or a quaternion, is its whole turn only with the rotation order `YXZ`.
 */
export function fromThree(point: ThreePoint): Spot & { readonly z: number };
export function fromThree(point: ThreePoint, place: Frame): Spot & { readonly z: number };
export function fromThree({ x, y, z, rotationY }: ThreePoint, ...place: Frame[]): Spot & { readonly z: number } {
  const spot = { x, y: z, z: y, ...(rotationY === undefined ? {} : { yaw: inRange(0 - rotationY / RADIANS) }) };
  return within(place, spot, toLocal);
}
