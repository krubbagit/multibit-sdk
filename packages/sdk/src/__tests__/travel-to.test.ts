// Going to a place by its node, where the player then stands, and what the story entry asks of a save. Through the whole client.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '../client';
import type { GameContract } from '../contract/types';
import type { BackendError } from '../errors';
import type { Place, StoryPick } from '../index';
import { L579, LOC, PLAYER } from '../rules/__tests__/helpers';
import { memoryStorage } from '../storage';
import { jsonResponse } from '../testing/fake-fetch';
import { BASE, data, type Routes } from '../testing/fake-server';
import { CELLAR, CRATE, FAR, GHOUL, LAB, NODES, OVERLOOK, at, contract, inBag, lost, offline, open, rules, stone, thing, wood, type Row } from '../testing/world3d';

const idOf = (guid: string): string => String(NODES[guid]);
/** A place as a story's choice gives it when nothing was read of it. */
const unknown = (guid: string): Place<GameContract> => ({ id: idOf(guid), key: undefined, name: '' });
const readsOf = (guid: string): string[] => ['Inventories', 'Stories', 'LocationStories'].map(what => `GET /${what}/forLocation/${guid}`);
const START = 'POST /Processes';
const CHOOSE = 'POST /StoryChoices/choose';
const marker = (guid: string, startRscId: number | undefined, place: string, x: number, more: Row = {}): Row =>
  thing(guid, CRATE, { rscType: 22, parentInvGuid: place, startRscId, x, y: 2, ...more });
const codeOf = (p: Promise<unknown>): Promise<unknown> => p.then(r => r, (e: BackendError) => [e.kind, e.message]);

async function world(rows: Row[] = [], options: Parameters<typeof open>[1] = {}) {
  const w = await open(rows, { arrivalMarker: 'crate', ...options });
  await w.save.whenPrefetched();
  w.s.calls.length = 0;
  return { ...w, routes: (): string[] => w.s.calls.splice(0).map(c => c.route) };
}

const warn = vi.spyOn(console, 'warn');
beforeEach(() => void warn.mockReset().mockImplementation(() => undefined));
afterEach(() => void vi.useRealTimers());

describe.each([[true, false], [true, true], [false, false], [false, true]])('travelTo (3D: %s, optimistic: %s)', (is3d, optimistic) => {
  const options = { is3d, optimistic };

  it('goes to a place of which nothing was read, by its node, and reads no map', async () => {
    const w = await world([wood('w', 3, { parentInvGuid: LAB })], options);
    const call = w.save.travelTo(unknown(LAB));
    expect(w.save.place?.id).toBe(idOf(LOC)); // nothing to show yet
    const result = await call;
    expect(w.sent()).toEqual([expect.objectContaining({
      procType: 0, workflowType: 8, workflowGuid: '00000000-0000-0000-0000-000000000000', targetNodeId: NODES[LAB], playerInvGuid: PLAYER, locationInvGuid: LOC, quantity: 1,
    })]);
    expect(result).toMatchObject({ status: 'awarded', changes: [], place: { id: idOf(LAB), key: 'startLocation' } });
    expect(result.place).toEqual(w.save.place);
    expect(w.save.inventory.list('place').map(i => [i.id, i.quantity])).toEqual([['w', 3]]);
    await w.save.whenPrefetched();
    expect(w.routes()).toEqual([START, ...readsOf(LAB)]);
  });

  it('being there already is a success without a request', async () => {
    const w = await world([], options);
    expect(await w.save.travelTo(unknown(LOC))).toEqual({ status: 'awarded', quantity: 1, changes: [], stats: [], finished: [], stories: [] });
    expect(await w.save.travelTo(w.save.place!)).toMatchObject({ status: 'awarded' });
    expect([w.routes(), w.undone]).toEqual([[], []]);
  });

  it('a beaten player wakes with it where they are', async () => {
    const w = await world([thing('ghoul', GHOUL, { rscType: 9, ...inBag })], options);
    w.world.isDeadly = true;
    w.world.wakesIn = LOC;
    await w.save.foeTurn();
    expect(w.world.isBeaten).toBe(true);
    expect(await w.save.travelTo(unknown(LOC))).toMatchObject({ status: 'awarded', place: { id: idOf(LOC) } });
    expect(w.world.isBeaten).toBe(false);
  });

  it.each([
    ['is not connected', unknown(CELLAR), 'place_not_connected', 'There is no way there from here.'],
    ['is gone', { id: '99', key: undefined, name: '' }, 'place_not_found', 'That place is not there any more.'],
  ])('a place that %s is refused, and the player stays', async (_, place, code, message) => {
    const w = await world([], options);
    const result = await w.save.travelTo(place);
    expect(result).toMatchObject({ status: 'failed', reason: { code, message } });
    expect(result).not.toHaveProperty('place');
    expect([w.save.place?.id, w.world.place]).toEqual([idOf(LOC), LOC]);
    expect(w.codes()).toEqual(optimistic ? [['travelTo', place.id, code]] : []);
  });

  it('a place that was visited is shown at once with `optimistic` only', async () => {
    const w = await world([wood('w', 3, { parentInvGuid: LAB })], options);
    await w.save.travelTo(unknown(LAB));
    await w.save.travelTo(unknown(LOC));
    const call = w.save.travelTo(unknown(LAB));
    expect(w.save.place?.id).toBe(idOf(optimistic ? LAB : LOC));
    expect(w.save.inventory.list('place').some(i => i.id === 'w')).toBe(optimistic);
    expect(await call).toMatchObject({ status: 'awarded', place: { id: idOf(LAB) } });
  });

  it('an arrival that cannot be read has happened; the page can tell, and `catchUp` reads it', async () => {
    const w = await world([marker('m', 1, LAB, 3)], options);
    w.fates.push(act => {
      const answer = act();
      w.control.isDown = true;
      return answer;
    });
    expect(await w.save.travelTo(unknown(LAB))).toMatchObject({ status: 'awarded', place: { id: idOf(LAB) } });
    expect([w.save.arrivalSpot(), w.save.placeRead(), w.save.placeRead(unknown(LAB))]).toEqual([undefined, false, false]);
    w.control.isDown = false;
    await w.save.catchUp();
    expect([w.save.arrivalSpot()?.x, w.save.placeRead(), w.save.placeRead(unknown(LAB))]).toEqual([3, true, true]);
  });

  it('a key works for a place that a navigation item leads to, and for one that was read', async () => {
    const w = await world([], options);
    expect(await w.save.travelTo('overlook')).toMatchObject({ status: 'failed', reason: { code: 'place_not_connected' } }); // so it was sent
    expect(w.sent()[0].targetNodeId).toBe(NODES[OVERLOOK]);
    expect((await w.save.travelTo('startLocation')).status).toBe('awarded'); // where they are
    await w.save.travelTo(unknown(LAB)); // the same location, so now there are two
    expect(await codeOf(w.save.travelTo('startLocation'))).toEqual(['precondition', expect.stringContaining('More than one')]);
  });

  it.each<[string, any]>([
    ['a key that is not in the contract', 'nowhere'],
    ['no key and no id', { key: undefined, name: 'x' }],
    ['an id that is none', { id: 'lab', key: undefined, name: 'x' }],
    ['an id below 1', { id: '0', key: undefined, name: 'x' }],
  ])('%s is a mistake, and sends nothing', async (_, place) => {
    const w = await world([], options);
    expect(await codeOf(w.save.travelTo(place))).toEqual(['precondition', expect.any(String)]);
    expect(w.routes()).toEqual([]);
  });
});

it('a key that nothing tells about is a mistake', async () => {
  const raw = rules(true);
  for (const r of raw.resources) for (const l of r.resourceLevels) for (const wf of l.workflows ?? []) delete wf.destNodeId;
  const w = await world([], { routes: () => ({ 'GET /GameConfig/579': () => data(raw) }) });
  expect(await codeOf(w.save.travelTo('overlook'))).toEqual(['precondition', expect.stringContaining('Nothing that was read')]);
  expect(w.routes()).toEqual([]);
});

it('a walk that is called right after it goes on from there', async () => {
  const w = await world([], { optimistic: true });
  await w.save.layout();
  const results = await Promise.all([w.save.travelTo(unknown(LAB)), w.save.enterPlace((await w.save.layout()).find(p => p.id === idOf(CELLAR))!)]);
  expect(results.map(r => r.place?.id)).toEqual([LAB, CELLAR].map(idOf));
  expect(w.sent().map(b => b.locationInvGuid)).toEqual([LOC, LAB]);
});

describe('travelTo, when the answer is lost', () => {
  it('throws at once without `optimistic`, and can be called again', async () => {
    const w = await world();
    w.fates.push(lost);
    expect(await codeOf(w.save.travelTo(unknown(LAB)))).toEqual(['unreachable', expect.any(String)]);
    expect(await w.save.travelTo(unknown(LAB))).toMatchObject({ status: 'awarded' });
    expect([w.sent().length, w.world.visits[LAB]]).toEqual([1, 1]);
  });

  it('is sent again with `optimistic`', async () => {
    const w = await world([], { optimistic: true });
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    w.fates.push(lost, () => offline());
    const call = w.save.travelTo(unknown(LAB));
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await call).toMatchObject({ status: 'awarded', place: { id: idOf(LAB) } });
    expect([w.sent().length, w.world.visits[LAB]]).toEqual([3, 1]);
  });
});

describe('arrivalSpot', () => {
  it.each([true, false])('is where the marker of the place stands (3D: %s)', async is3d => {
    const w = await world([marker('here', 9, LOC, 5), marker('m', 7, LAB, 3, { rot: 90, ...(is3d && { z: 1.5 }) })], { is3d });
    expect(w.save.arrivalSpot()).toEqual(at(5, 2));
    await w.save.travelTo(unknown(LAB));
    expect(w.save.arrivalSpot()).toEqual(at(3, 2, is3d ? 1.5 : 0, { yaw: 90 }));
    expect(w.save.arrivalSpot(unknown(LOC))).toEqual(at(5, 2)); // as the player left it
    expect(w.save.inventory.list('place').map(i => i.key)).toContain('crate'); // it is not hidden
    expect(w.save.peek(unknown(LAB))?.items.map(i => i.key)).toContain('crate');
    expect(warn).not.toHaveBeenCalled();
  });

  it('there is none', async () => {
    const w = await world([
      stone('s', 1, { x: 1, y: 1 }),
      marker('carried', 1, PLAYER, 3), marker('sold', 2, LOC, 3, { inShop: true }), marker('nowhere', 3, LOC, 3, { x: null, y: null }), marker('used', 4, LOC, 3, { quantity: 0 }),
    ]);
    expect([w.save.arrivalSpot(), w.save.placeRead()]).toEqual([undefined, true]);
    expect([w.save.arrivalSpot(unknown(LAB)), w.save.placeRead(unknown(LAB))]).toEqual([undefined, false]);
    expect(w.routes()).toEqual([]);
  });

  it('without the option there is none either', async () => {
    const w = await world([marker('m', 7, LOC, 3)], { arrivalMarker: undefined });
    expect(w.save.arrivalSpot()).toBeUndefined();
  });

  it('of several it is the one that was placed first, and the console says so once per place', async () => {
    const two = (place: string): Row[] => [
      marker(`late-${place}`, undefined, place, 1, { ord: 1 }), marker(`b-${place}`, 12, place, 2, { ord: 2 }), marker(`a-${place}`, 11, place, 3, { ord: 3 }), marker(`none-${place}`, 10, place, 4, { x: null }),
    ];
    const w = await world([...two(LOC), ...two(LAB)]);
    expect([w.save.arrivalSpot()?.x, w.save.arrivalSpot(w.save.place)?.x]).toEqual([3, 3]);
    expect(warn.mock.calls).toEqual([[expect.stringMatching(/"crate" stands 3 times in "Start Location"/)]]);
    await w.save.travelTo(unknown(LAB));
    expect([w.save.arrivalSpot()?.x, w.save.arrivalSpot()?.x]).toEqual([3, 3]);
    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('of a place that was read ahead', async () => {
    const w = await world([marker('m', 7, LAB, 3)], { places: 'all' });
    expect([w.save.arrivalSpot(unknown(LAB)), w.save.placeRead(unknown(LAB))]).toEqual([at(3, 2), true]);
    expect(w.routes()).toEqual([]);
  });

  describe('of a place that is only known as it is drawn in the editor', () => {
    const item = (x: number, startResourceId?: number): Row => ({ startResourceId, resourceId: CRATE, name: 'Crate', quantity: 1, x, y: 2, z: 0, scale: 1, rotation: 0, flipX: false });
    const scene = (...items: Row[]): Routes => ({ 'GET /LocationNodes/sceneSnapshot/579/*': () => data({ resourceId: contract.places.startLocation.resourceId, nodeName: 'Far', items }) });

    it.each<[string, Row[], number]>([
      ['it is the one placed first, as it will be in the save', [item(1, 12), item(3, 11)], 3],
      ['without ids it is the first in its order', [item(1), item(3)], 1],
    ])('%s', async (_, items, x) => {
      const w = await world([], { places: 'all', routes: () => scene(...items) });
      expect(w.save.peek(unknown(FAR))?.from).toBe('scene');
      expect([w.save.arrivalSpot(unknown(FAR))?.x, w.save.placeRead(unknown(FAR))]).toEqual([x, true]);
      w.save.arrivalSpot(unknown(FAR));
      expect(warn).toHaveBeenCalledTimes(1);
    });

    it('in a 2D game it has none, as in `peek`', async () => {
      const w = await world([], { is3d: false, places: 'all', routes: () => scene(item(1, 12)) });
      expect(w.save.peek(unknown(FAR))?.from).toBe('scene');
      expect(w.save.arrivalSpot(unknown(FAR))).toBeUndefined();
    });
  });

  it('a place that is shown ahead of the answer and was not read is told as not read', async () => {
    const w = await world([marker('m', 7, LAB, 3)], { optimistic: true });
    await w.save.layout();
    const call = w.save.travelTo(unknown(LAB));
    expect([w.save.place?.id, w.save.arrivalSpot(), w.save.placeRead()]).toEqual([idOf(LAB), undefined, false]);
    await call;
    expect([w.save.arrivalSpot()?.x, w.save.placeRead()]).toEqual([3, true]);
  });

  it('an option that names no component of the contract fails at `createClient`', () => {
    const make = (arrivalMarker: string) => () => createClient({ contract, baseUrl: BASE, storage: memoryStorage(), arrivalMarker });
    expect(make('spawn')).toThrow(/"spawn" is not a component/);
    expect(make('toString')).toThrow(/arrivalMarker/);
    expect(make('crate')).not.toThrow();
    const typed = { ...contract, resources: { crate: contract.resources.crate } } as const;
    createClient({ contract: typed, storage: memoryStorage(), arrivalMarker: 'crate' });
    // @ts-expect-error not a key of this contract
    expect(() => createClient({ contract: typed, storage: memoryStorage(), arrivalMarker: 'gold' })).toThrow();
  });
});

it.each([true, false])('a choice that leads to a place, the trip and the spot take the choice, the trip and the read of the place (3D: %s)', async is3d => {
  const w = await world([marker('m', 7, LAB, 3)], {
    is3d,
    routes: () => ({ [CHOOSE]: () => data({ kind: 2, awarded: true, replay: false, inventories: [], travelNodeId: NODES[LAB] }) }),
  });
  const pick: StoryPick = { layerIndex: 0, actionIndex: 0, kind: 'travel', targetId: NODES[LAB] };
  const { travelTo } = await w.save.chooseStory({ resourceId: 1 }, pick);
  expect(travelTo).toEqual(unknown(LAB));
  expect(await w.save.travelTo(travelTo!)).toMatchObject({ status: 'awarded', place: { id: idOf(LAB) } });
  expect(w.save.arrivalSpot()).toEqual(at(3, 2));
  await w.save.whenPrefetched();
  expect(w.routes()).toEqual([CHOOSE, START, ...readsOf(LAB)]);
});

describe('storyHost', () => {
  const NEWER = 91234;
  const raw = rules(true);
  raw.resources.push({
    resourceId: NEWER, name: 'Wizard', rscType: 25, isUnique: true, status: 2, meta: '{}', imgPath: 'wizard.png', description: 'Of the component',
    resourceLevels: [
      { resourceLevelId: NEWER + 1, resourceId: NEWER, level: 1, status: 2, description: 'own', effDescription: 'Casts spells' },
      { resourceLevelId: NEWER + 2, resourceId: NEWER, level: 2, status: 2, effName: 'Archmage', effImgPath: 'arch.png' },
    ],
  });
  const routes = (): Routes => ({ 'GET /GameConfig/579': () => data(raw) });

  it('has the API root and a card for every level of the game, also a newer one', async () => {
    const w = await world([], { routes });
    const host = w.save.storyHost();
    expect(host.apiBase).toBe(BASE);
    const cards = host.actionCatalog();
    expect(cards[NEWER + 1]).toStrictEqual({ name: 'Wizard', imgPath: 'wizard.png', rscType: 25, description: 'Casts spells' });
    expect(cards[NEWER + 2]).toStrictEqual({ name: 'Archmage', imgPath: 'arch.png', rscType: 25 });
    expect(cards[L579.gold]).toMatchObject({ name: 'Gold', rscType: expect.any(Number) });
    expect(Object.keys(cards)).toHaveLength(raw.resources.flatMap((r: Row) => r.resourceLevels).length);
    expect(w.save.storyHost().actionCatalog()).toBe(cards); // made once
    expect(w.routes()).toEqual([]);
  });

  it('has the size of the screen that the game was made for, when it has one', async () => {
    const w = await world([], { routes });
    expect(w.save.storyHost().screen).toEqual({ width: 1200, height: 800 });
    const none = await world([], { routes: () => ({ 'GET /GameConfig/579': () => data({ ...raw, screenHeight: 0 }) }) });
    expect(none.save.storyHost().screen).toBeUndefined();
  });

  it('names the places that something read tells about, and reads nothing for it', async () => {
    const w = await world([], {
      routes: () => ({ 'GET /LocationNodes/forMap/8': () => data([{ locationNodeId: NODES[FAR], nodeType: 2, name: 'Far', imgPath: 'far.png' }]) }),
    });
    const { nodeCatalog } = w.save.storyHost();
    expect(nodeCatalog()[NODES[LOC]]).toStrictEqual({ name: 'Start Location' });
    expect(nodeCatalog()).not.toHaveProperty(idOf(LAB));
    await w.save.travelTo(unknown(LAB));
    expect(nodeCatalog()).toHaveProperty(idOf(LAB));
    expect(nodeCatalog()).not.toHaveProperty(idOf(FAR));
    expect(w.routes()).toEqual([START, ...readsOf(LAB)]);
    await w.save.layout();
    w.routes();
    expect(nodeCatalog()[NODES[FAR]]).toStrictEqual({ name: 'Far', imgPath: 'far.png' });
    expect(w.routes()).toEqual([]);
  });

  it('is not made unless it is asked for', async () => {
    const w = await world([], { routes });
    expect(w.save['actionCards']).toBeUndefined();
  });
});

it('a server without an answer to a place read keeps `placeRead` false for a place that was only named', async () => {
  const w = await world([], { places: 'all', routes: () => ({ [`GET /Inventories/forLocation/${LAB}`]: () => jsonResponse(500, {}), 'GET /LocationNodes/sceneSnapshot/579/*': () => jsonResponse(500, {}) }) });
  expect([w.save.placeRead(unknown(LAB)), w.save.placeRead(unknown(CELLAR)), w.save.placeRead(unknown(FAR))]).toEqual([false, true, false]);
});
