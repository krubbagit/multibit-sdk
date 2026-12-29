// Which place of a 3D game a walking player is in, for each frame. Plain numbers: this needs neither Three.js nor the rest of
// the SDK, and is one file that a page without a bundler can load.
//
// The volume of a place is a box around its origin in x and y, from the height of the origin up. Entering takes a little
// more than staying does, on every side, so a player who stands on a border does not change place with each frame.

import type { Frame } from './placement';

export type { Frame } from './placement';

/** An entry of `save.layout()`. */
export interface Volume extends Frame {
  readonly id: string;
  /** Only places on the map of the current one are compared: each map has a world of its own. Without a current one, all are. */
  readonly map: string;
  readonly size?: { readonly x: number; readonly y: number; readonly z: number };
}

/** A position in the world of Three.js, whose y is the height, such as a `Vector3`. Not a spot. */
export interface WorldPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly yaw?: never;
}

export interface Walk<P extends Volume> {
  /** The place the point was in last. */
  readonly place: P | undefined;
  /** For each frame, with where the feet are. Gives a place when the point has just entered it. */
  step(point: WorldPoint): P | undefined;
  /** After the game has moved the player: they are in this place now. */
  reset(place: { readonly id?: string } | undefined): void;
}

/** In metres: how far below its floor a place can be entered, and how far below it one stays. A floor is not that even. */
const [ENTER_BELOW, STAY_BELOW] = [0.1, 0.25];

const RADIANS = Math.PI / 180;

/** All that `step` needs, so that it makes no object. A place without a size has no numbers here, and no point is in it. */
const boxOf = <P extends Volume>(place: P) => {
  const { x = NaN, y = NaN, z = NaN } = place.size ?? {};
  const turn = place.yaw * RADIANS;
  return { place, map: place.map, cos: Math.cos(turn), sin: Math.sin(turn), x: x / 2, y: y / 2, z, volume: x * y * z };
};
type Box = ReturnType<typeof boxOf>;

/** How far the point is from the nearest wall, or -1 when it is not in the box by `margin`, `below` its floor at most. */
const depthIn = ({ place: { origin }, cos, sin, x, y, z }: Box, point: WorldPoint, margin: number, below: number): number => {
  const east = point.x - origin.x;
  const north = point.z - origin.y;
  const up = point.y - origin.z;
  const inX = x - Math.abs(east * cos + north * sin);
  const inY = y - Math.abs(north * cos - east * sin);
  // The ceiling is the floor of the place above, so what counts as below that one ends here. In a low place it is less.
  const top = z - Math.min(STAY_BELOW, z / 4) * ((STAY_BELOW + ENTER_BELOW - below) / STAY_BELOW);
  return inX >= Math.min(margin, x / 2) && inY >= Math.min(margin, y / 2) && up >= -below && up < top ? Math.min(inX, inY) : -1;
};

/**
 * Follows a player through the places of `save.layout()`, from `start` on, which is `save.place`. The smallest place wins.
 * Tell the game with `save.enterPlace` when `step` gives a place.
 * @param start needed when the game has more than one map: without it, or when it is not in the layout, the first step takes
 * the smallest place with the point in it on any map, and `step` never leaves that map. `reset` puts it right.
 * @param margin how many metres behind its walls a place is entered, at most a quarter of its side
 */
export function trackPlaces<P extends Volume>(layout: readonly P[], start: { readonly id?: string } | undefined, margin = 0.25): Walk<P> {
  const boxes = layout.map(boxOf);
  const find = (place: typeof start) => boxes.find(box => box.place.id === place?.id);
  let now = find(start);
  return {
    get place() {
      return now?.place;
    },
    step(point) {
      let best: typeof now;
      let deepest = 0;
      for (const box of boxes) {
        if (box === now || (now && box.map !== now.map) || (best && box.volume > best.volume)) continue;
        const depth = depthIn(box, point, now ? margin : 0, ENTER_BELOW);
        if (depth < 0 || (best && box.volume === best.volume && depth <= deepest)) continue;
        best = box;
        deepest = depth;
      }
      if (!best || (now && now.volume <= best.volume && depthIn(now, point, 0, STAY_BELOW) >= 0)) return undefined;
      now = best;
      return best.place;
    },
    reset(place) {
      now = find(place);
    },
  };
}

/** What a sum of decimals can be off by. */
const TINY = 1e-6;

/**
 * For `places` of `createClient`: the places at most so many metres from the one the player is at, the nearest first.
 * It is counted between the volumes, and 0 is what touches. A turned place counts as the upright box around it.
 */
export function within(metres: number): <P extends Volume>(here: P, layout: readonly P[]) => P[] {
  const bounds = ({ origin, yaw, size: { x, y, z } = { x: 0, y: 0, z: 0 } }: Volume) => {
    const [cos, sin] = [Math.abs(Math.cos(yaw * RADIANS)), Math.abs(Math.sin(yaw * RADIANS))];
    return [[origin.x, x * cos + y * sin], [origin.y, x * sin + y * cos], [origin.z + z / 2, z]];
  };
  return (here, layout) => {
    const from = bounds(here);
    return layout
      .filter(place => place.map === here.map && place.id !== here.id)
      .map(place => ({
        place,
        far: Math.hypot(...bounds(place).map(([at, side], i) => Math.max(0, Math.abs(at - from[i][0]) - (side + from[i][1]) / 2 - TINY))),
      }))
      .filter(({ far }) => far <= metres)
      .sort((a, b) => a.far - b.far)
      .map(({ place }) => place);
  };
}
