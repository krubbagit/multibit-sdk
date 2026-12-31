import { describe, expect, it, vi } from 'vitest';
import { createClient, type ClientOptions } from '../client';
import { generateContract } from '../contract/generate';
import type { GameContract } from '../contract/types';
import { L579, LOC, PLAYER } from '../rules/__tests__/helpers';
import { memoryStorage } from '../storage';
import { game579Raw, game579Scenes } from '../testing/config-fixtures';
import { jsonResponse } from '../testing/fake-fetch';
import { BASE, data, server, wireSave, type Routes } from '../testing/fake-server';

const contract: GameContract = generateContract(game579Raw, game579Scenes);
const OVERLOOK = 'overlook-guid';
const [START_NODE, OVERLOOK_NODE, FAR_NODE] = [5341, 5342, 5343];
const OVERLOOK_LEVEL = contract.resources.overlook.levels[0].id;
const DREAM = contract.stories.theWoodcuttersDream.resourceId;

const nav = (inventoryGuid: string, parentInvGuid: string) => ({
  inventoryGuid, resourceLevelId: L579.toOverlook, rscType: 24, quantity: 1, parentInvGuid,
});
const placeRow = (inventoryGuid: string, resourceLevelId: number) => ({ inventoryGuid, resourceLevelId, rscType: 1, quantity: 1 });
const stone = { inventoryGuid: 'stone', resourceLevelId: L579.stone, quantity: 2, parentInvGuid: OVERLOOK, imgPath: 'stone.png' };
const dream = { resourceId: DREAM, resourceName: "The Woodcutter's Dream", hasStory: true, maxShows: 1 };

/** Ids as the server spells them; `guid` is left out for a place the save has no row of yet. */
const node = (locationNodeId: number, locationMapId: number, guid?: string, level = OVERLOOK_LEVEL) => ({
  locationNodeId, locationMapId, nodeType: 2, resourceId: 29610,
  ...(guid ? { invItem: placeRow(guid, level) } : {}),
});

/** Two places on one map with a way there and a way back; the server decides where each leads. */
function world(places?: ClientOptions<GameContract>['places'], overrides: Routes = {}, optimistic = false) {
  const s = server({
    'GET /GameState/latestForGame/579': () => data(1),
    'GET /GameState/1': () => data(wireSave(1)),
    'GET /Processes/updateProcesses': () => data([]),
    [`GET /Inventories/forLocation/${LOC}`]: () =>
      data([nav('go', LOC), { inventoryGuid: PLAYER, resourceLevelId: L579.frono, quantity: 1, parentInvGuid: LOC }]),
    [`GET /Inventories/forLocation/${OVERLOOK}`]: () => data([stone, nav('back', OVERLOOK)]),
    [`GET /Stories/forLocation/${OVERLOOK}`]: () => data([{ resourceId: DREAM, doc: '{"v":1}' }]),
    [`GET /LocationStories/forLocation/${OVERLOOK}`]: () => data([dream]),
    [`GET /LocationMaps/forGameNode/579/${OVERLOOK_NODE}`]: () => data({ locationMapId: 7 }),
    'GET /LocationMaps/forGame/579': () => data([{ locationMapId: 7 }]),
    'GET /LocationNodes/forMap/7': () => data([node(START_NODE, 7, LOC, L579.startLocation), node(OVERLOOK_NODE, 7, OVERLOOK)]),
    'POST /Processes': call => {
      const body = JSON.parse(call.body ?? '');
      const there = body.targetInvGuid === 'go';
      const to = there ? placeRow(OVERLOOK, OVERLOOK_LEVEL) : placeRow(LOC, L579.startLocation);
      return data({
        ...body,
        status: 5,
        affectedInventory: [
          { ...to, qtyChg: 1 },
          { inventoryGuid: PLAYER, resourceLevelId: L579.frono, quantity: 1, parentInvGuid: to.inventoryGuid },
        ],
      });
    },
    ...overrides,
  });
  const client = createClient({ contract, baseUrl: BASE, storage: memoryStorage(), fetch: s.impl, optimistic, ...(places ? { places } : {}) });
  const since = (): string[] => s.calls.splice(0).map(c => c.route);
  const open = async () => {
    await client.players.guest();
    since();
    return client.saves.latestOrNew();
  };
  return { ...s, client, since, open };
}

const readsOf = (guid: string): string[] => [
  `GET /Inventories/forLocation/${guid}`,
  `GET /Stories/forLocation/${guid}`,
  `GET /LocationStories/forLocation/${guid}`,
];

/** What the built-in client requests, measured on 2026-12-26: on open, and per place on arrival. */
const REFERENCE_OPEN = 3;
const REFERENCE_ARRIVAL = 6;

describe('lazy places (the default)', () => {
  it('opening a save makes 7 requests, no more than the built-in client', async () => {
    const w = world();
    await w.open();
    const seen = w.since();
    expect(seen).toEqual([
      'GET /GameState/latestForGame/579',
      'GET /GameConfig/579',
      'GET /GameState/1',
      ...readsOf(LOC),
      'GET /Processes/updateProcesses',
    ]);
    expect(seen.length).toBeLessThanOrEqual(REFERENCE_OPEN + REFERENCE_ARRIVAL);
  });

  it('a first arrival makes 3 requests besides the trip; coming back makes 1', async () => {
    const w = world();
    const save = await w.open();
    w.since();
    await save.travel('toOverlook.travel');
    const first = w.since();
    expect(first).toEqual(['POST /Processes', ...readsOf(OVERLOOK)]);
    expect(first.length - 1).toBeLessThanOrEqual(REFERENCE_ARRIVAL);
    await save.travel('toOverlook.travel');
    expect(save.place?.key).toBe('startLocation');
    expect(w.since()).toEqual(['POST /Processes', `GET /Inventories/forLocation/${LOC}`]);
    await save.travel('toOverlook.travel');
    expect(w.since()).toEqual(['POST /Processes', `GET /Inventories/forLocation/${OVERLOOK}`]);
    expect(save.stories()).toHaveLength(1); // kept from the first visit
  });

  it('shows the stories that play on arrival, in order, with their documents', async () => {
    const w = world(undefined, {
      [`GET /LocationStories/forLocation/${OVERLOOK}`]: () =>
        data([dream, { resourceId: DREAM, hasStory: true, loopMode: 1 }, { resourceId: DREAM, hasStory: false }]),
    });
    const save = await w.open();
    expect(save.stories()).toEqual([]);
    await save.travel('toOverlook.travel');
    const story = { key: 'theWoodcuttersDream', name: "The Woodcutter's Dream", resourceId: DREAM, doc: { v: 1 } };
    expect(save.stories()).toEqual([
      { ...story, once: true, loops: false, seen: false },
      { ...story, once: false, loops: true, seen: false },
    ]);
  });

  it('a failed story read does not stop the player, and is made again on the next visit', async () => {
    const w = world(undefined, { [`GET /Stories/forLocation/${OVERLOOK}`]: () => jsonResponse(500, {}) });
    const save = await w.open();
    expect(await save.travel('toOverlook.travel')).toMatchObject({ status: 'awarded', place: { key: 'overlook' } });
    expect(save.inventory.list('place').map(i => i.key)).toContain('sharpeningStone');
    expect(save.stories()).toEqual([]);
    await save.travel('toOverlook.travel');
    w.since();
    await save.travel('toOverlook.travel');
    expect(w.since()).toEqual(['POST /Processes', ...readsOf(OVERLOOK)]);
  });

  it('a story read that hangs is given up, and the player has arrived', async () => {
    const w = world(undefined, { [`GET /Stories/forLocation/${OVERLOOK}`]: () => new Promise<Response>(() => undefined) });
    const save = await w.open();
    vi.useFakeTimers();
    try {
      let arrived: unknown;
      void save.travel('toOverlook.travel').then(result => (arrived = result));
      await vi.advanceTimersByTimeAsync(30_000);
      expect(arrived).toMatchObject({ status: 'awarded', place: { key: 'overlook' } });
    } finally {
      vi.useRealTimers();
    }
    expect(save.inventory.list('place').map(i => i.key)).toContain('sharpeningStone');
    expect(save.stories()).toEqual([]);
    expect((await save.travel('toOverlook.travel')).status).toBe('awarded');
  });

  it('peek() knows places visited in this session, and reads nothing', async () => {
    const w = world();
    const save = await w.open();
    w.since();
    expect(save.peek('overlook')).toBeUndefined();
    await save.whenPrefetched();
    expect(w.since()).toEqual([]);
    await save.travel('toOverlook.travel');
    expect(save.peek('startLocation')).toMatchObject({ from: 'save', items: [{ key: 'toOverlook' }] }); // not the player
  });
});

describe.each([['lazy', false], ['lazy', true], ['neighbors', false], ['all', true]] as const)('a place with a name of its own (places: %s, optimistic: %s)', (places, optimistic) => {
  it('has it at the first arrival too, though the answer to a trip has the name of its location', async () => {
    const raw = structuredClone(game579Raw) as { resources: { resourceLevels: { workflows?: { destNodeId?: number; destNodeName?: string }[] }[] }[] };
    for (const w of raw.resources.flatMap(r => r.resourceLevels.flatMap(l => l.workflows ?? []))) if (w.destNodeId === OVERLOOK_NODE) w.destNodeName = 'Lookout';
    const [row, player] = [{ ...placeRow(OVERLOOK, OVERLOOK_LEVEL), nodeId: OVERLOOK_NODE }, { inventoryGuid: PLAYER, resourceLevelId: L579.frono, quantity: 1, parentInvGuid: OVERLOOK }];
    let isThere = false;
    const w = world(places, {
      'GET /GameConfig/579': () => data(raw),
      'GET /GameState/1': () => data(isThere ? { ...wireSave(1), inventory: [{ ...row, name: 'Lookout' }, player] } : wireSave(1)),
      'GET /LocationNodes/forMap/7': () => data([node(START_NODE, 7, LOC, L579.startLocation), { ...node(OVERLOOK_NODE, 7), name: 'Lookout', invItem: { ...row, name: 'Lookout' } }]),
      'POST /Processes': call => {
        isThere = true;
        return data({ ...JSON.parse(call.body ?? ''), status: 5, affectedInventory: [{ ...row, name: 'Overlook', qtyChg: 1 }, player] });
      },
    }, optimistic);
    const save = await w.open();
    await save.whenPrefetched();
    const result = await save.travel('toOverlook.travel');
    const place = { id: String(OVERLOOK_NODE), key: 'overlook', name: 'Lookout' };
    expect([result.place, save.place, save.peek('overlook')?.name]).toEqual([place, place, 'Lookout']);
    const again = await w.client.saves.load(1);
    expect([again.place, again.peek('overlook')?.name]).toEqual([place, 'Lookout']);
  });
});

describe("places: 'neighbors'", () => {
  it('reads the places the navs lead to in the background; arriving there then makes 1 request', async () => {
    const w = world('neighbors');
    const save = await w.open();
    await save.whenPrefetched();
    expect(w.since().slice(7)).toEqual([
      `GET /LocationMaps/forGameNode/579/${OVERLOOK_NODE}`,
      'GET /LocationNodes/forMap/7',
      ...readsOf(OVERLOOK),
    ]);
    expect(save.peek('overlook')).toEqual({
      id: '5342',
      key: 'overlook',
      name: 'Overlook',
      from: 'save',
      items: [
        { id: 'stone', key: 'sharpeningStone', name: 'Sharpening Stone', quantity: 2, imageUrl: 'stone.png' },
        { id: 'back', key: 'toOverlook', name: 'To Overlook', quantity: 1 },
      ],
    });
    expect(save.inventory.list('place').map(i => i.key)).toEqual(['toOverlook']); // still here
    await save.travel('toOverlook.travel');
    await save.whenPrefetched();
    expect(w.since()).toEqual(['POST /Processes', `GET /Inventories/forLocation/${OVERLOOK}`]);
  });

  it('does not keep the player waiting', async () => {
    let release: (r: Response) => void = () => undefined;
    const w = world('neighbors', {
      [`GET /LocationMaps/forGameNode/579/${OVERLOOK_NODE}`]: () =>
        new Promise<Response>(resolve => (release = resolve)),
    });
    const save = await w.open(); // resolves although the map read hangs
    expect(save.place?.key).toBe('startLocation');
    release(data({ locationMapId: 7 }));
    await save.whenPrefetched();
    expect(save.peek('overlook')).toBeDefined();
  });

  it('a place on a map the player has never entered gives its name and scene only', async () => {
    const w = world('neighbors', {
      'GET /LocationNodes/forMap/7': () => data([node(OVERLOOK_NODE, 7)]),
      [`GET /LocationNodes/sceneSnapshot/579/${OVERLOOK_NODE}`]: () =>
        data({
          ...(game579Scenes[0] as object),
          backgroundUrl: 'bg.png',
          items: [{ resourceId: contract.resources.sharpeningStone.id, name: 'Sharpening Stone', quantity: 1 }],
        }),
    });
    const save = await w.open();
    await save.whenPrefetched();
    const seen = w.since();
    expect(seen).toContain(`GET /LocationNodes/sceneSnapshot/579/${OVERLOOK_NODE}`);
    expect(seen).not.toContain(`GET /Inventories/forLocation/${OVERLOOK}`);
    expect(save.peek('overlook')).toEqual({
      id: '5342',
      key: 'overlook',
      name: 'Overlook',
      from: 'scene',
      imageUrl: 'bg.png',
      items: [{ key: 'sharpeningStone', name: 'Sharpening Stone', quantity: 1 }],
    });
    // Arriving reads the real place, and that replaces the drawing-board view.
    await save.travel('toOverlook.travel');
    await save.whenPrefetched();
    expect(w.since()).toEqual(expect.arrayContaining(readsOf(OVERLOOK)));
    expect(save.peek('overlook')?.from).toBe('save');
  });

  it('a failure in the background is silent, and tried again on the next arrival', async () => {
    let broken = true;
    const w = world('neighbors', {
      'GET /LocationNodes/forMap/7': () => (broken ? jsonResponse(500, {}) : data([node(OVERLOOK_NODE, 7, OVERLOOK), node(START_NODE, 7, LOC, L579.startLocation)])),
    });
    const save = await w.open();
    await save.whenPrefetched();
    expect(save.peek('overlook')).toBeUndefined();
    broken = false;
    await save.travel('toOverlook.travel');
    await save.whenPrefetched();
    expect(w.since()).toContain('GET /LocationNodes/forMap/7');
  });

  it('stops when another save is opened', async () => {
    let release: (r: Response) => void = () => undefined;
    const hang = () => new Promise<Response>(resolve => (release = resolve));
    let first = true;
    const w = world('neighbors', {
      [`GET /LocationMaps/forGameNode/579/${OVERLOOK_NODE}`]: () => (first ? ((first = false), hang()) : data({ locationMapId: 7 })),
    });
    const old = await w.open();
    const next = await w.client.saves.new();
    await next.whenPrefetched();
    w.since();
    release(data({ locationMapId: 7 }));
    await old.whenPrefetched();
    expect(w.since()).toEqual([]);
  });
});

describe("places: 'all'", () => {
  it('reads every place of every map once, the current one not again', async () => {
    const w = world('all', {
      'GET /LocationMaps/forGame/579': () => data([{ locationMapId: 7 }, { locationMapId: 8 }, { locationMapId: 9 }]),
      'GET /LocationNodes/forMap/8': () => data([node(FAR_NODE, 8)]),
      'GET /LocationNodes/forMap/9': () => data([]),
      [`GET /LocationNodes/sceneSnapshot/579/${FAR_NODE}`]: () => data({ ...(game579Scenes[0] as object), locationNodeId: FAR_NODE }),
    });
    const save = await w.open();
    await save.whenPrefetched();
    expect(w.since().slice(7)).toEqual([
      'GET /LocationMaps/forGame/579',
      'GET /LocationNodes/forMap/7',
      'GET /LocationNodes/forMap/8',
      'GET /LocationNodes/forMap/9',
      ...readsOf(OVERLOOK),
      `GET /LocationNodes/sceneSnapshot/579/${FAR_NODE}`,
    ]);
    expect(save.peek('overlook')?.from).toBe('save'); // what the save has wins over a drawing
    await save.travel('toOverlook.travel');
    await save.whenPrefetched();
    expect(w.since()).toEqual(['POST /Processes', `GET /Inventories/forLocation/${OVERLOOK}`]);
  });

  it('entering a map makes its other places readable', async () => {
    const NEXT = 'next-guid';
    let entered = false;
    const w = world('all', {
      'GET /LocationMaps/forGame/579': () => data([{ locationMapId: 7 }, { locationMapId: 8 }]),
      'GET /LocationNodes/forMap/7': () => data([node(START_NODE, 7, LOC, L579.startLocation)]),
      'GET /LocationNodes/forMap/8': () =>
        data(entered ? [node(OVERLOOK_NODE, 8, OVERLOOK), node(FAR_NODE, 8, NEXT)] : [node(OVERLOOK_NODE, 8), node(FAR_NODE, 8)]),
      [`GET /LocationNodes/sceneSnapshot/579/${OVERLOOK_NODE}`]: () => data(game579Scenes[0]),
      [`GET /LocationNodes/sceneSnapshot/579/${FAR_NODE}`]: () => jsonResponse(404, { message: 'Not found.' }),
      [`GET /Inventories/forLocation/${NEXT}`]: () => data([]),
      [`GET /Stories/forLocation/${NEXT}`]: () => data([]),
      [`GET /LocationStories/forLocation/${NEXT}`]: () => data([]),
    });
    const save = await w.open();
    await save.whenPrefetched();
    w.since();
    entered = true;
    await save.travel('toOverlook.travel');
    await save.whenPrefetched();
    expect(w.since()).toEqual(['POST /Processes', ...readsOf(OVERLOOK), 'GET /LocationNodes/forMap/8', ...readsOf(NEXT)]);
  });

  it.each<[string, 'neighbors' | 'all', string]>([
    ['the maps of the game', 'all', 'GET /LocationMaps/forGame/579'],
    ['the map of a place', 'neighbors', `GET /LocationMaps/forGameNode/579/${OVERLOOK_NODE}`],
    ['the places on a map', 'neighbors', 'GET /LocationNodes/forMap/7'],
    ['the scene of a place', 'all', `GET /LocationNodes/sceneSnapshot/579/${OVERLOOK_NODE}`],
  ])('whenPrefetched() resolves when the request for %s hangs', async (_, mode, route) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const w = world(mode, {
        'GET /LocationNodes/forMap/7': () => data([node(START_NODE, 7, LOC, L579.startLocation), node(OVERLOOK_NODE, 7)]),
        [route]: () => new Promise<Response>(() => undefined),
      });
      const save = await w.open();
      let isDone = false;
      void save.whenPrefetched().then(() => (isDone = true));
      await vi.advanceTimersByTimeAsync(29_999);
      expect([w.since().includes(route), isDone]).toEqual([true, false]);
      await vi.advanceTimersByTimeAsync(1);
      expect(isDone).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
