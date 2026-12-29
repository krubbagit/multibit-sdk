// Reading a 3D game through the whole client: the answers have the shapes of the real server.
import { describe, expect, it } from 'vitest';
import { createClient, type ClientOptions } from '../client';
import { generateContract } from '../contract/generate';
import type { GameContract } from '../contract/types';
import { L579, LOC, PLAYER } from '../rules/__tests__/helpers';
import { memoryStorage } from '../storage';
import { game579Raw, game579Scenes } from '../testing/config-fixtures';
import { BASE, data, server, wireSave, type Routes } from '../testing/fake-server';

const contract: GameContract = generateContract(game579Raw, game579Scenes);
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
