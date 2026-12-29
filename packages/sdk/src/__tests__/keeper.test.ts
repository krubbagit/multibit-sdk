// When the position and the client data are sent, and what counts as saved. The host is a stand-in for the save and its server.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackendError } from '../errors';
import { clientText, createKeeper, type SavedParts } from '../keeper';
import { deferred, type Deferred } from '../testing/deferred';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const seconds = (n: number) => vi.advanceTimersByTimeAsync(n * 1000);
const refused = (code: string | undefined, status = 400) => new BackendError('rejected', 'no', { status, code });
const offline = () => new BackendError('unreachable', 'offline');

/** A page that can be hidden, as far as the keeper looks at it. */
function page() {
  const document = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const window = new EventTarget();
  const heard = new Set<string>();
  for (const target of [document, window]) {
    const { addEventListener: add, removeEventListener: remove } = target;
    target.addEventListener = (...args: Parameters<typeof add>) => (heard.add(args[0]), add.apply(target, args));
    target.removeEventListener = (...args: Parameters<typeof remove>) => (heard.delete(args[0]), remove.apply(target, args));
  }
  vi.stubGlobal('document', document);
  vi.stubGlobal('window', window);
  const see = (state: 'hidden' | 'visible') => {
    document.visibilityState = state;
    document.dispatchEvent(new Event('visibilitychange'));
  };
  return {
    hide: () => see('hidden'),
    show: () => see('visible'),
    leave: () => window.dispatchEvent(new Event('pagehide')),
    listeners: () => [...heard],
  };
}

function make() {
  const host = { place: 1 as number | undefined, waiting: 0, moved: 0 };
  /** Requests that wait for the test, in order; with `isAuto` all are answered at once. */
  const open: Deferred<SavedParts>[] = [];
  const sent: { body: any; isLast: boolean; at: number }[] = [];
  const control = { isAuto: true, fails: [] as unknown[] };
  const start = Date.now();
  const keeper = createKeeper({
    send(text, isLast) {
      const body = JSON.parse(text);
      sent.push({ body, isLast, at: (Date.now() - start) / 1000 });
      const answer = deferred<SavedParts>();
      if (!control.isAuto) open.push(answer);
      else if (control.fails.length) answer.reject(control.fails.shift());
      else answer.resolve(saved(body));
      return answer.promise;
    },
    place: () => host.place,
    isIdle: () => host.waiting === 0,
    moved: () => void host.moved++,
  });
  const saved = (body: any): SavedParts => ({
    ...('position' in body && { positionSaved: body.position === null || body.position.at === host.place }),
    ...('clientData' in body && { clientDataSaved: true }),
  });
  /** `n` tells the spots apart. */
  const stand = (n: number, at = host.place!) => keeper.set('position', JSON.stringify({ at, n }), at);
  const data = (value: unknown) => keeper.set('clientData', JSON.stringify(value));
  const bodies = () => sent.map(s => s.body);
  const times = () => sent.map(s => Math.round(s.at));
  const answer = (i: number, more: SavedParts = {}) => open[i].resolve({ ...saved(sent[i].body), ...more });
  return { keeper, host, control, open, sent, stand, data, bodies, times, answer };
}

describe('when it is sent', () => {
  it('nothing, and no timer and no listener, before something is set', async () => {
    const p = page();
    const { keeper, sent } = make();
    keeper.look();
    expect([vi.getTimerCount(), p.listeners(), sent]).toEqual([0, [], []]);
    expect(keeper.close()).toBeUndefined();
    expect([vi.getTimerCount(), sent]).toEqual([0, []]);
  });

  it('the first call at once, both parts in one request; then every 5 seconds, the newest only', async () => {
    const { stand, data, bodies, times } = make();
    data({ air: 9 });
    stand(1);
    await seconds(0);
    expect(bodies()).toEqual([{ position: { at: 1, n: 1 }, clientData: { air: 9 } }]);
    for (let n = 2; n <= 12; n++) {
      await seconds(1);
      stand(n);
    }
    await seconds(5);
    expect(bodies().slice(1)).toEqual([{ position: { at: 1, n: 5 } }, { position: { at: 1, n: 10 } }, { position: { at: 1, n: 12 } }]);
    expect(times()).toEqual([0, 5, 10, 15]);
  });

  it('only what changed, and after a pause at once', async () => {
    const { stand, data, bodies, times } = make();
    stand(1);
    data(1);
    await seconds(60);
    stand(1);
    data(2);
    await seconds(60);
    stand(1);
    data(2);
    await seconds(60);
    expect(bodies()).toEqual([{ position: { at: 1, n: 1 }, clientData: 1 }, { clientData: 2 }]);
    expect(times()).toEqual([0, 60]);
  });

  it('what was loaded is sent all the same when it is set for the first time', async () => {
    const send = vi.fn(async (_body: string) => ({ clientDataSaved: true }));
    const keeper = createKeeper({ send, place: () => 1, isIdle: () => true, moved: () => undefined }, { clientData: '7' });
    expect(keeper.get('clientData')).toBe(7);
    keeper.set('clientData', '7');
    await seconds(20);
    expect(send.mock.calls.map(c => c[0])).toEqual(['{"clientData":7}']);
  });

  it('one on its way: the next waits for its answer', async () => {
    const { control, data, answer, sent } = make();
    control.isAuto = false;
    data(1);
    await seconds(0);
    data(2);
    await seconds(20);
    expect(sent.length).toBe(1);
    answer(0);
    await seconds(0);
    expect(sent.map(s => s.body)).toEqual([{ clientData: 1 }, { clientData: 2 }]);
  });

  it('set back to what was saved while another value is on its way: it is sent again', async () => {
    const { control, data, answer, bodies } = make();
    data(1);
    await seconds(5);
    control.isAuto = false;
    data(2);
    await seconds(0);
    data(1);
    answer(0);
    await seconds(5);
    expect(bodies()).toEqual([{ clientData: 1 }, { clientData: 2 }, { clientData: 1 }]);
  });

  it('set back to what was saved after the answer to another value was lost: the server can have that one, so it is sent again', async () => {
    const { control, data, bodies } = make();
    data(1);
    await seconds(6);
    control.fails.push(offline());
    data(2);
    await seconds(0);
    data(1);
    await seconds(30);
    expect(bodies()).toEqual([{ clientData: 1 }, { clientData: 2 }, { clientData: 1 }]);
  });

  it('the clock of the computer is set back an hour: the next one waits 5 seconds all the same', async () => {
    const { data, bodies } = make();
    data(1);
    await seconds(1);
    vi.setSystemTime(Date.now() - 3_600_000);
    data(2);
    await seconds(5);
    expect(bodies()).toEqual([{ clientData: 1 }, { clientData: 2 }]);
  });

  it('the 2 seconds also count when the player walked on while the last position was on its way', async () => {
    const { control, host, stand, answer, times } = make();
    control.isAuto = false;
    stand(1);
    await seconds(0);
    host.place = 2;
    stand(2);
    answer(0, { positionSaved: true });
    await seconds(10);
    expect(times()).toEqual([0, 2]);
  });

  it('a position in another place does not wait 5 seconds, but 2', async () => {
    const { host, stand, times } = make();
    stand(1);
    await seconds(1);
    host.place = 2;
    stand(2);
    await seconds(20);
    expect(times()).toEqual([0, 2]);
  });
});

describe('a place that the server has not confirmed', () => {
  it('its position waits, client data goes; when it is confirmed the position goes at once', async () => {
    const { keeper, host, stand, data, bodies } = make();
    host.waiting = 1;
    stand(1, 2);
    data(1);
    await seconds(30);
    expect(bodies()).toEqual([{ clientData: 1 }]);
    [host.place, host.waiting] = [2, 0];
    keeper.look();
    await seconds(0);
    expect(bodies()[1]).toEqual({ position: { at: 2, n: 1 } });
  });

  it('when it is refused, the next position takes the place of the one that waited', async () => {
    const { keeper, host, stand, bodies } = make();
    host.waiting = 1;
    stand(1, 2);
    host.waiting = 0;
    keeper.look();
    await seconds(30);
    stand(2);
    await seconds(0);
    expect(bodies()).toEqual([{ position: { at: 1, n: 2 } }]);
  });
});

describe('the page is hidden', () => {
  it('the newest is sent in the same step, once, whichever events come', async () => {
    for (const events of [['hide', 'leave'], ['leave', 'hide'], ['leave'], ['hide']] as const) {
      const p = page();
      const { control, data, stand, sent } = make();
      control.isAuto = false;
      data(1);
      stand(1);
      for (const event of events) p[event]();
      expect(sent).toEqual([{ body: { position: { at: 1, n: 1 }, clientData: 1 }, isLast: true, at: 0 }]);
      await seconds(5);
      expect(sent.length).toBe(1);
      p[events[0]]();
      expect(sent.length).toBe(1);
    }
  });

  it('nothing when nothing is new, nor when the page is shown again', async () => {
    const p = page();
    const { data, sent } = make();
    data(1);
    await seconds(1);
    p.hide();
    p.leave();
    data(2);
    p.show();
    expect(sent.length).toBe(1);
  });

  it('also while one is on its way with the same, and for a place that is not confirmed', async () => {
    const p = page();
    const { control, host, data, stand, sent } = make();
    control.isAuto = false;
    data(1);
    await seconds(0);
    host.waiting = 1;
    stand(5, 2);
    p.hide();
    expect(sent.slice(1)).toEqual([{ body: { position: { at: 2, n: 5 }, clientData: 1 }, isLast: true, at: 0 }]);
  });

  it('it failed and the page lives on: it is sent again', async () => {
    const p = page();
    const { control, data, bodies, times } = make();
    data(1);
    await seconds(6);
    control.fails.push(offline());
    data(2);
    p.hide();
    await seconds(1);
    p.show();
    data(2);
    await seconds(30);
    expect(bodies()).toEqual([{ clientData: 1 }, { clientData: 2 }, { clientData: 2 }]);
    expect(times()).toEqual([0, 6, 16]);
  });

  it('it failed before the second event: that one sends it again', async () => {
    const p = page();
    const { control, data, sent } = make();
    control.fails.push(offline());
    data(1);
    p.hide();
    await seconds(0);
    p.leave();
    expect(sent.map(s => s.isLast)).toEqual([true, true]);
  });

  it.each([[0, 1], [1, 0]])('beside one on its way: neither answer tells what the server has, so the newest goes once more after both (%i, %i)', async (first, second) => {
    const p = page();
    const { control, data, answer, bodies } = make();
    control.isAuto = false;
    data(1);
    await seconds(0);
    data(2);
    p.hide();
    answer(first);
    await seconds(10);
    expect(bodies()).toEqual([{ clientData: 1 }, { clientData: 2 }]);
    answer(second);
    await seconds(10);
    expect(bodies().slice(2)).toEqual([{ clientData: 2 }]);
    answer(2);
    await seconds(60);
    expect(bodies().length).toBe(3);
  });

  it.each([[0, 1], [1, 0]])('beside one on its way with the same: both leave the same behind, so that is saved (%i, %i)', async (first, second) => {
    const p = page();
    const { control, data, stand, answer, bodies } = make();
    control.isAuto = false;
    data(1);
    stand(1);
    await seconds(0);
    p.hide();
    answer(first);
    await seconds(10);
    answer(second);
    await seconds(60);
    expect(bodies()).toEqual(Array(2).fill({ position: { at: 1, n: 1 }, clientData: 1 }));
  });

  it.each([
    [[1, 2, 1], [0, 1, 2]], [[1, 2, 1], [2, 1, 0]], [[1, 2, 1], [1, 2, 0]], [[1, 1, 2], [0, 1, 2]], [[1, 1, 2], [2, 0, 1]], [[1, 2, 3], [2, 0, 1]],
  ])('three at once, %j, answered in the order %j: the newest goes once more after all', async (values, order) => {
    const p = page();
    const { control, data, answer, bodies } = make();
    control.isAuto = false;
    data(values[0]);
    await seconds(0);
    for (const value of values.slice(1)) {
      data(value);
      p.hide();
    }
    for (const i of order) {
      expect(bodies().length).toBe(3);
      answer(i);
      await seconds(1);
    }
    await seconds(10);
    expect(bodies()).toEqual([...values, values[2]].map(clientData => ({ clientData })));
  });

  it('the same twice, the first is answered, then another value: it goes once more after both', async () => {
    const p = page();
    const { control, data, answer, bodies } = make();
    control.isAuto = false;
    data(1);
    await seconds(0);
    p.hide();
    answer(0);
    await seconds(0);
    data(2);
    p.hide();
    answer(2);
    await seconds(10);
    answer(1);
    await seconds(10);
    expect(bodies()).toEqual([1, 1, 2, 2].map(clientData => ({ clientData })));
  });

  it('a position that was not saved because the entry was unanswered goes again when it is', async () => {
    const p = page();
    const { keeper, host, stand, bodies } = make();
    host.waiting = 1;
    stand(1, 2);
    p.hide();
    await seconds(20);
    expect(bodies().length).toBe(1);
    [host.place, host.waiting] = [2, 0];
    keeper.look();
    await seconds(0);
    expect(bodies()).toEqual([{ position: { at: 2, n: 1 } }, { position: { at: 2, n: 1 } }]);
    expect(host.moved).toBe(0);
  });

  it('without a document nothing listens and all else works', async () => {
    const { data, sent } = make();
    data(1);
    await seconds(0);
    expect(sent.length).toBe(1);
  });
});

describe('the answer', () => {
  it.each([
    ['offline', offline()], ['5xx', new BackendError('server', 'x', { status: 500 })], ['429', refused('rateLimited', 429)],
    ['position_not_saved', refused('position_not_saved')], ['signed out', new BackendError('auth', 'x', { status: 401 })],
  ])('%s: the newest again after 10, 20, 40 and then each 60 seconds', async (_, error) => {
    const { control, data, bodies, times } = make();
    control.fails.push(...Array(6).fill(error));
    data(0);
    for (let n = 1; n <= 300; n++) {
      await seconds(1);
      data(n);
    }
    expect(times().slice(0, 9)).toEqual([0, 10, 30, 70, 130, 190, 250, 255, 260]);
    expect(bodies()[2]).toEqual({ clientData: 29 });
  });

  it('an answer that fails after a long time: the pause begins with the failure', async () => {
    const { control, data, open, times } = make();
    control.isAuto = false;
    data(1);
    await seconds(20);
    open[0].reject(offline());
    await seconds(20);
    expect(times()).toEqual([0, 30]);
  });

  it.each(['save_not_found', undefined])('there is no such save or route (%s): silent for good', async code => {
    const p = page();
    const { keeper, control, data, sent } = make();
    control.fails.push(code ? refused(code) : new BackendError('not-found', 'x', { status: 404 }));
    data(1);
    expect(p.listeners()).toEqual(['visibilitychange', 'pagehide']);
    await seconds(100);
    data(2);
    p.hide();
    await seconds(100);
    expect([sent.length, vi.getTimerCount()]).toEqual([1, 0]);
    expect(p.listeners()).toEqual([]);
    expect(keeper.get('clientData')).toBe(2);
  });

  it('405 is an engine without the route too', async () => {
    const { control, data, sent } = make();
    control.fails.push(refused(undefined, 405));
    data(1);
    await seconds(10);
    data(2);
    await seconds(100);
    expect(sent.length).toBe(1);
  });

  it.each([
    ['invalid_position', { clientData: 1 }], ['position_out_of_range', { clientData: 1 }],
    ['invalid_client_data', { position: { at: 1, n: 1 } }], ['client_data_too_large', { position: { at: 1, n: 1 } }],
  ])('%s: only that part is dropped, and the other goes at once', async (code, other) => {
    const { control, data, stand, bodies, times } = make();
    control.fails.push(refused(code));
    data(1);
    stand(1);
    await seconds(60);
    expect([bodies().slice(1), times()]).toEqual([[other], [0, 0]]);
    data(2);
    stand(2);
    await seconds(0);
    expect(bodies()[2]).toEqual({ position: { at: 1, n: 2 }, clientData: 2 });
  });

  it('a refusal that names no part: all of it is dropped, and the next change goes at its time', async () => {
    const { control, data, stand, bodies, times } = make();
    control.fails.push(refused(undefined));
    data(1);
    stand(1);
    await seconds(1);
    data(2);
    await seconds(60);
    expect([bodies().slice(1), times()]).toEqual([[{ clientData: 2 }], [0, 5]]);
  });

  it('a refusal that names a part which was not sent does not send the other again and again', async () => {
    const { control, data, sent } = make();
    control.fails.push(...Array(9).fill(refused('invalid_position')));
    data(1);
    await seconds(60);
    expect(sent.length).toBe(1);
  });

  it('a part that is refused each time does not make it send more often', async () => {
    const { control, stand, sent } = make();
    control.fails.push(...Array(20).fill(refused('invalid_position')));
    for (let n = 0; n < 30; n++) {
      stand(n);
      await seconds(1);
    }
    expect(sent.length).toBeLessThanOrEqual(7);
  });

  it('positionSaved: false where the server had the player: another tab moved them; not repeated until something happens', async () => {
    const { keeper, host, control, stand, answer, bodies } = make();
    control.isAuto = false;
    stand(1);
    await seconds(0);
    answer(0, { positionSaved: false });
    await seconds(60);
    expect([bodies().length, host.moved]).toEqual([1, 1]);
    keeper.look(); // the save was read, and the player is there
    await seconds(0);
    expect(bodies().length).toBe(2);
  });

  it('nor when the player has walked on by the answer: then it tells nothing about where they are', async () => {
    const { host, control, stand, answer } = make();
    control.isAuto = false;
    stand(1);
    await seconds(0);
    host.place = 2;
    answer(0, { positionSaved: false });
    await seconds(10);
    expect(host.moved).toBe(0);
  });

  it('but not when a call was under way then, or is by now', async () => {
    for (const [before, after] of [[1, 0], [0, 1]]) {
      const { host, control, stand, answer, bodies } = make();
      control.isAuto = false;
      host.waiting = before;
      stand(1);
      await seconds(0);
      host.waiting = after;
      answer(0, { positionSaved: false });
      await seconds(5);
      expect([bodies().length, host.moved]).toEqual([2, 0]);
    }
  });
});

describe('closing', () => {
  it('sends what is new, and is over: no listener, no timer, nothing more', async () => {
    const p = page();
    const { keeper, control, data, sent } = make();
    data(1);
    await seconds(1);
    data(2);
    control.isAuto = false;
    const over = keeper.close();
    expect(sent[1]).toMatchObject({ body: { clientData: 2 }, isLast: true });
    expect(p.listeners()).toEqual([]);
    data(3);
    p.hide();
    await seconds(3);
    await over;
    await seconds(60);
    expect([sent.length, vi.getTimerCount()]).toEqual([2, 0]);
  });

  it('is done when the server has it, at the latest after 3 seconds', async () => {
    for (const isAnswered of [true, false]) {
      const { keeper, control, data, answer } = make();
      control.isAuto = false;
      data(1);
      let isOver = false;
      void keeper.close()!.then(() => (isOver = true));
      await seconds(2.9);
      expect(isOver).toBe(false);
      if (isAnswered) answer(0);
      await seconds(isAnswered ? 0 : 0.1);
      expect(isOver).toBe(true);
    }
  });

  it('beside one on its way with the same: two requests, and no third to wait for', async () => {
    const { keeper, control, data, answer, bodies } = make();
    control.isAuto = false;
    data(1);
    await seconds(0);
    let isOver = false;
    void keeper.close()!.then(() => (isOver = true));
    answer(0);
    answer(1);
    await seconds(0);
    expect([bodies(), isOver]).toEqual([[{ clientData: 1 }, { clientData: 1 }], true]);
  });

  it('what is set while it waits goes too, once', async () => {
    const { keeper, control, data, answer, bodies } = make();
    control.isAuto = false;
    data(1);
    const over = keeper.close();
    data(2);
    answer(0);
    await seconds(0);
    expect(bodies()).toEqual([{ clientData: 1 }, { clientData: 2 }]);
    answer(1);
    await over;
    data(3);
    await seconds(60);
    expect([bodies().length, keeper.get('clientData'), vi.getTimerCount()]).toEqual([2, 3, 0]);
  });

  it('beside one on its way: the newest goes once more, but not when it is too late', async () => {
    for (const wait of [1, 4]) {
      const { keeper, control, data, answer, bodies } = make();
      control.isAuto = false;
      data(1);
      await seconds(0);
      data(2);
      const over = keeper.close();
      await seconds(wait);
      answer(1);
      answer(0);
      await seconds(3);
      await over;
      expect(bodies()).toEqual([1, 2, ...(wait < 3 ? [2] : [])].map(clientData => ({ clientData })));
    }
  });
});

it('the timer for another try does not keep a process alive; the one for the next save does', async () => {
  vi.useRealTimers();
  const timers: { hasRef: () => boolean }[] = [];
  const real = setTimeout;
  const spy = vi.spyOn(globalThis, 'setTimeout').mockImplementation(((run: () => void, ms: number) => {
    const timer = real(run, ms);
    timers.push(timer);
    return timer;
  }) as typeof setTimeout);
  const { keeper, control, data } = make();
  control.fails.push(offline());
  data(1);
  expect(timers[0].hasRef()).toBe(true);
  await new Promise(resolve => real(resolve, 20));
  expect(timers[1].hasRef()).toBe(false);
  spy.mockRestore();
  void keeper.close();
});

describe('client data as text', () => {
  const nested = (levels: number): unknown => (levels === 0 ? 1 : [nested(levels - 1)]);

  it('is up to 16,384 bytes in UTF-8, and 32 levels', () => {
    expect(clientText('é'.repeat(8191))).toHaveLength(8193);
    expect(() => clientText(`${'é'.repeat(8191)}a`)).toThrow(BackendError);
    expect(clientText(nested(32))).toHaveLength(65);
    expect(() => clientText(nested(33))).toThrow(BackendError);
    expect(() => clientText({ a: nested(32) })).toThrow(BackendError);
    expect(() => clientText(nested(5000))).toThrow(BackendError);
    expect([clientText(null), clientText('[[['), clientText({ a: undefined, b: new Date(0) })]).toEqual(['null', '"[[["', '{"b":"1970-01-01T00:00:00.000Z"}']);
  });

  it('is not half a character, which the server refuses; a backslash and whole ones are fine', () => {
    for (const value of ['Zoe\u{1F600}'.slice(0, 4), { a: ['\ude00'] }, { ['\ud83d']: 1 }, '\\\ud83d']) {
      expect(() => clientText(value)).toThrow(expect.objectContaining({ kind: 'precondition' }));
    }
    for (const value of ['Zoe\u{1F600}', '\\ud83d', '\\\\ud83d', '\n\\ud83d', { '\\ud83d': '"\\' }]) expect(JSON.parse(clientText(value))).toEqual(value);
  });

  it('is not what JSON cannot say', () => {
    const cycle: { self?: unknown } = {};
    cycle.self = cycle;
    for (const value of [undefined, () => 1, cycle, 1n, NaN, { air: NaN }, [[-Infinity]], Symbol('x')]) {
      expect(() => clientText(value)).toThrow(expect.objectContaining({ kind: 'precondition' }));
    }
  });
});
