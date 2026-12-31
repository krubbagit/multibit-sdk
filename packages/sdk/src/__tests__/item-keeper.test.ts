// When the data of items is sent, and what counts as saved. The host is a stand-in for the save and its server.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Inventory } from '../domain';
import { BackendError } from '../errors';
import { createItemKeeper, type RefusedItems } from '../item-keeper';
import { deferred, type Deferred } from '../testing/deferred';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
const seconds = (n: number) => vi.advanceTimersByTimeAsync(n * 1000);
const error = (status: number | undefined, code?: string) => new BackendError('rejected', 'no', { status, code });

function page() {
  const document = Object.assign(new EventTarget(), { visibilityState: 'hidden' });
  const window = new EventTarget();
  vi.stubGlobal('document', document);
  vi.stubGlobal('window', window);
  return () => {
    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('pagehide'));
  };
}

function make() {
  const start = Date.now();
  const open: Deferred<RefusedItems>[] = [];
  const sent: { items: Record<string, unknown>; bytes: number; isLast: boolean; at: number }[] = [];
  const control = { isAuto: true, answers: [] as (BackendError | RefusedItems)[], dropped: 0 };
  const keeper = createItemKeeper({
    send(body, isLast) {
      const items = Object.fromEntries(JSON.parse(body).items.map((i: any) => [i.inventoryGuid, i.clientData]));
      sent.push({ items, bytes: new TextEncoder().encode(body).length, isLast, at: Math.round((Date.now() - start) / 1000) });
      const answer = deferred<RefusedItems>();
      if (!control.isAuto) open.push(answer);
      else {
        const next = control.answers.shift() ?? { refused: [] };
        if (next instanceof BackendError) answer.reject(next);
        else answer.resolve(next);
      }
      return answer.promise;
    },
    dropped: () => void control.dropped++,
  });
  const set = (guid: string, value: unknown) => keeper.set(guid, JSON.stringify(value));
  const refuse = (inventoryGuid: string, code: string): RefusedItems => ({ refused: [{ inventoryGuid, code }] });
  return { keeper, control, open, sent, set, refuse, items: () => sent.map(s => s.items), times: () => sent.map(s => s.at), value: (guid: string) => keeper.get(guid)?.value };
}
const row = (inventoryGuid: string, quantity: number) => ({ inventoryGuid, quantity, status: 2 }) as Inventory;

describe('when it is sent', () => {
  it('what is set in one step goes together at once, then every 5 seconds the newest', async () => {
    const { set, items, times } = make();
    set('a', 1);
    set('b', { x: 'ë' });
    for (let n = 0; n < 12; n++) {
      set('a', n);
      await seconds(1);
    }
    await seconds(60);
    expect(items()).toEqual([{ a: 0, b: { x: 'ë' } }, { a: 4 }, { a: 9 }, { a: 11 }]);
    expect(times()).toEqual([0, 5, 10, 15]);
  });

  it('what is saved is not sent again; null is a value', async () => {
    const { set, items, value } = make();
    set('a', 1);
    await seconds(10);
    set('a', 1);
    await seconds(10);
    set('a', null);
    await seconds(10);
    expect([items(), value('a')]).toEqual([[{ a: 1 }, { a: null }], null]);
  });

  it('50 in one request, the others a second later', async () => {
    const { set, sent, times } = make();
    for (let n = 0; n < 120; n++) set(`i${n}`, n);
    await seconds(30);
    expect([sent.map(s => Object.keys(s.items).length), times()]).toEqual([[50, 50, 20], [0, 1, 2]]);
    expect(new Set(sent.flatMap(s => Object.keys(s.items))).size).toBe(120);
  });

  it('never over 32 KB, in bytes', async () => {
    const { set, sent } = make();
    for (let n = 0; n < 40; n++) set(`i${n}`, 'é'.repeat(1000));
    await seconds(30);
    expect(sent.every(s => s.bytes <= 32_768)).toBe(true);
    expect(sent.flatMap(s => Object.keys(s.items)).length).toBe(40);
  });

  it('one that changes all the time does not keep the others from being sent', async () => {
    const { set, sent } = make();
    for (let n = 0; n < 60; n++) {
      for (let i = 0; i < 60; i++) if (i < 50 || n === 0) set(`i${i}`, n);
      await seconds(1);
    }
    expect(sent.some(s => 'i59' in s.items)).toBe(true);
  });

  it('one request at a time', async () => {
    const { set, control, open, items } = make();
    control.isAuto = false;
    set('a', 1);
    await seconds(0);
    set('a', 2);
    await seconds(20);
    expect(items()).toEqual([{ a: 1 }]);
    open[0].resolve({});
    await seconds(0);
    expect(items()).toEqual([{ a: 1 }, { a: 2 }]);
  });
});

describe('when it does not work', () => {
  it('waits twice as long after each failure, up to a minute', async () => {
    const { set, control, times, value } = make();
    control.answers = [error(undefined), error(500), error(429), error(503), error(500), error(500)];
    set('a', 1);
    await seconds(300);
    expect([times(), value('a')]).toEqual([[0, 10, 30, 70, 130, 190, 250], 1]);
  });

  it('a busy item is sent again, the others are not', async () => {
    const { set, control, items, times, refuse } = make();
    control.answers = [refuse('a', 'client_data_not_saved')];
    set('a', 1);
    set('b', 1);
    await seconds(60);
    expect([items(), times(), control.dropped]).toEqual([[{ a: 1, b: 1 }, { a: 1 }], [0, 10], 0]);
  });

  it.each(['item_not_found', 'item_stacks', 'client_data_too_large', 'invalid_client_data', 'one_of_later'])('%s: the value is dropped, and only that one', async code => {
    const { set, control, items, value, refuse } = make();
    control.answers = [refuse('a', code)];
    set('a', 1);
    set('b', 1);
    await seconds(60);
    expect([items().length, value('a'), value('b'), control.dropped]).toEqual([1, undefined, 1, 1]);
  });

  it('a refusal of an older value leaves the newer one', async () => {
    const { set, control, open, items, value, refuse } = make();
    control.isAuto = false;
    set('a', 1);
    await seconds(0);
    set('a', 2);
    open[0].resolve(refuse('a', 'client_data_too_large'));
    await seconds(5);
    expect([value('a'), items()[1], control.dropped]).toEqual([2, { a: 2 }, 0]);
  });

  it('a request that is refused as a whole is not repeated', async () => {
    const { set, control, items, value } = make();
    control.answers = [error(400, 'invalid_items')];
    set('a', 1);
    await seconds(300);
    expect([items().length, value('a')]).toEqual([1, undefined]);
  });

  it.each([[404, undefined], [405, undefined], [400, 'save_not_found']])('%s %s: silence, and the page keeps what it set', async (status, code) => {
    const hide = page();
    const { keeper, set, control, items, value } = make();
    control.answers = [error(status, code)];
    set('a', 1);
    await seconds(10);
    set('b', 1);
    hide();
    await seconds(300);
    expect([items().length, value('a'), keeper.close()]).toEqual([1, 1, undefined]);
  });
});

describe('an item that is used up', () => {
  it('takes its value with it, also while that is on its way', async () => {
    const { keeper, set, control, open, items, value } = make();
    control.isAuto = false;
    set('a', 1);
    await seconds(0);
    keeper.look([row('a', 0)]);
    open[0].resolve({});
    await seconds(60);
    expect([value('a'), items().length]).toEqual([undefined, 1]);
    set('a', 2); // another with its id
    await seconds(0);
    expect([value('a'), items()[1]]).toEqual([2, { a: 2 }]);
  });

  it('one that moved is listed as gone first, and is not', () => {
    const { keeper, set, value } = make();
    set('a', 1);
    keeper.look([row('a', 0), row('a', 1)]);
    expect(value('a')).toBe(1);
  });
});

describe('page hide and closing', () => {
  it('both events of a page that is left: one request, which outlives it, also when the same was on its way', async () => {
    const hide = page();
    const { set, control, sent } = make();
    control.isAuto = false;
    set('a', 1);
    await seconds(0);
    hide();
    expect(sent.map(s => [s.items, s.isLast])).toEqual([[{ a: 1 }, false], [{ a: 1 }, true]]);
  });

  it('two that differ were on their way at once: the newest is sent again, once', async () => {
    const hide = page();
    const { set, control, open, items } = make();
    control.isAuto = false;
    set('a', 1);
    await seconds(0);
    set('a', 2);
    hide();
    open[1].resolve({});
    open[0].resolve({});
    await seconds(5);
    expect(items()).toEqual([{ a: 1 }, { a: 2 }, { a: 2 }]);
    open[2].resolve({});
    await seconds(60);
    expect(items().length).toBe(3);
  });

  it('closing sends all there is, waits for it, and then nothing more is taken', async () => {
    const { keeper, set, sent } = make();
    for (let n = 0; n < 120; n++) set(`i${n}`, n);
    const closed = vi.fn();
    void keeper.close()!.then(closed);
    await seconds(0);
    expect([sent.map(s => Object.keys(s.items).length), sent.every(s => s.isLast), closed.mock.calls.length]).toEqual([[50, 50, 20], true, 1]);
    set('i0', 'late');
    await seconds(60);
    expect([sent.length, vi.getTimerCount()]).toEqual([3, 0]);
  });

  it('closing with nothing to send waits for nothing', async () => {
    const { keeper, set } = make();
    set('a', 1);
    await seconds(0);
    expect(keeper.close()).toBeUndefined();
  });

  it('closing does not wait for a server that fails or does not answer, and sends nothing after that', async () => {
    const failing = make();
    failing.control.answers = [error(500)];
    failing.set('a', 1);
    const closed = vi.fn();
    void failing.keeper.close()!.then(closed);
    await seconds(0);
    expect([closed.mock.calls.length, failing.sent.length]).toEqual([1, 1]);

    const silent = make();
    silent.control.isAuto = false;
    for (let n = 0; n < 60; n++) silent.set(`i${n}`, n);
    void silent.keeper.close()!.then(closed);
    await seconds(2.9);
    expect(closed.mock.calls.length).toBe(1);
    await seconds(0.2);
    expect(closed.mock.calls.length).toBe(2);
    silent.open[0].resolve({});
    await seconds(60);
    expect(silent.sent.length).toBe(1);
  });
});
