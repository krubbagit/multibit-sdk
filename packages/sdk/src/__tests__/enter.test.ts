// Walking into a place of a 3D game, through the whole client, with the server of `world3d`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameContract } from '../contract/types';
import type { BackendError } from '../errors';
import type { ActionResult, PlaceLayout } from '../index';
import { LOC, PLAYER } from '../rules/__tests__/helpers';
import { data, type Routes } from '../testing/fake-server';
import { jsonResponse } from '../testing/fake-fetch';
import {
  CELLAR, CRATE, FAR, FAR_END, FLASK, GHOUL, KILN, LAB, NODES, OVERLOOK, type World, at, axe, code, inBag, lost, offline, open, stone, thing, wood, type Fate, type Row,
} from '../testing/world3d';

type Opened = Awaited<ReturnType<typeof walkable>>;
const idOf = (guid: string): string => String(NODES[guid]);

/** A save whose places can be walked into. `read` are places that were read ahead. */
async function walkable(rows: Row[] = [], options: Parameters<typeof open>[1] = {}, read: string[] = []) {
  const w = await open(rows, { optimistic: true, ...options });
  const layout = await w.save.layout();
  const entry = (guid: string): PlaceLayout<GameContract> => layout.find(p => p.id === idOf(guid))!;
  for (const guid of read) {
    const known = w.save['places'];
    await known['read'](guid, w.save['store'].confirmed.row(guid));
  }
  w.s.calls.length = 0;
  const enter = (guid: string) => w.save.enterPlace(entry(guid));
  const inPlace = (guid: string): string[] => (w.save.peek(entry(guid))?.items ?? []).filter(i => i.key !== 'toOverlook').map(i => i.id!);
  const place = (): string | undefined => w.save.place?.id;
  const reads = (): string[] => w.s.routes().filter(r => r.startsWith('GET /'));
  return { ...w, layout, entry, enter, inPlace, place, reads };
}

/** Lets a request wait until the test says. */
const held = () => {
  let release: () => void = () => undefined;
  const gate = new Promise<void>(resolve => (release = resolve));
  const fate: Fate = async act => (await gate, act());
  return { fate, release };
};
const refuse = (reason: string): Fate => () => jsonResponse(400, { code: reason, message: `Failed to execute Process: ${reason}` });
const flask = thing('flask', FLASK, { rscType: 3, ...inBag });
const kiln = thing('kiln', KILN, { rscType: 23 });
const ghoul = (parentInvGuid: string): Row => thing('ghoul', GHOUL, { rscType: 9, parentInvGuid });

describe.each([false, true])('enterPlace (optimistic: %s)', optimistic => {
  it('sends what the contract says, and gives the place', async () => {
    const w = await walkable([], { optimistic });
    const result = await w.enter(LAB);
    expect(w.sent()).toEqual([{
      gameStateId: 1, processGuid: expect.any(String), procType: 0, workflowType: 8, workflowGuid: '00000000-0000-0000-0000-000000000000', targetNodeId: NODES[LAB],
      targetInvGuid: '00000000-0000-0000-0000-000000000000', playerInvGuid: PLAYER, locationInvGuid: LOC, quantity: 1,
    }]);
    expect(result).toEqual({ status: 'awarded', quantity: 1, processId: w.sent()[0].processGuid, changes: [], stats: [], finished: [], stories: [], place: { id: idOf(LAB), key: 'startLocation', name: LAB } });
    expect([w.place(), w.world.place, w.codes()]).toEqual([idOf(LAB), LAB, []]);
    expect(w.reads()).toEqual([`GET /Inventories/forLocation/${LAB}`, `GET /Stories/forLocation/${LAB}`, `GET /LocationStories/forLocation/${LAB}`]);
  });

  it('being there already is a success without a request', async () => {
    const w = await walkable([], { optimistic });
    const result = await w.enter(LOC);
    expect(result).toEqual({ status: 'awarded', quantity: 1, changes: [], stats: [], finished: [], stories: [] });
    expect([w.s.calls, w.undone]).toEqual([[], []]);
  });

  describe('a player who was beaten and is not awake', () => {
    const beaten = async () => {
      const w = await walkable([ghoul(PLAYER)], { optimistic });
      w.world.isDeadly = true;
      await w.save.foeTurn();
      expect([w.place(), w.world.isBeaten]).toEqual([idOf(CELLAR), true]);
      return w;
    };

    it('wakes in the place they are in: the trip is sent from there, with a visit', async () => {
      const w = await beaten();
      const { visits } = w.world;
      const before = visits[CELLAR] ?? 0;
      const results = await Promise.all([w.enter(CELLAR), w.enter(CELLAR)]);
      expect(w.sent().slice(1).map(b => [b.locationInvGuid, b.targetNodeId])).toEqual([[CELLAR, NODES[CELLAR]]]); // the second finds them awake
      expect([w.world.isBeaten, visits[CELLAR] - before, w.undone]).toEqual([false, 1, []]);
      const { place } = w.save;
      expect(results).toEqual([
        { status: 'awarded', quantity: 1, processId: expect.any(String), changes: [], stats: [], finished: [], stories: [], place },
        { status: 'awarded', quantity: 1, changes: [], stats: [], finished: [], stories: [] },
      ]);
    });

    it('also by walking on', async () => {
      const w = await beaten();
      expect((await w.enter(LAB)).status).toBe('awarded');
      w.s.calls.length = 0;
      await w.enter(LAB);
      expect([w.world.isBeaten, w.s.calls]).toEqual([false, []]);
    });

    it('also when the defeat took them to the very place they were walking to', async () => {
      const w = await walkable([ghoul(PLAYER)], { optimistic });
      await w.enter(LAB);
      w.world.isDeadly = true;
      const turn = w.save.foeTurn();
      const entry = w.enter(CELLAR);
      expect((await turn)[0].result.place?.id).toBe(idOf(CELLAR));
      expect(await entry).toMatchObject({ status: 'awarded', place: { id: idOf(CELLAR) } });
      expect([w.world.isBeaten, w.undone]).toEqual([false, []]);
    });

    it('is refused like any other: they are not awake, and it can be tried again', async () => {
      const w = await beaten();
      w.fates.push(refuse('no'));
      expect(await code(w.enter(CELLAR))).toBe('no');
      expect((await w.enter(CELLAR)).status).toBe('awarded');
      expect([w.world.isBeaten, w.codes()]).toEqual([false, optimistic ? [['enterPlace', idOf(CELLAR), 'no']] : []]);
    });
  });

  it('is sent in order, each from where the one before ended', async () => {
    const w = await walkable([], { optimistic });
    const results = await Promise.all([w.enter(LAB), w.enter(CELLAR), w.enter(LAB), w.enter(LOC)]);
    expect(results.map(r => r.place?.id)).toEqual([LAB, CELLAR, LAB, LOC].map(idOf));
    expect(w.sent().map(b => [b.locationInvGuid, b.targetNodeId])).toEqual([[LOC, NODES[LAB]], [LAB, NODES[CELLAR]], [CELLAR, NODES[LAB]], [LAB, NODES[LOC]]]);
    expect(w.undone).toEqual([]);
  });

  it.each([
    ['place_not_connected', 'There is no way there from here.'],
    ['place_not_found', 'That place is not there any more.'],
    ['place_changed', 'You are somewhere else now.', 'not_at_place'],
    ['not_the_player', 'Failed to execute Process: not_the_player'],
  ])('a refusal: %s', async (given, message, sent = given) => {
    const w = await walkable([], { optimistic });
    w.fates.push(refuse(sent));
    expect(await w.enter(LAB)).toMatchObject({ status: 'failed', reason: { code: given, message }, changes: [] });
    expect([w.place(), w.codes()]).toEqual([idOf(LOC), optimistic ? [['enterPlace', idOf(LAB), given]] : []]);
  });

  it('after place_changed `save.place` is where the server has the player', async () => {
    const w = await walkable([], { optimistic });
    w.world.place = CELLAR; // another tab
    expect(await code(w.enter(FAR))).toBe('place_changed');
    expect(w.place()).toBe(idOf(CELLAR));
  });

  it('a mistake in the call sends nothing', async () => {
    const w = await walkable([], { optimistic });
    for (const [place, message] of [['startLocation', /entry of `layout\(\)`/], ['nowhere', /not in `layout\(\)`/], [{ id: '1', key: 'overlook', name: '' }, /not in `layout\(\)`/]] as const) {
      await expect(w.save.enterPlace(place)).rejects.toMatchObject({ kind: 'precondition', message: expect.stringMatching(message) });
    }
    const early = await open([], { optimistic });
    await expect(early.save.enterPlace('overlook')).rejects.toMatchObject({ kind: 'precondition', message: expect.stringContaining('`layout()`') });
    const flat = await open([], { optimistic, is3d: false });
    await flat.save.layout();
    await expect(flat.save.enterPlace('overlook')).rejects.toMatchObject({ kind: 'precondition', message: 'This is not a 3D game.' });
    expect([w.sent(), early.sent(), flat.sent()]).toEqual([[], [], []]);
  });

  it('a key works when no other place has it', async () => {
    const w = await walkable([], { optimistic });
    await w.enter(LAB);
    expect((await w.save.enterPlace('overlook')).place?.id).toBe(idOf(OVERLOOK));
  });

  it.each([undefined, 'all'] as const)('a place has its own name, not that of the location it shares (places: %s)', async places => {
    const w = await walkable([], { optimistic, places });
    const read: string[] = [];
    w.save.on('placeRead', p => read.push(p.name));
    const names = (save = w.save): unknown[] => [save.place?.name, ...[LAB, CELLAR].map(guid => save.peek(w.entry(guid))?.name)];
    for (const [guid, name = guid] of [[LAB], [LOC, 'Start Location'], [LAB], [CELLAR]]) {
      const call = w.enter(guid);
      if (optimistic) expect([w.place(), w.save.place?.name]).toEqual([idOf(guid), name]);
      expect((await call).place).toEqual({ id: idOf(guid), key: 'startLocation', name });
      expect(w.save.place?.name).toBe(name);
      await w.save.whenPrefetched();
      expect(w.save.place?.name).toBe(name);
    }
    expect(names()).toEqual([CELLAR, LAB, CELLAR]);
    expect((await w.save.layout()).map(p => p.name)).toEqual(w.layout.map(p => p.name));
    expect(read).toEqual(places ? ['Overlook', LAB, CELLAR] : []);
    w.save['stale'] = true;
    await w.save.catchUp();
    expect(names()).toEqual([CELLAR, LAB, CELLAR]);
    const again = await w.client.saves.load(1);
    expect(again.place).toEqual({ id: idOf(CELLAR), key: 'startLocation', name: CELLAR });
  });

  it('foes in a fight come along', async () => {
    const w = await walkable([ghoul(PLAYER)], { optimistic });
    const call = w.enter(LAB);
    expect(w.save.foes().map(f => f.id)).toEqual(['ghoul']);
    await call;
    expect(w.save.foes().map(f => f.id)).toEqual(['ghoul']);
  });

  describe('something else moves the player before its turn', () => {
    it('a trip: the entry is not sent, and the player stays where the trip ended', async () => {
      const w = await walkable([], { optimistic });
      const trip = w.save.travel('toOverlook.travel');
      const entry = w.enter(LAB); // connected to where the trip ends, so the server would take it
      expect((await trip).place?.id).toBe(idOf(OVERLOOK));
      expect(await code(entry)).toBe('place_changed');
      expect([w.world.entered, w.world.place, w.place()]).toEqual([[], OVERLOOK, idOf(OVERLOOK)]);
      expect(w.codes()).toEqual(optimistic ? [['enterPlace', idOf(LAB), 'place_changed']] : []);
    });

    it('a defeat: the entry is not sent, and the player wakes where the game put them', async () => {
      const w = await walkable([ghoul(PLAYER)], { optimistic });
      w.world.isDeadly = true;
      const turn = w.save.foeTurn();
      const entries = [w.enter(LAB), w.enter(LOC)];
      expect((await turn)[0].result.place?.id).toBe(idOf(CELLAR));
      expect(await Promise.all(entries.map(code))).toEqual(['place_changed', 'place_changed']);
      expect([w.world.entered, w.world.place, w.place()]).toEqual([[], CELLAR, idOf(CELLAR)]);
      expect((await w.enter(LAB)).status).toBe('awarded'); // from there it goes on
    });

    it('to the very place the player walks to: nothing is left to do', async () => {
      const w = await walkable([], { optimistic });
      const trip = w.save.travel('toOverlook.travel');
      const entry = w.enter(OVERLOOK);
      await trip;
      expect([(await entry).status, w.world.entered, w.undone]).toEqual(['awarded', [], []]);
    });

    it('a refused entry: the next one is not sent from another place than the player walked from', async () => {
      const w = await walkable([], { optimistic });
      w.fates.push(refuse('place_not_connected'));
      const calls = [w.enter(LAB), w.enter(OVERLOOK), w.enter(LOC)];
      expect(await Promise.all(calls.map(code))).toEqual(['place_not_connected', 'place_changed', undefined]);
      expect([w.sent().length, w.place()]).toEqual([1, idOf(LOC)]);
    });
  });
});

describe.each([[true, true], [true, false], [false, true], [false, false]])('a defeat into a place that was never visited (3D: %s, optimistic: %s)', (is3d, optimistic) => {
  const readsOf = (guid: string): string[] => ['Inventories', 'Stories', 'LocationStories'].map(what => `GET /${what}/forLocation/${guid}`);
  const there = stone('there', 2, { parentInvGuid: CELLAR });
  const cellar = { id: idOf(CELLAR), key: 'startLocation', name: CELLAR };
  const fight = async (options: Parameters<typeof open>[1] = {}) => {
    const w = await open([ghoul(PLAYER), there, axe(inBag)], { is3d, optimistic, ...options });
    await w.save.whenPrefetched();
    w.s.calls.length = 0;
    w.world.isDeadly = true;
    const lying = (): string[] => w.save.inventory.list('place').map(i => i.id);
    return { ...w, lying };
  };
  /** The save as another tab, or an earlier visit of the page, left it. */
  const beaten = (world: () => World): Record<string, never> => {
    Object.assign(world(), { place: CELLAR, isBeaten: true });
    return {};
  };

  it('the result and the save have the place; its row is read from the maps', async () => {
    const w = await fight();
    const [move] = await w.save.foeTurn();
    expect(move.result).toMatchObject({ status: 'awarded', place: cellar });
    expect(move.result.changes.map(c => c.key)).not.toContain('startLocation');
    expect([w.save.place, w.lying(), w.save.foes()]).toEqual([cellar, ['there'], []]);
    await w.save.whenPrefetched();
    expect(w.s.routes()).toEqual(['POST /Processes', 'GET /GameState/1', 'GET /LocationMaps/forGame/579', 'GET /LocationNodes/forMap/7', ...readsOf(CELLAR)]);
    expect(w.save.peek({ id: idOf(CELLAR), key: undefined, name: '' })?.items.map(i => i.id)).toEqual(['there']);
  });

  it('reads the save again without reading the maps again', async () => {
    const w = await fight();
    await w.save.foeTurn();
    w.save['stale'] = true;
    w.s.calls.length = 0;
    await w.save.catchUp();
    expect([w.save.place, w.lying()]).toEqual([cellar, ['there']]);
    expect(w.s.routes()).toEqual(['GET /GameState/1', `GET /Inventories/forLocation/${CELLAR}`, 'GET /Processes/updateProcesses']);
  });

  it('a save that is opened in that state', async () => {
    const w = await fight({ routes: beaten });
    expect([w.save.place, w.lying()]).toEqual([cellar, ['there']]);
    w.save.savePosition({ x: 1, y: 2 });
    expect(w.save.position).toMatchObject({ x: 1, y: 2 });
  });

  it('a defeat in another tab', async () => {
    const w = await fight();
    beaten(() => w.world);
    w.save['stale'] = true;
    await w.save.catchUp();
    expect([w.save.place, w.lying()]).toEqual([cellar, ['there']]);
  });

  it('an answer that is lost there is found in the save', async () => {
    const w = await fight({ routes: beaten });
    w.fates.push(act => (act(), jsonResponse(400, {})));
    expect(await w.save.pickUp('there')).toMatchObject({ status: 'awarded', changes: [{ delta: 2 }] });
    expect([w.lying(), w.bag()]).toEqual([[], expect.arrayContaining([expect.stringMatching(/^server-\d+:2$/)])]);
  });

  it('of several maps, the one with the place may be the last', async () => {
    const w = await fight();
    w.world.visits[FAR] = 1;
    w.world.wakesIn = FAR_END;
    expect((await w.save.foeTurn())[0].result.place?.id).toBe(idOf(FAR_END));
    expect(w.s.routes().filter(r => r.includes('Map'))).toEqual(['GET /LocationMaps/forGame/579', 'GET /LocationNodes/forMap/7', 'GET /LocationNodes/forMap/8']);
  });

  it.each(['GET /LocationMaps/forGame/579', 'GET /LocationNodes/forMap/7'])('the result is not lost when %s fails; the next call reads it', async route => {
    const w = await fight();
    const real = w.s.answer(route);
    w.s.set(route, () => jsonResponse(500, {}));
    expect((await w.save.foeTurn())[0].result).toMatchObject({ status: 'awarded' });
    expect(w.world.isBeaten).toBe(true);
    w.s.set(route, real);
    await w.save.catchUp();
    expect([w.save.place, w.lying()]).toEqual([cellar, ['there']]);
  });

  it('a map that does not have the row either: the game goes on', async () => {
    const w = await fight({ routes: () => ({ 'GET /LocationNodes/forMap/7': () => data([]) }) });
    const [move] = await w.save.foeTurn();
    expect([move.result.status, move.result.place, w.save.place, w.lying()]).toEqual(['awarded', undefined, undefined, ['there']]);
  });
});

describe.each([false, true])('a defeat into a place that was never visited, and `layout()` was read (optimistic: %s)', optimistic => {
  const beat = async (w: Opened) => {
    w.world.isDeadly = true;
    return (await w.save.foeTurn())[0].result;
  };

  it('its row is known, so nothing more is read', async () => {
    const w = await walkable([ghoul(PLAYER)], { optimistic });
    expect((await beat(w)).place?.id).toBe(idOf(CELLAR));
    expect(w.reads()).toEqual(['GET /GameState/1', ...['Inventories', 'Stories', 'LocationStories'].map(what => `GET /${what}/forLocation/${CELLAR}`)]);
  });

  it('and the save cannot be read: the place is known all the same', async () => {
    const w = await walkable([ghoul(PLAYER), wood('mine', 1)], { optimistic });
    w.control.isDown = true;
    expect((await beat(w)).place?.id).toBe(idOf(CELLAR));
    expect([w.place(), w.here()]).toEqual([idOf(CELLAR), {}]);
    w.control.isDown = false;
    expect(await w.enter(CELLAR)).toMatchObject({ status: 'awarded', place: { id: idOf(CELLAR) }, changes: [] });
  });

  it.each([
    ['is still there: only that map is read again', [], [8]],
    ['has left again: a map whose rows are known is not read', [LOC], [9, 8]],
  ])('on a map that the player had entered and %s', async (_, way, maps) => {
    const more: Routes = {
      'GET /LocationMaps/forGame/579': () => data([7, 9, 8].map(locationMapId => ({ locationMapId }))),
      'GET /LocationNodes/forMap/9': () => data([{ locationNodeId: 5361, nodeType: 2 }]),
    };
    const w = await walkable([ghoul(PLAYER)], { optimistic, routes: () => more });
    const route = 'GET /LocationNodes/forMap/8';
    const real = w.s.answer(route);
    w.s.set(route, () => jsonResponse(500, {})); // as when the reading in the background was not done yet
    for (const guid of [FAR, ...way]) await w.enter(guid);
    await w.save.whenPrefetched();
    w.s.set(route, real);
    w.s.calls.length = 0;
    w.world.wakesIn = FAR_END;
    expect((await beat(w)).place?.id).toBe(idOf(FAR_END));
    expect(w.reads().filter(r => r.includes('Map'))).toEqual(maps.map(map => `GET /LocationNodes/forMap/${map}`));
  });

  it('in a new session, before waking: the place, and waking is an arrival', async () => {
    const w = await walkable([ghoul(PLAYER)], {
      optimistic,
      routes: world => {
        Object.assign(world(), { place: CELLAR, isBeaten: true });
        return {};
      },
    });
    const { place } = w.save;
    expect(place?.id).toBe(idOf(CELLAR));
    expect(await w.enter(CELLAR)).toMatchObject({ status: 'awarded', place, changes: [] });
    expect([w.world.isBeaten, w.world.visits[CELLAR], w.place(), w.undone]).toEqual([false, 1, idOf(CELLAR), []]);
  });
});

describe('shown at once', () => {
  it('on the next line, with what was read ahead; what is dropped then lies there', async () => {
    const w = await walkable([axe(inBag), stone('there', 2, { parentInvGuid: LAB, x: 1, y: 1 }), wood('mine', 1)], {}, [LAB]);
    const calls = [w.enter(LAB), w.save.drop('axe', { at: { x: 2, y: 0 } })];
    expect([w.place(), w.here()]).toEqual([idOf(LAB), { there: at(1, 1), axe: at(2, 0) }]);
    expect([w.inPlace(LAB), w.inPlace(LOC)]).toEqual([['there', 'axe'], ['mine']]);
    expect((await Promise.all(calls)).map(r => r.status)).toEqual(['awarded', 'awarded']);
    expect(w.sent()[1]).toMatchObject({ locationInvGuid: LAB, destParentInvGuid: LAB });
    expect([w.here(), w.undone]).toEqual([{ there: at(1, 1), axe: at(2, 0) }, []]);
  });

  it('a place whose things were not read is empty until the answer', async () => {
    const w = await walkable([axe(inBag), stone('there', 2, { parentInvGuid: LAB }), wood('mine', 1)]);
    const call = w.enter(LAB);
    expect([w.place(), w.here(), w.inPlace(LAB)]).toEqual([idOf(LAB), {}, []]);
    const drop = w.save.drop('axe');
    await call;
    await drop;
    expect(Object.keys(w.here()).sort()).toEqual(['axe', 'there']);
  });

  it('a place that the save has no row of is shown with the answer; a drop meanwhile is for the old place', async () => {
    const w = await walkable([axe(inBag)]);
    const calls = [w.enter(FAR), w.save.drop('axe', { at: { x: 2, y: 0 } })];
    expect([w.place(), w.here()]).toEqual([idOf(LOC), { axe: at(2, 0) }]);
    expect(await Promise.all(calls.map(code))).toEqual([undefined, 'place_changed']);
    expect([w.place(), w.bag(), w.codes()]).toEqual([idOf(FAR), ['axe:1'], [['drop', 'axe', 'place_changed']]]);
  });

  it('two steps, when the first cannot be shown: both are sent', async () => {
    const w = await walkable();
    const calls = [w.enter(FAR), w.enter(FAR_END), w.enter(FAR)];
    expect(w.place()).toBe(idOf(LOC));
    expect((await Promise.all(calls)).map(r => r.place?.id)).toEqual([FAR, FAR_END, FAR].map(idOf));
    expect(w.undone).toEqual([]);
  });

  it('nor is the second one shown alone, as if the player went there straight from here', async () => {
    const w = await walkable([]);
    const calls = [w.enter(FAR), w.enter(LAB)];
    expect(w.place()).toBe(idOf(LOC));
    expect((await Promise.all(calls)).map(r => r.reason?.code)).toEqual([undefined, 'place_not_connected']);
    expect(w.place()).toBe(idOf(FAR));
  });

  it('and when that first one is refused, the second is told as not done too', async () => {
    const w = await walkable();
    w.fates.push(refuse('place_not_connected'));
    const calls = [w.enter(FAR), w.enter(FAR_END)];
    expect(await Promise.all(calls.map(code))).toEqual(['place_not_connected', 'place_changed']);
    expect(w.codes()).toEqual([['enterPlace', idOf(FAR), 'place_not_connected'], ['enterPlace', idOf(FAR_END), 'place_changed']]);
  });

  it('after the first step on a map its other places can be shown at once', async () => {
    const w = await walkable();
    await w.enter(FAR);
    await w.save.whenPrefetched();
    expect(w.reads().filter(r => r.includes('/forMap/'))).toEqual(['GET /LocationNodes/forMap/8']);
    const call = w.enter(FAR_END);
    expect(w.place()).toBe(idOf(FAR_END));
    await call;
    await w.save.whenPrefetched();
    expect(w.reads().filter(r => r.includes('/forMap/'))).toHaveLength(1);
  });

  it('refused: the old place is back, with all that was done in the new one, in one step', async () => {
    const w = await walkable([axe(inBag), wood('there', 3, { parentInvGuid: LAB }), stone('mine', 1)], {}, [LAB]);
    w.fates.push(refuse('place_not_connected'));
    const calls = [w.enter(LAB), w.save.drop('axe'), w.save.pickUp('there')];
    expect([w.here(), w.bag()]).toEqual([{ axe: undefined }, [expect.stringMatching(/:3$/)]]);
    await Promise.resolve();
    const told: unknown[] = [];
    w.save.on('change', () => told.push([w.place(), w.here(), w.bag(), w.codes()]));
    await Promise.all(calls);
    const codes = [['enterPlace', idOf(LAB), 'place_not_connected'], ['drop', 'axe', 'place_changed'], ['pickUp', 'there', 'target_missing']];
    expect(told[told.length - 1]).toEqual([idOf(LOC), { mine: undefined }, ['axe:1'], codes]);
    expect(told.length).toBeLessThanOrEqual(2); // the call itself, and the end
    expect(w.sent()).toHaveLength(1);
  });

  it('what was picked up on the way out is gone in the room behind', async () => {
    const w = await walkable([axe({ x: 1, y: 1 }), stone('mine', 1)]);
    const calls = [w.save.pickUp('axe'), w.enter(LAB)];
    expect([w.inPlace(LOC), w.bag()]).toEqual([['mine'], ['axe:1']]);
    await Promise.all(calls);
    expect([w.inPlace(LOC), w.bag()]).toEqual([['mine'], ['axe:1']]);
  });

  it('and is there again when that is refused, which `change` tells', async () => {
    const w = await walkable([axe({ x: 1, y: 1 })]);
    const step = held();
    w.fates.push(refuse('no'), step.fate);
    const pickUp = w.save.pickUp('axe');
    const entry = w.enter(LAB);
    await vi.waitFor(() => expect(w.place()).toBe(idOf(LAB)));
    const told: unknown[] = [];
    w.save.on('change', () => told.push(w.inPlace(LOC)));
    await pickUp;
    expect([w.place(), w.inPlace(LOC)]).toEqual([idOf(LAB), ['axe']]);
    step.release();
    await entry;
    expect(told[0]).toEqual(['axe']);
  });

  it('change is told when only the room behind is another one now', async () => {
    const w = await walkable([axe({ x: 1, y: 1 })]);
    const [move, step] = [held(), held()];
    w.fates.push(async () => (await move.fate(() => data({}), {}), jsonResponse(400, { code: 'no', message: 'No.' })), step.fate);
    const calls = [w.save.move('axe', { x: 5, y: 5 }), w.enter(LAB)];
    const spot = () => w.save.peek(w.entry(LOC))?.items.find(i => i.id === 'axe')?.placement;
    expect(spot()).toEqual(at(5, 5));
    await new Promise(resolve => setTimeout(resolve, 0));
    const told: unknown[] = [];
    w.save.on('change', () => told.push(spot()));
    move.release();
    await calls[0];
    await Promise.resolve();
    expect(told).toEqual([at(1, 1)]);
    step.release();
    await calls[1];
  });

  it('there and back at once: the room is as the player left it', async () => {
    const w = await walkable([axe(inBag), stone('there', 1, { parentInvGuid: LAB }), thing('crate', CRATE, { rscType: 22 }), wood('inside', 2, { parentInvGuid: 'crate' })], {}, [LAB]);
    const calls = [w.save.drop('axe', { at: { x: 1, y: 1 } }), w.enter(LAB), w.save.pickUp('there'), w.enter(LOC)];
    expect([w.place(), w.here()]).toEqual([idOf(LOC), { crate: undefined, axe: at(1, 1) }]);
    expect(w.save.inventory.contents('crate').map(i => i.id)).toEqual(['inside']);
    expect(w.inPlace(LAB)).toEqual([]);
    expect((await Promise.all(calls)).map(r => r.status)).toEqual(Array(4).fill('awarded'));
    expect([w.here(), w.inPlace(LAB), w.undone]).toEqual([{ crate: undefined, axe: at(1, 1) }, [], []]);
  });

  it('what the player carries by now is not shown in the room as well', async () => {
    const w = await walkable([axe({ parentInvGuid: LAB })], {}, [LAB]);
    w.world.rows.set('axe', axe(inBag)); // another tab brought it
    w.fates.push(refuse('no'));
    await w.save.run('wood.buy'); // and so the save is read again
    expect(w.bag()).toEqual(['axe:1']);
    const call = w.enter(LAB);
    expect([w.bag(), w.here()]).toEqual([['axe:1'], {}]);
    await call;
  });

  it('a result that lands in the room behind is shown there', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      const w = await walkable([thing('kiln', KILN, { rscType: 23 }), stone('fuel', 1)]);
      expect((await w.save.run('kiln.fire')).status).toBe('active');
      await w.enter(LAB);
      await vi.advanceTimersByTimeAsync(6000);
      expect((await w.save.collect(w.save.processes[0].id)).status).toBe('awarded');
      expect([w.here(), w.inPlace(LOC)]).toEqual([{}, ['kiln', 'server-1']]);
      const back = w.enter(LOC);
      expect(w.inPlace(LOC)).toEqual(['kiln', 'server-1']);
      await back;
    } finally {
      vi.useRealTimers();
    }
  });

  it.each([[false, false], [false, true], [true, false], [true, true]])('and its changes are told as lying in a place, not as in the bag (optimistic: %s, opened again since: %s)', async (optimistic, isOpenedAgain) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
    try {
      const w = await walkable([kiln, stone('fuel', 1)], { optimistic });
      await w.save.run('kiln.fire');
      await w.enter(LAB);
      const save = isOpenedAgain ? await w.client.saves.load(w.save.id) : w.save;
      await vi.advanceTimersByTimeAsync(6000);
      const result = await save.collect(save.processes[0].id);
      expect(result).toMatchObject({ status: 'awarded', changes: [{ key: 'wood', delta: 1, at: 'place' }, { key: 'sharpeningStone', delta: -1, at: 'place' }] });
      expect(save.inventory.count('wood')).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it('so is what an action here sets off in a room the player was in', async () => {
    const w = await walkable([flask]);
    await w.enter(LAB);
    w.fates.push((_, body) => data({ ...body, status: 5, affectedInventory: [wood('new', 1, { qtyChg: 1 })] })); // it lies in the first place
    expect((await w.save.run('flask.brew')).changes).toMatchObject([{ key: 'wood', delta: 1, at: 'place' }]);
    expect(w.inPlace(LOC)).toEqual(['new']);
  });

  it('when the room cannot be read on arrival, what was known of it stays', async () => {
    const w = await walkable([stone('there', 1, { parentInvGuid: LAB }), stone('mine', 1)], {}, [LAB]);
    const call = w.enter(LAB);
    w.control.isDown = true;
    expect((await call).place?.id).toBe(idOf(LAB));
    expect([w.here(), w.inPlace(LOC)]).toEqual([{ there: undefined }, ['mine']]);
    w.control.isDown = false;
    await w.save.catchUp();
    expect([w.here(), w.inPlace(LOC)]).toEqual([{ there: undefined }, ['mine']]);
  });
});

describe('what is called in a place that is only shown belongs to it', () => {
  /** The player is in the Lab, and what is known of the save is out of date: the read after the arrival failed. */
  const unread = async (rows: Row[]) => {
    const w = await walkable(rows, {}, [CELLAR]);
    const call = w.enter(LAB);
    w.control.isDown = true;
    await call;
    w.control.isDown = false;
    return w;
  };

  it('a drop without a spot, when the save is out of date too', async () => {
    const w = await unread([axe(inBag)]);
    w.fates.push(refuse('place_not_connected'));
    const calls = [w.enter(CELLAR), w.save.drop('axe')];
    expect(w.place()).toBe(idOf(CELLAR));
    expect(await Promise.all(calls.map(code))).toEqual(['place_not_connected', 'place_changed']);
    expect([w.bag(), w.world.moves, w.codes()[1]]).toEqual([['axe:1'], [], ['drop', 'axe', 'place_changed']]);
  });

  it('a run on something carried that makes something at the place', async () => {
    const w = await walkable([flask], {}, [LAB]);
    w.fates.push(refuse('place_not_connected'));
    const calls = [w.enter(LAB), w.save.run('flask.brew')];
    expect(await Promise.all(calls.map(code))).toEqual(['place_not_connected', 'place_changed']);
    expect([w.sent().length, w.here()]).toEqual([1, {}]);
    expect(await Promise.all([w.enter(LAB), w.save.run('flask.brew')].map(code))).toEqual([undefined, undefined]);
    expect([Object.keys(w.here()), w.inPlace(LOC)]).toEqual([['server-1'], []]);
  });

  it('a run on something there, when the save is out of date too, is not made with one like it in the old room', async () => {
    const w = await unread([thing('mine', KILN, { rscType: 23, parentInvGuid: LAB }), thing('theirs', KILN, { rscType: 23, parentInvGuid: CELLAR })]);
    w.fates.push(refuse('place_not_connected'));
    expect(await Promise.all([w.enter(CELLAR), w.save.run('kiln.fire')].map(code))).toEqual(['place_not_connected', expect.any(String)]);
    expect([w.sent().length, w.world.running.size]).toEqual([2, 0]);
  });

  it('a run on something carried in a place that is confirmed goes where the player is by then, as before', async () => {
    const w = await walkable([flask]);
    const trip = w.save.travel('toOverlook.travel');
    const run = w.save.run('flask.brew');
    await trip;
    expect((await run).status).toBe('awarded');
  });

  it('a run on something in a room that was not read waits for its turn', async () => {
    const w = await walkable([thing('kiln', KILN, { rscType: 23, parentInvGuid: LAB }), thing('other', KILN, { rscType: 23, parentInvGuid: CELLAR })]);
    const calls = [w.enter(LAB), w.save.run('kiln.fire')];
    expect((await Promise.all(calls)).map(r => r.status)).toEqual(['awarded', 'active']);
    expect(w.sent()[1].targetInvGuid).toBe('kiln');
  });

  it('and is not made in the old room when the player does not get there', async () => {
    const w = await walkable([thing('kiln', KILN, { rscType: 23 })]);
    w.fates.push(refuse('place_not_connected'));
    const calls = [w.enter(LAB), w.save.run('kiln.fire')];
    expect(await Promise.all(calls.map(code))).toEqual(['place_not_connected', 'place_changed']);
    expect([w.sent().length, w.save.processes]).toEqual([1, []]);
  });
});

describe('the answer is lost', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => void vi.useRealTimers());
  const seconds = (n: number) => vi.advanceTimersByTimeAsync(n * 1000);

  it.each<[string, (w: Opened) => void, Row]>([
    ['the server remembers its answer', () => undefined, {}],
    ['it has forgotten that', w => w.world.answered.clear(), { changesUnknown: true }],
    ['it refuses the repeat, and the save tells', w => w.fates.push(refuse('cooldown')), { changesUnknown: true }],
  ])('%s: one guid, one step', async (_, then, more) => {
    const w = await walkable([axe(inBag)]);
    w.fates.push(lost);
    const calls = [w.enter(LAB), w.save.drop('axe', { at: { x: 1, y: 1 } })];
    then(w);
    await seconds(1);
    const [result, drop] = await Promise.all(calls);
    expect(result).toMatchObject({ status: 'awarded', place: { id: idOf(LAB) }, ...more });
    expect('changesUnknown' in result).toBe('changesUnknown' in more);
    expect(drop.status).toBe('awarded');
    expect(new Set(w.sent().slice(0, 2).map(b => b.processGuid)).size).toBe(1);
    expect([w.world.visits[LAB], w.here(), w.undone]).toEqual([1, { axe: at(1, 1) }, []]);
  });

  it('to a start that takes time, and the repeat is refused: the save has it, but not what it used up', async () => {
    const w = await walkable([kiln, stone('fuel', 1)]);
    w.fates.push(lost, refuse('cooldown'));
    const call = w.save.run('kiln.fire');
    await seconds(5);
    expect(await call).toMatchObject({ status: 'active', changes: [], changesUnknown: true });
    expect([w.save.processes.length, w.undone]).toEqual([1, []]);
  });

  it.each([true, false])('the server has forgotten the first one and the save cannot be read: it is not told as done (optimistic: %s)', async optimistic => {
    const w = await walkable([flask], { optimistic });
    const forgotten: Fate = act => {
      act();
      w.world.answered.clear();
      w.control.isDown = true;
      return act();
    };
    w.fates.push(...Array(6).fill(forgotten));
    const call = w.save.run('flask.brew').catch((e: BackendError) => e);
    await seconds(60);
    expect(await call).toMatchObject({ code: 'unconfirmed' });
    expect(w.world.at(LOC).filter(i => i.rscType === 20).map(i => i.quantity)).toEqual([1]);
  });

  it('a beaten player who wakes where they are: only being awake tells that it happened', async () => {
    for (const isDone of [true, false]) {
      const w = await walkable([ghoul(PLAYER)]);
      w.world.isDeadly = true;
      await w.save.foeTurn();
      w.fates.push(isDone ? lost : offline, refuse('no'));
      const call = w.enter(CELLAR);
      await vi.advanceTimersByTimeAsync(5000);
      expect(await call).toMatchObject(isDone ? { status: 'awarded', changesUnknown: true, place: { id: idOf(CELLAR) } } : { status: 'failed', reason: { code: 'no' } });
      expect(w.world.isBeaten).toBe(!isDone);
    }
  });

  it('and another tab went there first: the server says that the player is there', async () => {
    const w = await walkable();
    w.world.place = LAB;
    expect(await w.enter(LAB)).toMatchObject({ status: 'awarded', place: { id: idOf(LAB) }, changes: [] });
  });

  it('it never got there, and is refused on its repeat: that is what happened', async () => {
    const w = await walkable();
    w.fates.push(offline, refuse('place_not_connected'));
    const call = w.enter(LAB);
    await seconds(1);
    expect([await code(call), w.place()]).toEqual(['place_not_connected', idOf(LOC)]);
  });

  it('no attempt is answered: it throws, what waits is not sent, and the old place is shown', async () => {
    const w = await walkable([axe(inBag)]);
    w.control.always = offline;
    const calls = [w.enter(LAB), w.save.drop('axe')];
    const first = calls[0].catch((e: BackendError) => [e.kind, e.code]);
    await seconds(40);
    expect([await first, await code(calls[1])]).toEqual([['unreachable', 'unconfirmed'], 'not_sent']);
    expect([w.place(), w.bag(), w.codes()]).toEqual([idOf(LOC), ['axe:1'], [['enterPlace', idOf(LAB), 'unconfirmed'], ['drop', 'axe', 'not_sent']]]);
    w.control.always = undefined;
    expect((await w.enter(LAB)).status).toBe('awarded');
  });

  it('without `optimistic` it throws at once, and can be made again', async () => {
    const w = await walkable([], { optimistic: false });
    w.fates.push(lost);
    await expect(w.enter(LAB)).rejects.toMatchObject({ kind: 'unreachable', code: 'unconfirmed' });
    expect(w.place()).toBe(idOf(LAB));
    expect([(await w.enter(LAB)).status, w.sent().length]).toEqual(['awarded', 1]);
  });
});

describe.each([false, true])('whatever happens on the way, the save is what the server has (optimistic: %s)', optimistic => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => void vi.useRealTimers());

  it('3,000 random steps: walking, moving things, trips, defeats, another tab, lost and forgotten answers', async () => {
    let seed = 20261230;
    const random = (n: number): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor((seed / 2 ** 32) * n);
    };
    const pick = <T>(from: readonly T[]): T => from[random(from.length)];
    const seen: Record<string, number> = { lost: 0, forgotten: 0, enter: 0, pickUp: 0, drop: 0, move: 0, unplace: 0, brew: 0, travel: 0, attack: 0, defeat: 0, unvisited: 0, tab: 0, refused: 0, place_changed: 0, place_not_connected: 0, ahead: 0, peeked: 0 };

    for (let round = 0; round < 300; round++) {
      const rows = [
        axe({ x: 0, y: 0 }), wood('wood', 5, inBag), stone('stone', 4, { x: -1, y: -1 }), flask, ghoul(pick([LOC, LAB, OVERLOOK])),
        stone('lab', 2, { parentInvGuid: LAB }), stone('cellar', 3, { parentInvGuid: CELLAR, x: 1, y: 1 }), stone('far', 1, { parentInvGuid: FAR }),
      ];
      const w = await walkable(rows, { optimistic, places: pick(['lazy', 'all'] as const) }, pick([[], [LAB, OVERLOOK, CELLAR]]));
      const { save, world, control } = w;
      const isCalm = random(3) === 0; // a round in which every request gets through
      control.always = act => {
        const chance = isCalm ? 0 : random(12);
        if (chance < 8) return act();
        seen.lost++;
        if (chance > 8) act();
        if (chance === 11) {
          world.answered.clear();
          seen.forgotten++;
        }
        return pick([offline, () => jsonResponse(500, {}), () => jsonResponse(400, {})])();
      };
      const errors: unknown[] = [];
      const problems: string[] = [];
      const calls: Promise<unknown>[] = [];
      const targets: (string | undefined)[] = [];
      let isTab = false;
      let shown: string | undefined; // before the call
      /** `isBound`: where the call was made is where it has to happen. */
      const make = (what: string, call: Promise<ActionResult<GameContract>>, isBound: boolean): void => {
        const from = [shown, ...(what === 'enter' ? targets : [])];
        calls.push(call.then(r => {
          if (r.status === 'awarded') seen[what]++;
          else seen.refused++;
          if (r.reason && r.reason.code in seen) seen[r.reason.code]++;
          const body = r.status === 'awarded' && w.sent().find(b => b.processGuid === r.processId);
          const isWaking = body && idOf(body.locationInvGuid) === String(body.targetNodeId); // it goes nowhere else
          if (body && isBound && !isWaking && !from.includes(idOf(body.locationInvGuid))) problems.push(`${what} was made in ${body.locationInvGuid}`);
          // After a lost answer the result has where the player is by then, which can be another tab's doing.
          if (body && !isTab && what === 'enter' && r.place?.id !== String(body.targetNodeId)) problems.push(`entered ${r.place?.id}`);
        }, e => void errors.push(e)));
      };
      for (let n = 0; n < 10; n++) {
        const here = save.inventory.list('place');
        const bag = save.inventory.list();
        const isAhead = save['store'].shown.locationInvGuid !== save['store'].confirmed.locationInvGuid;
        if (isAhead) seen.ahead++;
        const isKnown = isAhead || !save['stale'];
        const at = random(3) ? { x: random(9) - 4, y: random(9) - 4 } : undefined;
        const [item, thing, movable] = [pick(here.filter(i => i.canPickUp)), pick(bag.filter(i => i.canDrop)), pick(here.filter(i => i.canMove))];
        const isFight = save.foes().length > 0 || here.some(i => i.id === 'ghoul');
        const step = isFight && random(2) ? (save.foes().length > 0 ? 18 : 17) : random(20);
        shown = w.place();
        if (step < 7) {
          const to = pick(Object.keys(NODES));
          make('enter', w.enter(to), true);
          targets.push(idOf(to));
        } else if (step < 9 && item) make('pickUp', save.pickUp(item), true);
        else if (step < 13 && thing) make('drop', save.drop(thing, { at, ...(random(2) && { quantity: 1 }) }), isKnown || !!at);
        else if (step < 14 && movable) make('move', save.move(movable, at ?? { x: 0, y: 0 }), true);
        else if (step < 15 && movable) make('unplace', save.unplace(movable), true);
        else if (step < 16) make('brew', save.run('flask.brew'), isAhead);
        else if (step < 17) make('travel', save.travel('toOverlook.travel'), isKnown);
        else if (step < 18) make('attack', save.run('ghoul.attack'), isKnown);
        else if (step < 19) {
          world.isDeadly = true;
          world.wakesIn = pick([CELLAR, CELLAR, FAR_END]);
          calls.push(save.foeTurn().then(moves => {
            seen.defeat += moves.filter(m => m.result.place).length;
            if (!world.isBeaten || world.visits[world.place] || save['stale']) return;
            seen.unvisited++;
            if (!save.place) problems.push('beaten, and nowhere');
          }, e => void errors.push(e)));
        } else if (random(2)) {
          world.goTo(pick([LAB, CELLAR, OVERLOOK]));
          seen.tab++;
          isTab = true;
        }
        const ids = [...save.inventory.list(), ...save.inventory.list('place')].map(i => i.id);
        expect(new Set(ids).size).toBe(ids.length); // nothing is in the bag and in the room
        if (random(2)) await vi.advanceTimersByTimeAsync(pick([0, 1000, 40_000]));
      }
      while (save.pending > 0) await vi.advanceTimersByTimeAsync(40_000);
      await Promise.all(calls);
      control.always = undefined;
      if (isTab) save['stale'] = true; // what another tab did is only noticed when something is refused
      await save.catchUp();
      await save.whenPrefetched();

      expect([round, problems, errors.filter(e => !(e instanceof Error && 'kind' in e))]).toEqual([round, [], []]);
      const sorted = (list: unknown[]) => list.map(r => JSON.stringify(r)).sort();
      const drawn = (list: readonly { id?: string; key: unknown; quantity: number; placement?: { x: number; y: number } }[]) =>
        sorted(list.filter(i => i.key !== 'toOverlook').map(i => [i.id, i.quantity, i.placement?.x ?? null, i.placement?.y ?? null]));
      const real = (guid: string) =>
        sorted(world.at(guid).filter(r => r.parentInvGuid === guid && r.quantity > 0 && r.rscType !== 24).map(r => [r.inventoryGuid, r.quantity, ...(guid === PLAYER ? [null, null] : [r.x ?? null, r.y ?? null])]));
      expect([round, w.place(), drawn(save.inventory.list()), drawn(save.inventory.list('place'))]).toEqual([round, idOf(world.place), real(PLAYER), real(world.place)]);
      // What the player left somewhere is still there. After a lost answer only the next visit can tell.
      for (const guid of isCalm ? Object.keys(NODES) : []) {
        const room = save.peek(w.entry(guid));
        if (room?.from !== 'save') continue;
        seen.peeked++;
        expect([round, guid, drawn(room.items)]).toEqual([round, guid, real(guid)]);
      }
      const total = (level: number): number => [...world.rows.values()].reduce((sum, r) => sum + (r.resourceLevelId === level ? r.quantity : 0), 0);
      expect([total(rows[2].resourceLevelId), total(rows[0].resourceLevelId)]).toEqual([10, 1]);
    }
    // Enough of everything happened for this to mean something.
    const { ahead, ...always } = seen;
    expect(Math.min(...Object.values(always)), JSON.stringify(seen)).toBeGreaterThan(20);
    expect(ahead > 100).toBe(optimistic);
  }, 60_000);
});

/** Recorded with the version before `enterPlace`, for a game that has none of this. */
it('a 2D game sends what it always sent, byte for byte', async () => {
  const w = await open([axe(inBag), wood('floor', 2), flask], { is3d: false, optimistic: true });
  await Promise.all([w.save.pickUp('floor'), w.save.travel('toOverlook.travel'), w.save.run('flask.brew')]);
  await w.save.travel('toOverlook.travel');
  await w.save.drop('axe');
  await w.save.whenPrefetched();
  const bodies = w.s.calls.filter(c => c.route === 'POST /Processes').map(c => c.body?.replace(/"processGuid":"[^"]+"/, '"processGuid":"G"'));
  expect(bodies).toEqual([
    '{"gameStateId":1,"processGuid":"G","workflowType":0,"procType":1,"targetInvGuid":"floor","playerInvGuid":"player-guid","locationInvGuid":"loc-guid","destParentInvGuid":"player-guid","quantity":2}',
    '{"gameStateId":1,"processGuid":"G","workflowGuid":"1722bdea-15d7-414e-b856-32bc31f97bec","workflowType":8,"procType":0,"targetInvGuid":"go","playerInvGuid":"player-guid","locationInvGuid":"loc-guid","quantity":1,"totalSeconds":0,"totalTurns":0,"startTurn":0}',
    '{"gameStateId":1,"processGuid":"G","workflowGuid":"brew","workflowType":1,"procType":0,"targetInvGuid":"flask","playerInvGuid":"player-guid","locationInvGuid":"overlook-guid","quantity":1,"totalSeconds":0,"totalTurns":0,"startTurn":0}',
    '{"gameStateId":1,"processGuid":"G","workflowGuid":"1722bdea-15d7-414e-b856-32bc31f97bec","workflowType":8,"procType":0,"targetInvGuid":"back","playerInvGuid":"player-guid","locationInvGuid":"overlook-guid","quantity":1,"totalSeconds":0,"totalTurns":0,"startTurn":0}',
    '{"gameStateId":1,"processGuid":"G","workflowType":11,"procType":1,"targetInvGuid":"axe","playerInvGuid":"player-guid","locationInvGuid":"loc-guid","destParentInvGuid":"loc-guid","quantity":1}',
  ]);
  const reads = (guid: string): string[] => [`GET /Inventories/forLocation/${guid}`, `GET /Stories/forLocation/${guid}`, `GET /LocationStories/forLocation/${guid}`];
  expect(w.s.routes()).toEqual([
    'POST /Authentication/register', 'GET /GameState/latestForGame/579', 'GET /GameConfig/579', 'GET /GameState/1', ...reads(LOC), 'GET /Processes/updateProcesses',
    'POST /Processes', 'POST /Processes', ...reads(OVERLOOK), 'POST /Processes', 'POST /Processes', `GET /Inventories/forLocation/${LOC}`, 'POST /Processes',
  ]);
});
