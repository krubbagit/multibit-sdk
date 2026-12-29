// Reading places ahead in a 3D game by a function of the page, through the whole client, with the server of `world3d`.
import { describe, expect, it, vi } from 'vitest';
import type { GameContract } from '../contract/types';
import type { Place, PlaceChoice } from '../index';
import { L579, LOC, PLAYER } from '../rules/__tests__/helpers';
import { game579Scenes } from '../testing/config-fixtures';
import { jsonResponse } from '../testing/fake-fetch';
import { data } from '../testing/fake-server';
import { CELLAR, FAR, FAR_END, KILN, LAB, NODES, OVERLOOK, at, inBag, open, rules, stone, thing, wood, axe, type Row } from '../testing/world3d';
import { within } from '../walk';

const idOf = (guid: string): string => String(NODES[guid]);
const readsOf = (guid: string): string[] => ['Inventories', 'Stories', 'LocationStories'].map(what => `GET /${what}/forLocation/${guid}`);
const LAYOUT = ['GET /LocationMaps/forGame/579', 'GET /LocationNodes/forMap/7', 'GET /LocationNodes/forMap/8'];

/** Lets a request wait until the test says. */
const held = () => {
  let release: () => void = () => undefined;
  const gate = new Promise<void>(resolve => (release = resolve));
  return { gate, release };
};

/** Rooms of 10 x 10 in a row: the first place, the Lab and the Cellar touch, the Overlook is 10 m behind. `slow` holds a read of what lies there. */
async function rooms(places: PlaceChoice | 'all' | undefined, { rows = [], slow = {}, is3d, hasLayout = true, raw }: { raw?: Row; rows?: Row[]; slow?: Record<string, Promise<void>>; is3d?: boolean; hasLayout?: boolean } = {}) {
  const east: Record<string, number> = { [LOC]: 0, [LAB]: 10, [CELLAR]: 20, [OVERLOOK]: 40 };
  const control = { hasLayout };
  const w = await open(rows, {
    places, optimistic: true, is3d,
    routes: world => ({
      'GET /LocationNodes/forMap/7': () =>
        control.hasLayout
          ? data(world().nodesOf(7).map(n => ({ ...n, originX: Object.entries(east).find(([guid]) => NODES[guid] === n.locationNodeId)![1], originY: 0, yaw: 0, sizeX: 10, sizeY: 10, sizeZ: 3 })))
          : jsonResponse(500, {}),
      ...(raw && { 'GET /GameConfig/579': () => data(raw) }),
      'GET /LocationNodes/sceneSnapshot/579/*': () => data(game579Scenes[0]),
      ...Object.fromEntries(Object.entries(slow).map(([guid, gate]) => [`GET /Inventories/forLocation/${guid}`, async () => (await gate, data(world().at(guid)))])),
    }),
  });
  const { save } = w;
  const read: (Place<GameContract> & { items: number | undefined })[] = [];
  save.on('placeRead', place => read.push({ ...place, items: save.peek(place)?.items.length }));
  /** The requests since the last call. */
  const since = (): string[] => w.s.calls.splice(0).map(c => c.route);
  const settle = async (): Promise<void> => {
    await save.whenPrefetched();
    await Promise.resolve();
  };
  const enter = async (guid: string) => save.enterPlace((await save.layout()).find(p => p.id === idOf(guid))!);
  return { ...w, control, net: w.control, read, since, settle, enter };
}
/** By their ids, in that order. */
const choose = (...guids: string[]): PlaceChoice => () => guids.map(guid => ({ id: idOf(guid) }));

describe('places: a function', () => {
  it('within(0) reads what touches, once each, one after another', async () => {
    const w = await rooms(within(0));
    await w.settle();
    expect(w.since().slice(-6)).toEqual([...LAYOUT, ...readsOf(LAB)]);
    await w.enter(LAB);
    await w.settle();
    expect(w.since()).toEqual(['POST /Processes', `GET /Inventories/forLocation/${LAB}`, ...readsOf(CELLAR)]);
    await w.enter(LOC);
    await w.settle();
    expect(w.since()).toEqual(['POST /Processes', `GET /Inventories/forLocation/${LOC}`]);
  });

  it('is asked at opening and after each arrival, with entries of the layout, and its order counts', async () => {
    const asked: string[][] = [];
    const places: PlaceChoice = (here, layout) => {
      asked.push([here.id, ...layout.map(p => p.id)]);
      return [...layout].reverse();
    };
    const w = await rooms(places);
    await w.settle();
    // The other map has not been entered, so its places have no rows yet: they are read as they are drawn in the editor.
    expect(w.since().filter(r => r.includes('Inventories')).slice(1)).toEqual([CELLAR, LAB, OVERLOOK].map(guid => `GET /Inventories/forLocation/${guid}`));
    await w.enter(LAB);
    await w.settle();
    const all = (await w.save.layout()).map(p => p.id);
    expect(asked).toEqual([[idOf(LOC), ...all], [idOf(LAB), ...all]]);
  });

  it('shares the read of the layout with the page', async () => {
    const w = await rooms(within(0));
    await w.save.layout();
    await w.settle();
    expect(w.since().filter(r => LAYOUT.includes(r))).toEqual(LAYOUT);
  });

  it('what is not in the layout is left out', async () => {
    const w = await rooms(() => [{ id: '99' }, {}, { id: 'lab' }, { id: idOf(LOC) }, { id: idOf(LAB) }, { id: idOf(LAB) }]);
    await w.settle();
    expect(w.since().slice(-6)).toEqual([...LAYOUT, ...readsOf(LAB)]);
  });

  it('one that throws, or gives no list, reads nothing, and is asked again after the next arrival', async () => {
    const answers = [() => { throw Error('oops'); }, () => undefined, () => [{ id: idOf(CELLAR) }]] as unknown as (() => { id: string }[])[];
    const w = await rooms(() => answers.shift()!());
    await w.settle();
    expect(w.since().slice(-3)).toEqual(LAYOUT);
    await w.enter(LAB);
    await w.settle();
    expect(w.read).toEqual([]);
    await w.enter(LOC);
    await w.settle();
    expect(w.read.map(p => p.id)).toEqual([idOf(CELLAR)]);
  });

  it('in a 2D game it is not asked and nothing is read', async () => {
    const choice = vi.fn(() => []);
    const [w, lazy] = [await rooms(choice, { is3d: false }), await rooms(undefined, { is3d: false })];
    await Promise.all([w.settle(), lazy.settle()]);
    expect(choice).not.toHaveBeenCalled();
    expect(w.since()).toEqual(lazy.since());
  });

  it('a new arrival drops what is left of the list before', async () => {
    const slow = held();
    const lists: Record<string, string[]> = { [idOf(LOC)]: [CELLAR, OVERLOOK, FAR], [idOf(LAB)]: [FAR, OVERLOOK] };
    const w = await rooms(here => choose(...lists[here.id])(here, []), { slow: { [CELLAR]: slow.gate } });
    await vi.waitFor(() => expect(w.s.routes()).toContain(`GET /Inventories/forLocation/${CELLAR}`));
    w.since();
    await w.enter(LAB);
    slow.release();
    await w.settle();
    // What was on its way is kept. Then the new list, whose first place has no rows yet.
    expect(w.since()).toEqual(['POST /Processes', ...readsOf(LAB), `GET /LocationNodes/sceneSnapshot/579/${idOf(FAR)}`, ...readsOf(OVERLOOK)]);
    expect(w.read.map(p => p.id)).toEqual([CELLAR, FAR, OVERLOOK].map(idOf));
  });
});

describe('an arrival whose read failed', () => {
  /** The room is entered while no read gets through, and the next call reads the save again. */
  const arriveBlind = async (w: Awaited<ReturnType<typeof rooms>>, go: () => Promise<unknown>) => {
    await w.settle();
    w.fates.push(act => {
      w.net.isDown = true;
      return act();
    });
    await go();
    await w.settle();
    w.net.isDown = false;
    w.read.length = w.since().length = 0;
    await w.save.catchUp();
    await w.settle();
  };

  it('is made up for when the save is read again: the rooms around are read then, once', async () => {
    const asked: string[] = [];
    const w = await rooms((here, layout) => (asked.push(here.id), within(0)(here, layout)));
    await arriveBlind(w, () => w.enter(LAB));
    expect(w.since()).toEqual(['GET /GameState/1', `GET /Inventories/forLocation/${LAB}`, 'GET /Processes/updateProcesses', ...readsOf(CELLAR)]);
    expect([w.read.map(p => p.id), asked]).toEqual([[idOf(CELLAR)], [LOC, LAB].map(idOf)]);
    w.save['stale'] = true;
    await w.save.catchUp();
    await w.settle();
    expect([w.since().length, asked.length]).toEqual([3, 2]);
  });

  it('also when the next call is another arrival', async () => {
    const asked: string[] = [];
    const w = await rooms((here, layout) => (asked.push(here.id), within(0)(here, layout)));
    await w.settle();
    w.fates.push(act => {
      w.net.isDown = true;
      return act();
    });
    await w.enter(LAB);
    await w.settle();
    w.net.isDown = false;
    await w.enter(CELLAR);
    await w.settle();
    expect([w.save.place?.id, asked]).toEqual([idOf(CELLAR), [LOC, LAB, CELLAR].map(idOf)]);
  });

  it('a 2D game makes the requests it always made: nothing is read ahead until the next arrival', async () => {
    const w = await rooms('all', { is3d: false });
    w.net.isDown = true; // so there is something left to read
    await arriveBlind(w, () => w.save.travel('toOverlook.travel'));
    expect(w.since()).toEqual(['GET /GameState/1', `GET /Inventories/forLocation/${OVERLOOK}`, 'GET /Processes/updateProcesses']);
  });
});

describe('placeRead', () => {
  it('is told for each place once `peek` has it, and `change` is not', async () => {
    const first = held();
    const w = await rooms(choose(LAB, CELLAR), { rows: [stone('there', 2, { parentInvGuid: LAB })], slow: { [LAB]: first.gate } });
    const changed = vi.fn();
    w.save.on('change', changed);
    expect(w.read).toEqual([]);
    first.release();
    await w.settle();
    const place = { key: 'startLocation', name: expect.any(String) };
    expect(w.read).toEqual([{ ...place, id: idOf(LAB), items: 1 }, { ...place, id: idOf(CELLAR), items: 0 }]);
    expect(changed).not.toHaveBeenCalled();
  });

  it('is told with the other settings and in 2D too', async () => {
    const first = held();
    const w = await rooms('all', { is3d: false, slow: { [OVERLOOK]: first.gate } });
    first.release();
    await w.settle();
    expect(w.read.map(p => p.id)).toEqual([OVERLOOK, LAB, CELLAR, FAR, FAR_END].map(idOf)); // the last two as a scene
  });

  it('is not told when the save is closed', async () => {
    const second = held();
    const w = await rooms(choose(LAB, CELLAR), { slow: { [LAB]: second.gate } });
    await vi.waitFor(() => expect(w.s.routes()).toContain(`GET /Inventories/forLocation/${LAB}`));
    const old = w.save.whenPrefetched();
    await w.client.saves.new();
    second.release();
    await old;
    await Promise.resolve();
    expect(w.read).toEqual([]);
  });

  it('a layout that cannot be read ends it quietly; the next arrival tries again', async () => {
    const w = await rooms(within(0), { hasLayout: false });
    await w.settle();
    expect([w.read, w.since().filter(r => r.includes('Inventories'))]).toEqual([[], [`GET /Inventories/forLocation/${LOC}`]]);
    w.control.hasLayout = true;
    await w.save.travel('toOverlook.travel');
    await w.save.travel('toOverlook.travel');
    await w.settle();
    expect(w.read.map(p => p.id)).toEqual([idOf(LAB)]);
  });
});

describe('an answer about a place comes while that place is read for the first time', () => {
  it.each([true, false])('what it did there is kept (3D: %s)', async is3d => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      const gate = held();
      const kiln = thing('kiln', KILN, { rscType: 23, parentInvGuid: LAB });
      const w = await open([kiln, stone('fuel', 1, { parentInvGuid: LAB }), stone('more', 1, { parentInvGuid: LAB, x: 1, y: 1 })], {
        is3d, places: 'all',
        routes: world => {
          world().running.set('p', { processGuid: 'p', procType: 0, workflowGuid: 'fire', workflowType: 1, targetInvGuid: 'kiln', locationInvGuid: LAB, playerInvGuid: PLAYER, quantity: 1, totalSeconds: 5, createdOn: new Date(Date.now() - 60_000).toISOString(), status: 2, affectedInventory: [] });
          return {
            [`GET /Inventories/forLocation/${LAB}`]: async () => {
              const rows = structuredClone(world().at(LAB));
              await gate.gate; // read before, and answered after the action
              return data(rows);
            },
          };
        },
      });
      await vi.waitFor(() => expect(w.s.routes()).toContain(`GET /Inventories/forLocation/${LAB}`));
      expect(await w.save.collect('p')).toMatchObject({ status: 'awarded' });
      gate.release();
      await w.save.whenPrefetched();
      const items = w.save.peek({ id: idOf(LAB), key: undefined, name: '' })?.items.map(i => i.id);
      expect(items?.sort()).toEqual(['kiln', 'more', 'server-1']);
      expect(w.s.routes().filter(r => r === `GET /Inventories/forLocation/${LAB}`)).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('a place that is read while the player is already shown in it', () => {
  it('fills at once, also a place they have only passed through', async () => {
    const [lab, cellar, step] = [held(), held(), held()];
    const w = await rooms(choose(LAB, CELLAR), { rows: [stone('there', 2, { parentInvGuid: LAB }), wood('deep', 1, { parentInvGuid: CELLAR }), axe(inBag)], slow: { [LAB]: lab.gate, [CELLAR]: cellar.gate } });
    await w.save.layout();
    w.fates.push(async act => (await step.gate, act()));
    const calls = [w.enter(LAB), w.enter(CELLAR)];
    await vi.waitFor(() => expect(w.save.place?.id).toBe(idOf(CELLAR)));
    calls.push(w.save.drop('axe', { at: { x: 1, y: 0 } }));
    const items = (guid: string) => w.save.peek({ id: idOf(guid), key: undefined, name: '' })?.items.map(i => i.id);
    expect([items(LAB), items(CELLAR)]).toEqual([[], ['axe']]);
    await new Promise(resolve => setTimeout(resolve)); // the calls themselves have been told
    const told: unknown[] = [];
    w.save.on('change', () => told.push([items(LAB), items(CELLAR)]));
    lab.release();
    await vi.waitFor(() => expect(told).toEqual([[['there'], ['axe']]]));
    cellar.release();
    await vi.waitFor(() => expect(told).toHaveLength(2));
    expect([told[1], w.read.map(p => p.items)]).toEqual([[['there'], ['deep', 'axe']], [1, 2]]);
    expect(w.save.pending).toBe(3);
    step.release();
    expect((await Promise.all(calls)).map(r => r.status)).toEqual(['awarded', 'awarded', 'awarded']);
    expect([w.undone, w.here()]).toEqual([[], { deep: undefined, axe: at(1, 0) }]);
  });

  it('a call that what lies there makes impossible: `rollback` is told, then `change`', async () => {
    const [lab, step] = [held(), held()];
    // The Kiln is not to be used where a stone lies.
    const raw = rules(true);
    const fire = raw.resources.flatMap((r: Row) => r.resourceLevels[0].workflows ?? []).find((f: Row) => f.workflowGuid === 'fire');
    fire.workflowSpecs.push({ specType: 1, resourceLevelId: L579.stone, quantity: 0, tagOperator: '<=', whichInv: 3 });
    const w = await rooms(choose(LAB), { rows: [stone('there', 2, { parentInvGuid: LAB }), thing('kiln', KILN, { rscType: 23, ...inBag })], slow: { [LAB]: lab.gate }, raw });
    await w.save.layout();
    w.fates.push(async act => (await step.gate, act()));
    const calls = [w.enter(LAB)];
    await vi.waitFor(() => expect(w.save.place?.id).toBe(idOf(LAB)));
    calls.push(w.save.run('kiln.fire'));
    expect(w.save.processes).toHaveLength(1);
    await new Promise(resolve => setTimeout(resolve));
    const told: unknown[] = [];
    w.save.on('change', () => told.push(['change', w.save.processes.length]));
    w.save.on('rollback', u => told.push([u.call, u.reason.code, w.save.processes.length]));
    lab.release();
    await vi.waitFor(() => expect(told).not.toEqual([]));
    await new Promise(resolve => setTimeout(resolve));
    expect(told).toEqual([['run', 'missing_requirement', 0], ['change', 0]]);
    step.release();
    expect((await Promise.all(calls)).map(r => r.status)).toEqual(['awarded', 'failed']);
    expect(w.undone).toHaveLength(1);
  });

  it('while an answer is being taken in, nothing that waits is taken back', async () => {
    const [cellar, arrival] = [held(), held()];
    const slow: Record<string, Promise<void>> = { [CELLAR]: cellar.gate };
    const w = await rooms(choose(LAB, CELLAR), { rows: [wood('there', 3, { parentInvGuid: LAB })], slow });
    await vi.waitFor(() => expect(w.s.routes()).toContain(`GET /Inventories/forLocation/${CELLAR}`));
    await w.save.layout();
    const places = w.save['places'];
    const real = places.arrive.bind(places);
    places.arrive = async (...args) => (await arrival.gate, real(...args));
    const calls = [w.enter(LAB)];
    await vi.waitFor(() => expect(w.save.place?.id).toBe(idOf(LAB)));
    calls.push(w.save.pickUp('there'));
    const shown = () => [w.save.place?.id, w.here(), w.bag()];
    const before = shown();
    await vi.waitFor(() => expect(w.world.place).toBe(LAB)); // answered, and what lies there is being read
    await new Promise(resolve => setTimeout(resolve));
    cellar.release();
    await vi.waitFor(() => expect(w.read.map(p => p.id)).toEqual([LAB, CELLAR].map(idOf)));
    expect([shown(), w.undone]).toEqual([before, []]);
    arrival.release();
    expect((await Promise.all(calls)).map(r => r.status)).toEqual(['awarded', 'awarded']);
    expect(w.undone).toEqual([]);
  });
});
