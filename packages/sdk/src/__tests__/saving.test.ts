// The position and the client data through the whole client, with the server of `world3d`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOC } from '../rules/__tests__/helpers';
import { deferred } from '../testing/deferred';
import { jsonResponse } from '../testing/fake-fetch';
import { CELLAR, LAB, NODES, OVERLOOK, axe, inBag, offline, open, type Fate, type Row } from '../testing/world3d';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const seconds = (n: number) => vi.advanceTimersByTimeAsync(n * 1000);
const PUT = 'PUT /GameState/1/position';

async function walkable(options: Parameters<typeof open>[1] = {}, rows: Row[] = []) {
  const w = await open(rows, { optimistic: true, ...options });
  const layout = await w.save.layout();
  await seconds(0);
  w.s.calls.length = 0;
  const enter = (guid: string) => w.save.enterPlace(layout.find(p => p.id === String(NODES[guid]))!);
  const saves = (): Row[] => w.s.calls.filter(c => c.route === PUT).map(c => JSON.parse(c.body ?? ''));
  return { ...w, enter, saves };
}

/** Lets each save wait until the test says. */
const held = () => {
  const gates: (() => void)[] = [];
  const fate: Fate = async act => {
    const gate = deferred<void>();
    gates.push(() => gate.resolve());
    await gate.promise;
    return act();
  };
  return { gates, fate };
};

/** A page, as the SDK looks at it. */
function page() {
  const document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const window = new EventTarget();
  const added = [document, window].map(target => vi.spyOn(target, 'addEventListener'));
  vi.stubGlobal('document', document);
  vi.stubGlobal('window', window);
  const hide = () => {
    document.visibilityState = 'hidden';
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('pagehide'));
  };
  return { hide, isHeard: () => added.some(a => a.mock.calls.length > 0) };
}

describe('savePosition and saveClientData', () => {
  it('send one request, as the contract says; the spot is rounded as for `drop`', async () => {
    const { save, s, world } = await walkable();
    save.saveClientData({ air: 41.5, name: 'Zoë' });
    save.savePosition({ x: 1.50049, y: -3, yaw: 450 });
    await seconds(0);
    expect(s.calls.map(c => [c.route, c.body, c.keepalive])).toEqual([
      [PUT, `{"position":{"nodeId":${NODES[LOC]},"x":1.5,"y":-3,"z":0,"yaw":90},"clientData":{"air":41.5,"name":"Zoë"}}`, undefined],
    ]);
    expect(world.kept).toEqual({ position: { nodeId: NODES[LOC], x: 1.5, y: -3, z: 0, yaw: 90 }, clientData: { air: 41.5, name: 'Zoë' } });
  });

  it('give back what the page set last, as it was at the call', async () => {
    const { save, enter } = await walkable();
    expect([save.position, save.clientData]).toEqual([undefined, undefined]);
    const data = { rooms: ['hall'] };
    save.saveClientData(data);
    save.savePosition({ x: 1, y: 2, z: 3, yaw: 4 });
    data.rooms.push('lab');
    expect([save.position, save.clientData]).toEqual([{ x: 1, y: 2, z: 3, yaw: 4 }, { rooms: ['hall'] }]);
    (save.clientData as typeof data).rooms.length = 0;
    expect(save.clientData).toEqual({ rooms: ['hall'] });
    await enter(LAB);
    expect(save.position).toBeUndefined(); // that was in another place
    await enter(LOC);
    expect(save.position).toEqual({ x: 1, y: 2, z: 3, yaw: 4 });
  });

  it('are there after loading, and null clears each by itself', async () => {
    const { client, save, world } = await walkable();
    save.saveClientData(0);
    save.savePosition({ x: 1, y: 2 });
    let again = await client.saves.load(save.id);
    expect([again.position, again.clientData]).toEqual([{ x: 1, y: 2, z: 0, yaw: 0 }, 0]);
    again.savePosition(null);
    expect([again.position, again.clientData]).toEqual([undefined, 0]);
    again = await client.saves.load(save.id);
    expect([again.position, again.clientData]).toEqual([undefined, 0]);
    again.saveClientData(null);
    expect(again.clientData).toBeUndefined();
    await seconds(0);
    expect(world.kept).toEqual({ position: undefined, clientData: undefined });
  });

  it('a position saved for another place is not known here', async () => {
    const { client, save, world } = await walkable();
    world.kept.position = { nodeId: NODES[LAB], x: 1, y: 1 };
    expect((await client.saves.load(save.id)).position).toBeUndefined();
    world.keptNow = () => world.kept; // a server that sends it all the same
    expect((await client.saves.load(save.id)).position).toBeUndefined();
  });

  it('a later read of the save does not bring back what was there before', async () => {
    const { save, control, world } = await walkable();
    world.kept.clientData = 'old';
    control.saving = offline;
    save.saveClientData('new');
    save['stale'] = true;
    await save.catchUp();
    expect(save.clientData).toBe('new');
  });

  it('a mistake throws at the call and sends nothing', async () => {
    const { save, s } = await walkable();
    const wrong = [
      () => save.savePosition(undefined as never), () => save.savePosition({ x: NaN, y: 0 }), () => save.savePosition({ x: 0, y: 1e7 }),
      () => save.saveClientData(undefined), () => save.saveClientData({ air: NaN }),
    ];
    for (const call of wrong) expect(call).toThrow(expect.objectContaining({ kind: 'precondition' }));
    await seconds(60);
    expect(s.calls).toEqual([]);
    // @ts-expect-error a Vector3 has its height in y: convert it with `fromThree`
    void (() => save.savePosition({ x: 0, y: 0, z: 0, isVector3: true }));
  });

  it('take any object: an interface of the page needs no index signature', async () => {
    interface Mine { air: number; seen?: string[] }
    const mine: Mine = { air: 3 };
    const { save } = await walkable();
    save.saveClientData(mine);
    const { air = 90 } = (save.clientData ?? {}) as Partial<Mine>;
    expect(air).toBe(3);
  });

  it('do nothing, quietly, when the save is closed or its place is not known', async () => {
    const w = await walkable();
    const other = await w.client.saves.load(w.save.id);
    w.s.calls.length = 0;
    w.save.savePosition({ x: 1, y: 1 });
    w.save.saveClientData(1);
    vi.spyOn(other, 'place', 'get').mockReturnValue({ key: undefined, name: 'one without a node' });
    other.savePosition({ x: 1, y: 1 });
    await seconds(60);
    expect(w.s.calls).toEqual([]);
  });

  it('are no action: they do not wait for one, nor one for them, and `pending` does not count them', async () => {
    const { save, control, s } = await walkable({}, [axe(inBag)]);
    const { gates, fate } = held();
    control.saving = fate;
    save.saveClientData(1);
    await seconds(0);
    expect([gates.length, save.pending]).toEqual([1, 0]);
    expect((await save.drop('axe')).status).toBe('awarded');
    const answer = deferred<void>();
    control.always = async act => (await answer.promise, act());
    const call = save.pickUp('axe');
    gates[0]();
    await seconds(0);
    save.saveClientData(2);
    await seconds(5);
    expect([s.routes().filter(r => r === PUT).length, save.pending]).toEqual([2, 1]);
    answer.resolve();
    await call;
  });

  it('an engine without them: one request, then silence', async () => {
    const { save, world, saves, undone } = await walkable();
    world.isOld = true;
    for (let n = 0; n < 60; n++) {
      save.savePosition({ x: n, y: 0 });
      await seconds(1);
    }
    expect([saves().length, undone]).toEqual([1, []]);
  });
});

describe('walking', () => {
  it('the position in a new place waits until the server has the player there, and then does not wait', async () => {
    const { save, enter, saves, control } = await walkable();
    const answer = deferred<void>();
    control.always = async act => (await answer.promise, act());
    const call = enter(LAB);
    save.savePosition({ x: 1, y: 1 });
    save.saveClientData(1);
    await seconds(20);
    expect(saves()).toEqual([{ clientData: 1 }]);
    answer.resolve();
    await call;
    await seconds(0);
    expect(saves()[1]).toEqual({ position: { nodeId: NODES[LAB], x: 1, y: 1, z: 0, yaw: 0 } });
  });

  it('when the entry is refused it is not sent; the next one is', async () => {
    const { save, enter, saves } = await walkable();
    const call = enter(CELLAR);
    save.savePosition({ x: 1, y: 1 });
    expect((await call).reason?.code).toBe('place_not_connected');
    await seconds(20);
    save.savePosition({ x: 2, y: 2 });
    await seconds(0);
    expect(saves().map(b => b.position)).toEqual([{ nodeId: NODES[LOC], x: 2, y: 2, z: 0, yaw: 0 }]);
  });

  it('page hide during the walk through the door: the server does not save it then, so it goes again', async () => {
    const p = page();
    const { save, enter, world, control, saves } = await walkable();
    const answer = deferred<void>();
    control.always = async act => (await answer.promise, act());
    const call = enter(LAB);
    save.savePosition({ x: 1, y: 1 });
    p.hide();
    await seconds(20);
    expect([saves().length, world.kept.position]).toEqual([1, undefined]);
    answer.resolve();
    await call;
    await seconds(0);
    expect([saves().length, world.kept.position]).toEqual([2, { nodeId: NODES[LAB], x: 1, y: 1, z: 0, yaw: 0 }]);
  });

  it('another tab moved the player: the save is read before the next call', async () => {
    const { save, world, s } = await walkable({}, [axe(inBag)]);
    world.goTo(OVERLOOK);
    save.savePosition({ x: 1, y: 1 });
    await seconds(60);
    expect(s.routes()).toEqual([PUT]);
    await save.drop('axe');
    expect(s.routes()[1]).toBe('GET /GameState/1');
    expect(save.place?.key).toBe('overlook');
  });
});

describe('page hide', () => {
  it('sends the newest once, in the same step and so that it outlives the page', async () => {
    const p = page();
    const { save, s } = await walkable();
    save.saveClientData(1);
    await seconds(1);
    save.saveClientData(2);
    p.hide();
    expect(s.calls.map(c => [c.route, c.body, c.keepalive])).toEqual([[PUT, '{"clientData":1}', undefined], [PUT, '{"clientData":2}', true]]);
    await seconds(60);
    expect(s.calls.length).toBe(2);
  });

  it('a page that saves nothing has no listener and no timer, and sends nothing', async () => {
    for (const is3d of [true, false]) {
      const p = page();
      const { save, client, s } = await walkable({ is3d }, [axe(inBag)]);
      await save.drop('axe');
      p.hide();
      expect([p.isHeard(), vi.getTimerCount(), s.routes().includes(PUT)]).toEqual([false, 0, false]);
      await client.saves.load(save.id);
      expect([p.isHeard(), vi.getTimerCount(), s.routes().includes(PUT)]).toEqual([false, 0, false]);
    }
  });
});

describe('the same save is opened again', () => {
  const order = (s: { routes: () => string[] }) => s.routes().filter(r => r === PUT || r === 'GET /GameState/1');

  it.each(['load', 'latestOrNew'] as const)('%s waits for its last save, so the page does not get older data', async how => {
    const { save, client, control, s } = await walkable();
    save.saveClientData('older');
    await seconds(1);
    save.saveClientData('newest');
    const { gates, fate } = held();
    control.saving = fate;
    const opening = how === 'load' ? client.saves.load(save.id) : client.saves.latestOrNew();
    await seconds(1);
    expect(order(s)).toEqual([PUT, PUT]);
    gates[0]();
    expect((await opening).clientData).toBe('newest');
  });

  it('for 3 seconds at most, and also when that save fails', async () => {
    const { save, client, control, s } = await walkable();
    control.saving = held().fate;
    save.saveClientData(1);
    const opening = client.saves.load(save.id);
    await seconds(2.9);
    expect(order(s)).toEqual([PUT]);
    await seconds(0.1);
    const again = await opening;
    expect(order(s)).toEqual([PUT, 'GET /GameState/1']);
    control.saving = offline;
    again.saveClientData(2);
    expect((await client.saves.load(save.id)).clientData).toBeUndefined();
  });

  it('the older one that was on its way arrives last: the newest is sent once more before the read', async () => {
    const { save, client, control } = await walkable();
    const { gates, fate } = held();
    control.saving = fate;
    save.saveClientData('older');
    await seconds(0);
    save.saveClientData('newest');
    const opening = client.saves.load(save.id);
    await seconds(0);
    gates[1]();
    await seconds(0);
    gates[0]();
    await seconds(0);
    gates[2]();
    expect((await opening).clientData).toBe('newest');
  });

  it('opened twice at once, the second waits as well, and the first is not open', async () => {
    const { save, client, control } = await walkable();
    const { gates, fate } = held();
    control.saving = fate;
    save.saveClientData('newest');
    const first = client.saves.load(save.id).catch((e: { kind: string }) => e.kind);
    await seconds(0);
    const second = client.saves.load(save.id);
    await seconds(1);
    gates[0]();
    expect([await first, (await second).clientData]).toEqual(['precondition', 'newest']);
  });

  it('another save does not wait', async () => {
    const { save, client, control, s } = await walkable({ routes: () => ({ 'GET /GameState/reset/1': () => jsonResponse(500, {}) }) });
    control.saving = held().fate;
    save.saveClientData(1);
    await client.saves.reset(save.id).catch(() => undefined);
    expect(s.routes()).toEqual([PUT, 'GET /GameState/reset/1']);
  });
});

it('a 2D game has them too; a position is in pixels', async () => {
  const { save, client, world } = await walkable({ is3d: false });
  save.savePosition({ x: 640, y: 360 });
  save.saveClientData({ tab: 'map' });
  const again = await client.saves.load(save.id);
  expect(world.kept.position).toEqual({ nodeId: NODES[LOC], x: 640, y: 360, z: 0, yaw: 0 });
  expect([again.position, again.clientData]).toEqual([{ x: 640, y: 360, z: 0, yaw: 0 }, { tab: 'map' }]);
});
