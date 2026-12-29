// Reading a 3D game through the whole client: the answers have the shapes of the real server.
import { describe, expect, it, vi } from 'vitest';
import { createClient, type ClientOptions } from '../client';
import { generateContract } from '../contract/generate';
import type { GameContract } from '../contract/types';
import { L579, LOC, PLAYER } from '../rules/__tests__/helpers';
import { memoryStorage } from '../storage';
import { game579Raw, game579Scenes } from '../testing/config-fixtures';
import { BASE, data, server, wireSave, type Routes } from '../testing/fake-server';

const contract: GameContract = generateContract(game579Raw, game579Scenes);
const OVERLOOK = 'overlook-guid';
const OVERLOOK_LEVEL = contract.resources.overlook.levels[0].id;
const [START_NODE, OVERLOOK_NODE] = [5341, 5342];
const SLOT = 900;
const CRATE = 90001;

type Row = Record<string, any>;

/** Game 579 with a slot for the axe, a Crate, and things that can be moved. */
function rules(is3d: boolean): Row {
  const raw = structuredClone(game579Raw) as Row;
  if (is3d) raw.is3d = true;
  const level = (id: number): Row => raw.resources.flatMap((r: Row) => r.resourceLevels).find((l: Row) => l.resourceLevelId === id);
  level(L579.frono).slots = [{ tagId: SLOT, count: 1, tagName: 'Hand' }];
  level(L579.axe1).tags.push({ resourceTagId: 9, tagId: SLOT, name: 'Hand', group: 'slot' });
  for (const r of raw.resources) if ([L579.wood, L579.stone].some(id => r.resourceLevels.some((l: Row) => l.resourceLevelId === id))) r.meta = '{"canTx":1}';
  raw.resources.push({
    resourceId: CRATE, name: 'Crate', rscType: 22, isUnique: true, status: 2, meta: '{"canTx":1}',
    resourceLevels: [{ resourceLevelId: CRATE, resourceId: CRATE, level: 1, cap: 50, status: 2 }],
  });
  return raw;
}

const look = { z: 0.9, rot: 90, sc: 2, fx: true };
const axe: Row = { inventoryGuid: 'axe', resourceLevelId: L579.axe1, quantity: 1, rscType: 3, status: 2, parentInvGuid: PLAYER, x: 4, y: -5, ...look };
const thing = (inventoryGuid: string, resourceLevelId: number, more: Row = {}): Row => ({ inventoryGuid, resourceLevelId, quantity: 1, status: 2, parentInvGuid: LOC, ...more });
const wood = (inventoryGuid: string, more: Row = {}): Row => thing(inventoryGuid, L579.wood, more);

interface Options extends Pick<ClientOptions<GameContract>, 'places' | 'optimistic'> {
  is3d?: boolean;
  here?: Row[];
  bag?: Row[];
  routes?: Routes;
}

async function open({ is3d = true, here = [], bag = [], routes = {}, ...options }: Options = {}) {
  const save1 = wireSave(1);
  const state = { ...save1, inventory: [...save1.inventory, ...bag] };
  const s = server({
    'GET /GameConfig/579': () => data(rules(is3d)),
    'GET /GameState/latestForGame/579': () => data(1),
    'GET /GameState/1': () => data(state),
    'GET /Processes/updateProcesses': () => data([]),
    [`GET /Inventories/forLocation/${LOC}`]: () => data(here),
    ...routes,
  });
  const client = createClient({ contract, baseUrl: BASE, storage: memoryStorage(), fetch: s.impl, ...options });
  await client.players.guest();
  const save = await client.saves.latestOrNew();
  const placed = (): Row => Object.fromEntries(save.inventory.list('place').map(i => [i.id, i.placement]));
  const requests = (route: string): Row[] => s.calls.filter(c => c.route === route).map(c => JSON.parse(c.body ?? '{}'));
  return { s, client, save, placed, requests };
}

const at = (x: number, y: number, z = 0): Row => ({ x, y, z, yaw: 0, scale: 1, mirror: false });

describe('placement', () => {
  it('in a 3D game 0 and less are places to stand; null is none', async () => {
    const { save, placed } = await open({
      here: [wood('origin', { x: 0, y: 0, z: 0 }), wood('low', { x: -0.5, y: -2, z: -1.25 }), wood('turned', { x: 1.25, y: 3, ...look }), wood('none', { x: null, y: null })],
    });
    expect(save.is3d).toBe(true);
    expect(placed()).toEqual({ origin: at(0, 0), low: at(-0.5, -2, -1.25), turned: { x: 1.25, y: 3, z: 0.9, yaw: 90, scale: 2, mirror: true }, none: undefined });
    expect(save.inventory.list('place').find(i => i.id === 'none')).not.toHaveProperty('placement');
  });

  it('in a 2D game only what is above 0 on both axes has one', async () => {
    const { save, placed } = await open({ is3d: false, here: [wood('origin', { x: 0, y: 0 }), wood('none', { x: -1, y: -1 }), wood('here', { x: 300, y: 200, rot: 45 })] });
    expect(save.is3d).toBe(false);
    expect(placed()).toEqual({ origin: undefined, none: undefined, here: { ...at(300, 200), yaw: 45 } });
  });

  it('comes with every kind of answer', async () => {
    let answer: Row[] = [];
    const { save, placed } = await open({
      here: [wood('a', { x: 0, y: 0 })],
      bag: [{ ...axe }],
      routes: {
        'POST /Processes': call => data({ ...JSON.parse(call.body ?? ''), status: 5, affectedInventory: answer }),
        'GET /Processes/updateProcesses': () => data([{ processGuid: 'p', status: 5, affectedInventory: answer }]),
        'PUT /Inventories/axe': () => data({ ...axe, slotTagId: SLOT }),
      },
    });
    answer = [wood('b', { x: -1, y: 0, qtyChg: 1 })];
    expect((await save.run('wood.buy')).status).toBe('awarded');
    expect(placed()).toEqual({ a: at(0, 0), b: at(-1, 0) });
    answer = [wood('a', { x: 0, y: -3, qtyChg: 0 })];
    await save.catchUp();
    expect(placed()).toEqual({ a: at(0, -3), b: at(-1, 0) });
    expect((await save.equip('axe')).status).toBe('awarded');
    expect(placed()).toEqual({ a: at(0, -3), b: at(-1, 0) });
  });

  it('what does not stand at the place has none, whatever numbers its row still has', async () => {
    const at5 = { x: 5, y: 5 };
    const { save } = await open({
      here: [thing('crate', CRATE, { rscType: 22, ...at5 }), wood('inside', { parentInvGuid: 'crate', ...at5 }), { inventoryGuid: PLAYER, resourceLevelId: L579.frono, quantity: 1, parentInvGuid: LOC, ...at5 }],
      bag: [{ ...axe }, thing('foe', L579.stone, { rscType: 9, parentInvGuid: PLAYER, ...at5 })],
    });
    expect(save.inventory.list('place').map(i => [i.id, !!i.placement])).toEqual([['crate', true]]);
    expect(save.inventory.contents('crate').map(i => [i.id, i.placement])).toEqual([['inside', undefined]]);
    expect(save.inventory.list().find(i => i.id === 'axe')).not.toHaveProperty('placement');
    expect(save.foes().map(i => [i.id, i.placement])).toEqual([['foe', undefined]]);
    expect(save.player).not.toHaveProperty('placement');
  });

  it('something for sale has one when it stands at the place', async () => {
    const { save } = await open({ here: [wood('shelf', { inShop: true, x: 1, y: 2 })] });
    expect(Object.fromEntries(save.inventory.list('shop').map(i => [i.id, i.placement]))).toEqual({ 'shop-wood': undefined, shelf: at(1, 2) });
  });
});

it('a tool that comes back unchanged from a harvest keeps its position and its look', async () => {
  const { save, requests } = await open({
    here: [thing('tree', L579.tree, { rscType: 12, x: 1, y: 1 })],
    bag: [{ ...axe }],
    // The engine answers a start with the rows it was sent, as they were sent, when it did not change them.
    routes: { 'POST /Processes': call => data({ ...JSON.parse(call.body ?? ''), status: 5 }) },
  });
  expect((await save.run('tree.harvest')).status).toBe('awarded');
  await save.run('tree.harvest');
  const [first, second] = requests('POST /Processes').map(r => r.affectedInventory);
  expect(first).toMatchObject([{ inventoryGuid: 'axe', x: 4, y: -5, ...look, qtyChg: 0 }]);
  expect(second).toEqual(first);
});

describe('peek', () => {
  const nav = (inventoryGuid: string, parentInvGuid: string): Row => ({ inventoryGuid, resourceLevelId: L579.toOverlook, rscType: 24, quantity: 1, status: 2, parentInvGuid });
  const places: Record<string, Row> = {
    [LOC]: { inventoryGuid: LOC, resourceLevelId: L579.startLocation, rscType: 13, quantity: 1 },
    [OVERLOOK]: { inventoryGuid: OVERLOOK, resourceLevelId: OVERLOOK_LEVEL, rscType: 13, quantity: 1 },
  };

  /** A server that moves things: `drop` puts them at -1, 2. `early` answers the first read of the Overlook. */
  async function moving({ isDown = () => false, early, ...options }: Options & { isDown?: () => boolean; early?: () => Promise<Response> } = {}) {
    const rows = new Map<string, Row>([nav('go', LOC), nav('back', OVERLOOK), wood('log', { x: 0, y: 0 }), { ...axe }].map(r => [r.inventoryGuid, r]));
    let place = LOC;
    const player = (): Row => ({ inventoryGuid: PLAYER, resourceLevelId: L579.frono, rscType: 7, quantity: 1, parentInvGuid: place });
    const read = (guid: string) => () => (isDown() ? Promise.reject(new TypeError('offline')) : data([...rows.values()].filter(r => r.parentInvGuid === guid)));
    const reads: Routes = Object.fromEntries([LOC, OVERLOOK].flatMap(guid => [
      [`GET /Inventories/forLocation/${guid}`, read(guid)],
      [`GET /Stories/forLocation/${guid}`, () => data([])],
      [`GET /LocationStories/forLocation/${guid}`, () => data([])],
    ]));
    if (early) {
      const route = `GET /Inventories/forLocation/${OVERLOOK}`;
      const later = reads[route];
      reads[route] = () => ((reads[route] = later), early());
    }
    const world = await open({
      bag: [{ ...axe }],
      ...options,
      routes: {
        ...Object.fromEntries(Object.keys(reads).map(route => [route, call => reads[route](call)] as const)),
        'POST /Processes': call => {
          const body = JSON.parse(call.body ?? '');
          const row = rows.get(body.targetInvGuid)!;
          if (row.rscType === 24) {
            place = place === LOC ? OVERLOOK : LOC;
            return data({ ...body, status: 5, affectedInventory: [{ ...places[place], qtyChg: 1 }, player()] });
          }
          const to = body.destParentInvGuid;
          const now = { ...row, parentInvGuid: to, x: to === PLAYER ? null : -1, y: to === PLAYER ? null : 2 };
          rows.set(row.inventoryGuid, now);
          return data({ ...body, status: 5, affectedInventory: [{ ...row, quantity: 0, qtyChg: -1 }, { ...now, qtyChg: 1 }] });
        },
        'GET /GameState/1': () => {
          const { inventory, ...state } = wireSave(1);
          const others = inventory.filter(i => i.inventoryGuid !== PLAYER);
          return data({ ...state, inventory: [...others, places[OVERLOOK], player(), ...[...rows.values()].filter(r => r.parentInvGuid === PLAYER)] });
        },
        ...options.routes,
      },
    });
    const seen = (place: 'startLocation' | 'overlook') => world.save.peek(place)?.items.filter(i => i.key !== 'toOverlook').map(i => [i.id, i.placement]);
    return { ...world, seen };
  }

  it('shows the place the player left as it was then, not as it was on arrival', async () => {
    const { save, seen } = await moving();
    expect(seen('startLocation')).toEqual([['log', at(0, 0)]]);
    expect((await save.pickUp('log')).status).toBe('awarded');
    await save.travel('toOverlook.travel');
    expect(seen('startLocation')).toEqual([]);
    expect((await save.drop('log')).status).toBe('awarded');
    expect(seen('overlook')).toEqual([['log', at(-1, 2)]]); // the place the player is at, without another read
    await save.travel('toOverlook.travel');
    expect(seen('overlook')).toEqual([['log', at(-1, 2)]]);
    expect(seen('startLocation')).toEqual([]);
  });

  it('shows what a call that is not answered yet does to the current place', async () => {
    const { save, seen } = await moving({ optimistic: true });
    const call = save.pickUp('log');
    expect(seen('startLocation')).toEqual([]);
    await call;
    expect(seen('startLocation')).toEqual([]);
  });

  it('keeps what was read ahead when the read on arrival fails, and what was left behind', async () => {
    let down = false;
    const routes: Routes = {
      [`GET /LocationMaps/forGameNode/579/${OVERLOOK_NODE}`]: () => data({ locationMapId: 7 }),
      'GET /LocationNodes/forMap/7': () => data([{ locationNodeId: OVERLOOK_NODE, nodeType: 2, resourceId: 29610, invItem: places[OVERLOOK] }]),
    };
    const { save } = await moving({ isDown: () => down, places: 'neighbors', routes });
    await save.whenPrefetched();
    await save.pickUp('log');
    down = true;
    await save.travel('toOverlook.travel');
    expect(save.place?.key).toBe('overlook');
    expect(save.peek('overlook')?.items.map(i => i.id)).toEqual(['back']);
    expect(save.peek('startLocation')?.items.map(i => i.id)).toEqual(['go']);
  });

  it('a read ahead that is slower than a visit does not bring back how it was before', async () => {
    let release: () => void = () => undefined;
    const routes: Routes = {
      [`GET /LocationMaps/forGameNode/579/${OVERLOOK_NODE}`]: () => data({ locationMapId: 7 }),
      'GET /LocationNodes/forMap/7': () => data([{ locationNodeId: OVERLOOK_NODE, nodeType: 2, resourceId: 29610, invItem: places[OVERLOOK] }]),
    };
    const early = (): Promise<Response> => new Promise(resolve => (release = () => resolve(data([nav('back', OVERLOOK)]))));
    const { save, seen, s } = await moving({ places: 'neighbors', routes, early });
    await vi.waitFor(() => expect(s.routes()).toContain(`GET /Inventories/forLocation/${OVERLOOK}`));
    await save.pickUp('log');
    await save.travel('toOverlook.travel');
    await save.drop('log');
    await save.travel('toOverlook.travel');
    release();
    await save.whenPrefetched();
    expect(seen('overlook')).toEqual([['log', at(-1, 2)]]);
  });

  it('gives positions from a scene in a 3D game only', async () => {
    const drawn = { resourceId: contract.resources.sharpeningStone.id, name: 'Sharpening Stone', quantity: 1 };
    const routes: Routes = {
      [`GET /LocationMaps/forGameNode/579/${OVERLOOK_NODE}`]: () => data({ locationMapId: 7 }),
      'GET /LocationNodes/forMap/7': () => data([{ locationNodeId: START_NODE, nodeType: 2, resourceId: 29604 }, { locationNodeId: OVERLOOK_NODE, nodeType: 2, resourceId: 29610 }]),
      [`GET /LocationNodes/sceneSnapshot/579/${OVERLOOK_NODE}`]: () =>
        data({ ...(game579Scenes[0] as object), items: [{ ...drawn, x: 0, y: -1.5, z: 0.5, scale: 2, rotation: 45, flipX: true }, { ...drawn, x: 3, y: 4 }] }),
    };
    for (const is3d of [true, false]) {
      const { save } = await open({ is3d, places: 'neighbors', routes, here: [nav('go', LOC)] });
      await save.whenPrefetched();
      const items = save.peek('overlook')!.items;
      expect(items.map(i => i.placement)).toEqual(is3d ? [{ x: 0, y: -1.5, z: 0.5, yaw: 45, scale: 2, mirror: true }, at(3, 4)] : [undefined, undefined]);
      expect(items[0]).not.toHaveProperty('id');
    }
  });
});
