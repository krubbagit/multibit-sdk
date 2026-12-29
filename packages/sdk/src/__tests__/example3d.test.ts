// The example of a walking player from the documentation: that it compiles, and that it does what it says. The text between
// the two lines is that of the documentation; what the page has of its own comes in as `Mine`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameContract } from '../contract/types';
import { fromThree, toThree, type ThreePose } from '../coords';
import { createClient as connect, type ClientOptions, type Item, type Spot } from '../index';
import { LOC } from '../rules/__tests__/helpers';
import { memoryStorage } from '../storage';
import { deferred } from '../testing/deferred';
import { jsonResponse } from '../testing/fake-fetch';
import { BASE, data } from '../testing/fake-server';
import { CELLAR, LAB, NODES, OVERLOOK, contract, open, stone, type Row } from '../testing/world3d';
import { trackPlaces, within } from '../walk';

interface Mine {
  createClient: (options: ClientOptions<GameContract>) => ReturnType<typeof connect<GameContract>>;
  /** As those of Three.js. */
  player: { position: { x: number; y: number; z: number; set(x: number, y: number, z: number): void }; rotation: { y: number } };
  scene: { put(item: { readonly id?: string; readonly key: Item<GameContract>['key'] }, pose: ThreePose): void };
  hud: { say(text: string): void };
  movePlayer(seconds: number): void;
  /** Air per second. */
  leak: number;
}

async function page({ createClient, player, scene, hud, movePlayer, leak }: Mine) {
  // ---- the example ----
  const client = createClient({ contract, optimistic: true, places: within(30) });
  await client.players.guest();
  const save = await client.saves.latestOrNew();
  const layout = await save.layout();
  const here = () => layout.find(p => p.id === save.place?.id);

  const walk = trackPlaces(layout, save.place);
  const spots = new Map<string, Spot>();                       // where the player stood last, by place
  const kept = save.clientData as { air?: unknown } | undefined;  // can be from an older version of the page: check it
  let air = typeof kept?.air === 'number' ? kept.air : 90;

  function putPlayer() {                                        // after loading, and when the game moved the player
    const place = here();
    if (!place) return;
    const { x, y, z, rotationY } = toThree(spots.get(place.id) ?? save.position ?? { x: 0, y: 0 }, place);
    player.position.set(x, y, z);
    player.rotation.y = rotationY;
    walk.reset(place);
  }

  function drawRooms() {                                        // every room that is loaded, in the world
    for (const place of layout)
      for (const item of save.peek(place)?.items ?? [])
        if (item.placement) scene.put(item, toThree(item.placement, place));
  }

  save.on('change', drawRooms);
  save.on('placeRead', drawRooms);
  save.on('rollback', ({ reason }) => hud.say(reason.message));

  function frame(seconds: number) {                             // no request in here, but for a new place
    movePlayer(Math.min(seconds, 0.1));                         // a long pause must not carry the player through a room
    air = Math.max(0, air - seconds * leak);
    const entered = walk.step(player.position);                 // where the feet are, not the camera
    if (entered) void save.enterPlace(entered);                 // things dropped on the next line lie in the new place
    // The game has the last word on where the player is: after a trip, a defeat or a refused step. Look here and not in a
    // listener: when the last call that waits is over, nothing need have changed, and then no listener is told.
    else if (save.pending === 0 && walk.place?.id !== save.place?.id) putPlayer();
  }

  setInterval(() => {                                           // once a second; the SDK decides what is sent, also at page hide
    save.saveClientData({ air });                               // first: it does not depend on the place
    const place = here();
    if (!place || walk.place?.id !== place.id) return;          // the game does not have the player there yet
    const spot = fromThree({ ...player.position, rotationY: player.rotation.y }, place);
    spots.set(place.id, spot);
    save.savePosition(spot);
  }, 1000);

  putPlayer();
  drawRooms();
  // ---- end of the example ----
  return { save, walk, frame };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
const seconds = (n: number) => vi.advanceTimersByTimeAsync(n * 1000);
const idOf = (guid: string): string => String(NODES[guid]);

/** The hall, the Lab and the Cellar in a row along x, 10 m each; the Overlook is above the hall. */
async function world(rows: Row[] = []) {
  const east: Record<string, number> = { [LOC]: 0, [LAB]: 10, [CELLAR]: 20, [OVERLOOK]: 0 };
  const w = await open(rows, {
    routes: world => ({
      'GET /LocationNodes/forMap/7': () =>
        data(world().nodesOf(7).map(n => {
          const guid = Object.keys(east).find(g => NODES[g] === n.locationNodeId)!;
          return { ...n, originX: east[guid], originY: 0, originZ: guid === OVERLOOK ? 9 : 0, yaw: 0, sizeX: 10, sizeY: 10, sizeZ: 3 };
        })),
    }),
  });
  const player: Mine['player'] = {
    position: { x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } },
    rotation: { y: 0 },
  };
  const said: string[] = [];
  const drawn = new Map<string | undefined, ThreePose>();
  /** Opens the page, as after a reload. */
  const start = () => page({
    createClient: options => connect({ ...options, baseUrl: BASE, storage: memoryStorage(), fetch: w.s.impl }),
    player, scene: { put: (item, pose) => void drawn.set(item.id, pose) }, hud: { say: text => void said.push(text) }, movePlayer: () => undefined, leak: 1,
  });
  const game = await start();
  await seconds(0);
  const saves = (): Row[] => w.s.calls.filter(c => c.route.startsWith('PUT /GameState')).map(c => JSON.parse(c.body ?? ''));
  const stand = (x: number, y = 0) => player.position.set(x, 0, y);
  return { ...w, ...game, player, said, drawn, start, saves, stand };
}

describe('the example', () => {
  it('walks into the next room, draws both, and goes on there after a reload with the same air', async () => {
    const w = await world([stone('lamp', 1, { x: 1, y: 2 }), stone('bench', 1, { parentInvGuid: LAB, x: 0, y: 1 })]);
    expect([w.drawn.get('lamp'), w.drawn.get('bench')]).toMatchObject([{ x: 1, y: 0, z: 2 }, { x: 10, y: 0, z: 1 }]);
    w.stand(7, 2);
    w.player.rotation.y = 1;
    w.frame(10);
    expect(w.save.place?.id).toBe(idOf(LAB));
    await seconds(10);
    expect([w.world.place, w.said]).toEqual([LAB, []]);
    w.stand(0);
    w.player.rotation.y = 0;
    const again = await w.start();
    expect(again.save.place?.id).toBe(idOf(LAB));
    expect([w.player.position.x, w.player.position.z, w.player.rotation.y].map(n => Number(n.toFixed(2)))).toEqual([7, 2, 1]);
    expect(again.save.clientData).toEqual({ air: 80 });
  });

  it('a refused step, with another call behind it: the player is put back all the same', async () => {
    const w = await world();
    w.stand(3);
    await seconds(1);
    const answer = deferred<void>();
    w.fates.push(async () => (await answer.promise, jsonResponse(400, { code: 'place_not_connected' })));
    w.stand(6);
    w.frame(0.1);
    const behind = w.save.catchUp();
    expect(w.save.place?.id).toBe(idOf(LAB));
    answer.resolve();
    await behind;
    await seconds(0);
    expect([w.save.place?.id, w.save.pending, w.said.length]).toEqual([idOf(LOC), 0, 1]);
    w.frame(0.1);
    expect([w.walk.place?.id, w.player.position.x]).toEqual([idOf(LOC), 3]);
  });

  it('a step that is not even accepted, as too many calls wait: the same', async () => {
    const w = await world();
    w.stand(3);
    await seconds(1);
    const waiting = Array.from({ length: 50 }, () => w.save.catchUp());
    w.stand(6);
    w.frame(0.1);
    expect([w.walk.place?.id, w.save.place?.id]).toEqual([idOf(LAB), idOf(LOC)]);
    await Promise.all(waiting);
    await seconds(0);
    w.frame(0.1);
    expect([w.walk.place?.id, w.player.position.x, w.said]).toEqual([idOf(LOC), 3, []]);
  });

  it('the air is saved also while the game does not have the player there yet', async () => {
    const w = await world();
    await seconds(1);
    const answer = deferred<void>();
    w.fates.push(async () => (await answer.promise, jsonResponse(400, { code: 'no' })));
    const waiting = [w.save.travel('toOverlook.travel'), ...Array.from({ length: 49 }, () => w.save.catchUp())];
    w.stand(6);
    w.frame(5); // too many calls wait for this step, so it is not shown
    await seconds(10);
    expect(w.saves().slice(-1)).toEqual([{ clientData: { air: 85 } }]);
    answer.resolve();
    await Promise.all(waiting);
  });

  it('after a trip the player stands in the place it led to', async () => {
    const w = await world();
    w.stand(3);
    await seconds(1);
    await w.save.travel('toOverlook.travel');
    w.frame(0.1);
    expect([w.walk.place?.id, w.player.position]).toMatchObject([idOf(OVERLOOK), { x: 0, y: 9, z: 0 }]);
  });
});
