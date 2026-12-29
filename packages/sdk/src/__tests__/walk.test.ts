// The expected values are worked out by hand from what `walk.ts` promises and from the engine's contract (E-8). A point is one
// of Three.js: x, height, y.
import { describe, expect, it } from 'vitest';
import { toLocal, toWorld } from '../coords';
import { trackPlaces, within, type Volume, type WorldPoint } from '../walk';

type Size = readonly [x: number, y: number, z: number];
const box = (id: string, [x, y, z]: Size, size?: Size, yaw = 0, map = '7'): Volume => ({
  id, map, origin: { x, y, z }, yaw, ...(size && { size: { x: size[0], y: size[1], z: size[2] } }),
});
const p = (x: number, y: number, height = 0): WorldPoint => ({ x, y: height, z: y });
/** The ids of what is entered on a way. */
const way = (layout: readonly Volume[], start: string | undefined, points: readonly WorldPoint[], margin?: number): string[] => {
  const walk = trackPlaces(layout, start === undefined ? undefined : { id: start }, margin);
  return points.flatMap(point => walk.step(point)?.id ?? []);
};
/** From -5 to 5 in x and y, 3 high. */
const hall = box('hall', [0, 0, 0], [10, 10, 3]);

describe('where a place is', () => {
  it('the test value of E-8: a place at (10, 20) turned by 90 degrees', () => {
    // 4 along its own x is 4 along the y of the world, so it goes from 16 to 24 there, and from 9 to 11 in x.
    const layout = [hall, box('turned', [10, 20, 0], [8, 2, 3], 90)];
    expect(way(layout, 'hall', [p(10, 23.5, 2)])).toEqual(['turned']);
    expect(way(layout, 'hall', [p(10, 16.5, 2)])).toEqual(['turned']);
    expect(way(layout, 'hall', [p(13.5, 20, 2), p(6.5, 20, 2), p(10, 24.5, 2)])).toEqual([]);
  });

  it('positive degrees turn +x toward +y', () => {
    const layout = [hall, box('turned', [20, 20, 0], [10, 2, 3], 45)];
    expect(way(layout, 'hall', [p(17, 23), p(23, 17)])).toEqual([]);
    expect(way(layout, 'hall', [p(23, 23)])).toEqual(['turned']);
  });

  it('gives the entry of the layout itself, once, and keeps it as `place`', () => {
    const lab = box('lab', [10, 0, 0], [10, 10, 3]);
    const walk = trackPlaces([hall, lab], hall);
    expect(walk.place).toBe(hall);
    expect(walk.step(p(6, 0))).toBe(lab);
    expect(walk.step(p(6, 0))).toBeUndefined();
    expect(walk.place).toBe(lab);
  });

  it('takes no spot', () => {
    // @ts-expect-error a `Spot` with a turn is not a point of Three.js
    expect(trackPlaces([hall], hall).step({ x: 0, y: 0, z: 0, yaw: 0 })).toBeUndefined();
  });
});

describe('which place it is', () => {
  const lab = box('lab', [10, 0, 0], [10, 10, 3]); // touches the hall at x = 5

  it('two that touch: 0.25 m behind the border, both ways', () => {
    expect(way([hall, lab], 'hall', [p(5.2, 0)])).toEqual([]);
    expect(way([hall, lab], 'hall', [p(5.3, 0), p(4.8, 0), p(4.7, 0)])).toEqual(['lab', 'hall']);
  });

  it('another margin, which counts in x and y only', () => {
    expect(way([hall, lab], 'hall', [p(5.9, 0), p(6.1, 0)], 1)).toEqual(['lab']);
    expect(way([hall, box('up', [0, 0, 3], [10, 10, 3])], 'hall', [p(0, 0, 2.95)], 1)).toEqual(['up']);
  });

  it('two of one size that overlap: the current one, until it is left', () => {
    const next = box('next', [8, 0, 0], [10, 10, 3]); // from 3
    expect(way([hall, next], 'hall', [p(4, 0), p(4.9, 0), p(5.1, 0), p(4, 0), p(3.1, 0), p(2.9, 0)])).toEqual(['next', 'hall']);
  });

  it('two of one size that overlap: standing in both changes nothing, whichever is the current one', () => {
    const next = box('next', [8, 0, 0], [10, 10, 3]);
    for (const layout of [[hall, next], [next, hall]]) {
      for (const [start, x] of [['hall', 4.7], ['next', 3.3], ['hall', 3.3], ['next', 4.7]] as const) {
        expect(way(layout, start, Array(10).fill(p(x, 0)))).toEqual([]);
      }
    }
  });

  it('a room within a hall: 0.25 m inside, and out again as soon as it is left', () => {
    const cabin = box('cabin', [0, 0, 0], [4, 4, 3]); // to 2
    expect(way([hall, cabin], 'hall', [p(1.8, 0), p(1.7, 0), p(1.9, 0), p(2.01, 0)])).toEqual(['cabin', 'hall']);
  });

  it('of two of one size, the one the point is deepest in, in any order of the list', () => {
    const [left, right] = [box('left', [20, 0, 0], [10, 10, 3]), box('right', [26, 0, 0], [10, 10, 3])]; // both from 21 to 25
    for (const layout of [[hall, left, right], [hall, right, left]]) {
      expect(way(layout, 'hall', [p(22, 0)])).toEqual(['left']);
      expect(way(layout, 'hall', [p(24, 0)])).toEqual(['right']);
    }
  });

  it('a gap changes nothing', () => {
    const far = box('far', [11, 0, 0], [10, 10, 3]); // from 6
    expect(way([hall, far], 'hall', [p(5.5, 0), p(6.1, 0)])).toEqual([]);
    expect(way([hall, far], 'hall', [p(6.3, 0), p(5.5, 0)])).toEqual(['far']);
  });

  it('storeys: feet on the upper floor, or a little below it, are in the upper room', () => {
    for (const size of [[4, 4, 3], [10, 10, 3], [20, 20, 6]] as const) {
      const layout = [hall, box('up', [0, 0, 3], size)];
      expect(way(layout, 'hall', [p(0, 0, 2.85)])).toEqual([]);
      expect(way(layout, 'hall', [p(0, 0, 2.92), p(0, 0, 3), p(0, 0, 2.8)])).toEqual(['up']);
      expect(way(layout, 'up', [p(0, 0, 2.8), p(0, 0, 2.7)])).toEqual(['hall']);
    }
  });

  it('a small cellar does not take a player who stands on the floor above it', () => {
    const layout = [hall, box('cellar', [0, 0, -3], [4, 4, 3])];
    expect(way(layout, 'hall', [p(0, 0, 0), p(0, 0, -0.05), p(0, 0, -0.2)])).toEqual([]);
    expect(way(layout, 'cellar', [p(0, 0, -0.2), p(0, 0, 0)])).toEqual(['hall']);
  });

  it('a place without a size is never entered, and left for one that has a size', () => {
    const point = box('point', [0, 0, 0]);
    expect(way([hall, point], 'hall', [p(0, 0)])).toEqual([]);
    expect(way([hall, point], 'point', [p(5.1, 0), p(4.7, 0)])).toEqual(['hall']);
  });

  it('another map is never entered, until the game took the player there', () => {
    const other = box('other', [0, 0, 0], [2, 2, 3], 0, '8');
    const walk = trackPlaces([hall, other], hall);
    expect(walk.step(p(0, 0))).toBeUndefined();
    walk.reset({ id: 'other' });
    expect(walk.place).toBe(other);
    expect(walk.step(p(4, 0))).toBeUndefined();
  });

  it('a thin one can be entered', () => {
    const [wall, step] = [box('wall', [5.1, 0, 0], [0.2, 10, 3]), box('step', [0, 0, 1], [2, 2, 0.2])];
    expect(way([hall, wall], 'hall', [p(5.02, 0), p(5.1, 0)])).toEqual(['wall']);
    expect(way([hall, step], 'hall', [p(0, 0, 1.1)])).toEqual(['step']);
  });

  it('a jump gives the place at the new point', () => {
    const far = box('far', [100, 0, 0], [10, 10, 3]);
    expect(way([hall, lab, far], 'hall', [p(100, 0)])).toEqual(['far']);
  });

  it('a point that is no number changes nothing', () => {
    expect(way([hall, lab], 'hall', [p(NaN, 0), p(10, NaN), p(10, 0, NaN)])).toEqual([]);
  });

  it('without a start: the smallest with the point, without a margin', () => {
    const cabin = box('cabin', [0, 0, 0], [4, 4, 3]);
    for (const start of [undefined, 'gone']) expect(way([hall, cabin, lab], start, [p(50, 0), p(1.95, 0)])).toEqual(['cabin']);
  });

  it('without a start the places of all maps count, until one is entered or `reset`', () => {
    const other = box('other', [0, 0, 0], [5, 5, 3], 0, '8');
    const walk = trackPlaces([hall, other], undefined);
    expect([walk.step(p(0, 0))?.id, walk.step(p(4, 0))]).toEqual(['other', undefined]);
    walk.reset(hall);
    expect([walk.step(p(0, 0)), walk.place?.id]).toEqual([undefined, 'hall']);
  });

  it('`reset` moves without a report', () => {
    const walk = trackPlaces([hall, lab], hall);
    walk.reset(lab);
    expect([walk.place, walk.step(p(10, 0))]).toEqual([lab, undefined]);
    walk.reset(undefined);
    expect([walk.place, walk.step(p(10, 0))]).toEqual([undefined, lab]);
  });
});

describe('jitter', () => {
  const sizes: Record<string, Size> = { smaller: [4, 4, 2], equal: [10, 10, 3], larger: [20, 20, 6] };
  const sides: [string, (s: Size) => Size, (off: number) => WorldPoint][] = [
    ['+x', s => [5 + s[0] / 2, 0, 0], off => p(5 + off, 0)],
    ['-x', s => [-5 - s[0] / 2, 0, 0], off => p(-5 - off, 0)],
    ['+y', s => [0, 5 + s[1] / 2, 0], off => p(0, 5 + off)],
    ['-y', s => [0, -5 - s[1] / 2, 0], off => p(0, -5 - off)],
    ['above', () => [0, 0, 3], off => p(0, 0, 3 + off)],
    ['below', s => [0, 0, -s[2]], off => p(0, 0, off)],
  ];
  /** The most entries of 1,000 steps to and fro, wherever near the border that is. */
  const worst = (layout: readonly Volume[], at: (off: number) => WorldPoint, by: number): number => {
    let most = 0;
    for (const { id: start } of layout) {
      for (let off = -0.6; off < 0.6; off += 0.01) {
        const steps = Array.from({ length: 1000 }, (_, i) => at(off + (i % 2 ? by : -by)));
        most = Math.max(most, way(layout, start, steps).length);
      }
    }
    return most;
  };

  describe.each(Object.keys(sizes))('a neighbour that is %s', name => {
    it.each(sides)('on the side %s: one change at most', (side, origin, at) => {
      const layout = [hall, box('next', origin(sizes[name]), sizes[name])];
      // 0.2 m in all along the floor, and 0.14 m up and down.
      expect(worst(layout, at, side === 'above' || side === 'below' ? 0.07 : 0.1)).toBe(1);
    });
  });

  it('on the wall of a room within the hall', () => {
    const cabin = box('cabin', [0, 0, 0], [4, 4, 2]);
    for (const at of [(off: number) => p(2 + off, 0), (off: number) => p(0, -2 - off), (off: number) => p(0, 0, 2 + off)]) {
      expect(worst([hall, cabin], at, 0.07)).toBe(1);
    }
  });
});

describe('a random way', () => {
  /** Two storeys of 4 x 4 rooms that touch, all turned by 30 degrees. */
  const turn = { origin: { x: 3, y: -8, z: 1 }, yaw: 30 };
  const rooms = Array.from({ length: 32 }, (_, i) => {
    const { x, y, z } = toWorld({ x: (i % 4) * 5, y: (Math.floor(i / 4) % 4) * 5, z: i < 16 ? 0 : 3 }, turn);
    return box(String(i), [x, y, z], [5, 5, 3], 30);
  });
  const cell = (id: string): number[] => [Number(id) % 4, Math.floor(Number(id) / 4) % 4, Number(id) < 16 ? 0 : 1];

  it.each([0.05, 2])('in steps of up to %s m enters only rooms with the point in them', stride => {
    let seed = 7;
    const random = (): number => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const walk = trackPlaces(rooms, rooms[0]);
    let [x, y, z] = [0, 0, 0];
    let entries = 0;
    let goal = [0, 0, 0];
    for (let i = 0; i < 40_000; i++) {
      if (i % 200 === 0) goal = [random() * 20 - 2.5, random() * 20 - 2.5, random() * 5];
      [x, y, z] = [x, y, z].map((at, axis) => at + Math.max(-stride, Math.min(stride, goal[axis] - at)) * random());
      const world = toWorld({ x, y, z }, turn);
      const before = walk.place!;
      const entered = walk.step({ x: world.x, y: world.z, z: world.y });
      if (!entered) continue;
      entries++;
      const local = toLocal(world, entered);
      expect(Math.max(Math.abs(local.x), Math.abs(local.y))).toBeLessThanOrEqual(2.25 + 1e-9);
      expect(local.z).toBeGreaterThanOrEqual(-0.1 - 1e-9);
      expect(local.z).toBeLessThan(3);
      const [from, to] = [cell(before.id), cell(entered.id)];
      if (stride < 0.25) expect(Math.max(...from.map((n, axis) => Math.abs(n - to[axis])))).toBe(1);
    }
    expect(entries).toBeGreaterThan(100);
  });
});

describe('within', () => {
  const ids = (metres: number, here: Volume, others: Volume[]): string[] => within(metres)(here, [here, ...others]).map(v => v.id);

  it('0 is what touches, without the place itself', () => {
    expect(ids(0, hall, [box('touches', [10, 0, 0], [10, 10, 3]), box('corner', [10, 10, 0], [10, 10, 3]), box('apart', [10.01, 0, 0], [10, 10, 3])])).toEqual(['touches', 'corner']);
  });

  it('the nearest first; those that are as near stay in the order of the layout', () => {
    // 5, 2, 0, 0 and 2 away
    const others = [box('a', [15, 0, 0], [10, 10, 3]), box('b', [-12, 0, 0], [10, 10, 3]), box('c', [0, 10, 0], [10, 10, 3]), box('d', [0, 0, 0], [2, 2, 3]), box('e', [12, 0, 0], [10, 10, 3])];
    expect(ids(5, hall, others)).toEqual(['c', 'd', 'b', 'e', 'a']);
    expect(ids(4.9, hall, others)).toEqual(['c', 'd', 'b', 'e']);
  });

  it('counts the shortest way: 3 and 4 metres apart is 5', () => {
    const other = box('other', [13, 14, 0], [10, 10, 3]);
    expect([ids(5, hall, [other]), ids(4.9, hall, [other])]).toEqual([['other'], []]);
  });

  it('counts the height, from the floor to the ceiling', () => {
    const [upper, attic] = [box('upper', [0, 0, 3], [10, 10, 3]), box('attic', [0, 0, 6], [10, 10, 3])];
    expect([ids(0, hall, [attic, upper]), ids(3, hall, [attic, upper])]).toEqual([['upper'], ['upper', 'attic']]);
  });

  it('a turned place is taken by the upright box around it', () => {
    // Turned by 90 it is 2 wide and 10 deep: from 9 on in x, 4 away.
    const quarter = box('quarter', [10, 0, 0], [10, 2, 3], 90);
    expect([ids(4, hall, [quarter]), ids(3.9, hall, [quarter])]).toEqual([['quarter'], []]);
    // Turned by 45, a square of 10 reaches 7.07 from its middle.
    const slanted = box('slanted', [13, 0, 0], [10, 10, 3], 45);
    expect([ids(0.93, hall, [slanted]), ids(0.92, hall, [slanted])]).toEqual([['slanted'], []]);
  });

  it('a place without a size is a point; another map is never near', () => {
    expect(ids(2, hall, [box('point', [7, 0, 0]), box('other', [0, 0, 0], [10, 10, 3], 0, '8')])).toEqual(['point']);
    expect(ids(2, box('point', [7, 0, 0]), [hall])).toEqual(['hall']);
  });
});
