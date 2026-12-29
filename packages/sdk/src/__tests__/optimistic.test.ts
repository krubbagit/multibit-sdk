import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSaves } from '../client';
import { generateContract } from '../contract/generate';
import type { GameContract } from '../contract/types';
import { EntityStatus, ProcessType, ResourceType, SpecType, WhichInventory, WorkflowType } from '../domain';
import type { GameConfig, Inventory, InventoryChange, Process, ResourceDef, StartProcessRequest } from '../domain';
import { BackendError, type BackendErrorKind } from '../errors';
import { L579, LOC, PLAYER, inv, proc, start579 } from '../rules/__tests__/helpers';
import type { Rollback, Save } from '../save';
import { findWorkflow, game579Raw, game579Scenes } from '../testing/config-fixtures';
import { deferred, settle, shownDuring } from '../testing/deferred';
import { FakeBackend, sampleState } from '../testing/fake-backend';

const T0 = 1_800_000_000_000;
const contract: GameContract = generateContract(game579Raw, game579Scenes);
const CRATE = 90001;

/** Lumber (a stack) and the Axe (a unique thing) can be moved, and there is a Crate with 5 units of space. */
function movable(config: GameConfig): void {
  const resourceOf = (level: number): ResourceDef => config.resources.find(r => r.levels.some(l => l.resourceLevelId === level))!;
  for (const level of [L579.lumber, L579.axe1]) resourceOf(level).meta = { canTx: 1 };
  resourceOf(L579.axe1).isUnique = true;
  config.resources.push({
    resourceId: CRATE,
    name: 'Crate',
    rscType: ResourceType.Chest,
    isUnique: true,
    levels: [{ resourceLevelId: CRATE, resourceId: CRATE, level: 1, cap: 5, rscType: ResourceType.Chest, isUnique: true, workflows: [], tags: [] }],
  });
}

const lumber = (inventoryGuid: string, parentInvGuid: string, quantity: number): Inventory =>
  inv({ inventoryGuid, resourceLevelId: L579.lumber, quantity, parentInvGuid });
const axe = (parentInvGuid: string): Inventory =>
  inv({ inventoryGuid: 'axe', resourceLevelId: L579.axe1, rscType: ResourceType.Gear, parentInvGuid });
const crate = inv({ inventoryGuid: 'crate', resourceLevelId: CRATE, rscType: ResourceType.Chest, parentInvGuid: LOC });
const no = (kind: BackendErrorKind, code?: string): BackendError => new BackendError(kind, `${code ?? kind}.`, { code, ...(kind === 'rejected' ? { status: 400 } : {}) });

/** A request on its way. The test says when the server acts on it and what comes back. */
interface Sent {
  readonly req: StartProcessRequest;
  /** The server does it, and the answer arrives. */
  ok(more?: Partial<Process>): void;
  /** The server does it, or not, and this arrives instead of the answer. */
  fail(error: BackendError, acted?: boolean): void;
  answer(p: Partial<Process>): void;
}

/** A server that moves things as the real one does: a stack goes onto the live one, or gets a new id. */
function server(extra: Inventory[] = [], options: { config?: (c: GameConfig) => void; optimistic?: boolean } = {}) {
  const start = start579();
  movable(start.config);
  options.config?.(start.config);
  const rows = new Map([...start.items, ...extra].map(i => [i.inventoryGuid, i]));
  const answered = new Map<string, Process>();
  let made = 0;

  const move = ({ targetInvGuid, destParentInvGuid: to, quantity }: StartProcessRequest): InventoryChange[] => {
    const row = rows.get(targetInvGuid)!;
    const put = (r: Inventory, by: number): InventoryChange => {
      const next = { ...r, quantity: r.quantity + by };
      if (next.quantity > 0) rows.set(r.inventoryGuid, next);
      else rows.delete(r.inventoryGuid);
      return { ...next, qtyChg: by };
    };
    if (row.resourceLevelId === L579.axe1) {
      rows.set('axe', { ...row, parentInvGuid: to });
      return [{ ...row, quantity: 0, qtyChg: -1 }, { ...row, parentInvGuid: to, qtyChg: 1 }];
    }
    const onto = [...rows.values()].find(r => r.parentInvGuid === to && r.resourceLevelId === row.resourceLevelId && r !== row);
    return [put(row, -quantity), put(onto ?? { ...row, inventoryGuid: `server-${++made}`, parentInvGuid: to, quantity: 0 }, quantity)];
  };
  const act = (req: StartProcessRequest): Process => {
    let p = answered.get(req.processGuid);
    if (!p) {
      const isMove = req.procType === ProcessType.IsTransfer;
      p = proc({ processGuid: req.processGuid, procType: req.procType, targetInvGuid: req.targetInvGuid, changes: isMove ? move(req) : [] });
      answered.set(req.processGuid, p);
    }
    return p;
  };

  const backend = new FakeBackend();
  backend.clockMs = T0;
  const sent: Sent[] = [];
  backend.handlers.startProcess = req => {
    const { promise, resolve, reject } = deferred<Process>();
    sent.push({
      req,
      ok: more => resolve({ ...act(req), ...more }),
      fail: (error, acted = false) => {
        if (acted) act(req);
        reject(error);
      },
      answer: p => resolve(proc({ processGuid: req.processGuid, ...p })),
    });
    return promise;
  };
  const atPlace = (i: Inventory | undefined): boolean =>
    !!i && i.inventoryGuid !== PLAYER && (i.parentInvGuid === LOC || (i.parentInvGuid !== PLAYER && !!i.parentInvGuid && atPlace(rows.get(i.parentInvGuid))));
  const processes: Process[] = [];
  const state = (id: number) =>
    sampleState({ gameStateId: id, gameConfigId: 579, inventory: [...rows.values()].filter(i => !atPlace(i)), processes: [...processes] });
  backend.handlers.getGameConfig = async () => start.config;
  backend.handlers.newGame = async () => state(42);
  backend.handlers.loadGame = async id => state(id);
  backend.handlers.inventoryForLocation = async () => [...rows.values()].filter(atPlace);
  const saves = createSaves(contract, backend, { resume: async () => false }, 'lazy', options.optimistic ?? true);
  return { backend, saves, rows, sent, processes, config: start.config };
}

type AnySave = Save<GameContract>;

async function open(...args: Parameters<typeof server>) {
  const s = server(...args);
  const save: AnySave = await s.saves.new();
  s.backend.calls.length = 0;
  const undone: Rollback[] = [];
  save.on('rollback', u => undone.push(u));
  return { ...s, save, undone, codes: () => undone.map(u => [u.call, u.subject, u.reason.code]) };
}

/** Where every piece of something is: id, quantity and whether it is pending, for floor, bag and crate. */
const where = (save: AnySave, key: string) => {
  const at = (items: ReturnType<AnySave['inventory']['list']>) =>
    items.filter(i => i.key === key).map(i => `${i.id}:${i.quantity}${i.pending ? '?' : ''}`);
  return { floor: at(save.inventory.list('place')), bag: at(save.inventory.list()), crate: at(save.inventory.contents('crate')) };
};
const total = (save: AnySave, key: string): number =>
  [...save.inventory.list('place'), ...save.inventory.list(), ...save.inventory.contents('crate')]
    .filter(i => i.key === key)
    .reduce((sum, i) => sum + i.quantity, 0);
const nowhere = { floor: [], bag: [], crate: [] };
const code = async (p: Promise<{ reason?: { code: string } }>): Promise<string | undefined> => (await p).reason?.code;
const kindOf = (p: Promise<unknown>): Promise<unknown> => p.then(() => 'resolved', (e: BackendError) => e.kind);

describe('optimistic: moves', () => {
  it('something worn is taken off by a move at once, and is on again when the move is refused', async () => {
    const { save, sent } = await open([{ ...axe(PLAYER), slotTagId: 9001 }]);
    const slot = (): unknown => save['store'].shown.row('axe')?.slotTagId;
    expect(slot()).toBe(9001);
    const call = save.drop('axe');
    expect([where(save, 'axe').floor, slot()]).toEqual([['axe:1?'], undefined]);
    sent[0].fail(no('rejected', 'write_forbidden'));
    await call;
    expect([where(save, 'axe').bag, slot()]).toEqual([['axe:1'], 9001]);
  });

  it('shows a move before any answer, and then without the mark', async () => {
    const { save, sent, undone } = await open([axe(LOC)]);
    const call = save.pickUp('axe');
    expect(where(save, 'axe')).toEqual({ ...nowhere, bag: ['axe:1?'] });
    expect(save.pending).toBe(1);
    sent[0].ok();
    expect(await call).toMatchObject({ status: 'awarded', changes: [{ key: 'axe', delta: 1 }] });
    expect(where(save, 'axe')).toEqual({ ...nowhere, bag: ['axe:1'] });
    expect(undone).toEqual([]);
  });

  it('without the option nothing is shown early, marked or taken back', async () => {
    const { save, sent, undone } = await open([axe(LOC), crate], { optimistic: false });
    const call = save.pickUp('axe');
    expect(where(save, 'axe')).toEqual({ ...nowhere, floor: ['axe:1'] });
    expect(await code(save.put('axe', 'crate'))).toBe('target_missing');
    sent[0].fail(no('rejected', 'SaveBusy'));
    expect(await code(call)).toBe('SaveBusy');
    await settle();
    expect([sent.length, undone]).toEqual([1, []]);
  });

  it('pick up an axe and put it in a chest; the second is refused', async () => {
    const { save, sent, rows, codes, backend } = await open([axe(LOC), crate]);
    const log: unknown[] = [];
    save.on('change', () => log.push(['change', where(save, 'axe'), save.pending]));
    save.on('rollback', () => log.push(['rollback', where(save, 'axe')]));
    const first = save.pickUp('axe');
    const second = save.put('axe', 'crate');
    expect(where(save, 'axe')).toEqual({ ...nowhere, crate: ['axe:1?'] });
    await settle();
    expect(sent).toHaveLength(1);
    sent[0].ok();
    expect((await first).status).toBe('awarded');
    expect(where(save, 'axe')).toEqual({ ...nowhere, crate: ['axe:1?'] });
    await settle();
    log.length = 0;

    rows.set('other', lumber('other', 'crate', 5)); // from another tab
    sent[1].answer({ status: EntityStatus.Failed, errCode: 'no_space', errMsg: 'Full.' });
    const seen = await shownDuring(second.then(() => log.push('settled')), () => where(save, 'axe'));
    expect(seen).toEqual([{ ...nowhere, crate: ['axe:1?'] }, { ...nowhere, bag: ['axe:1'] }]);
    const after = { ...nowhere, bag: ['axe:1'] };
    expect(log).toEqual([['rollback', after], ['change', after, 0], 'settled']);
    expect(await second).toMatchObject({ status: 'failed', reason: { code: 'no_space' } });
    expect(where(save, 'lumber').crate).toEqual(['other:5']);
    expect(codes()).toEqual([['put', 'axe', 'no_space']]);
    expect(backend.calls.filter(c => c === 'loadGame')).toHaveLength(1);
  });

  it('when the first is refused, what depends on it is taken back with it and never sent', async () => {
    const { save, sent, rows, codes } = await open([axe(LOC), lumber('floor', LOC, 2), crate]);
    const told: unknown[] = [];
    save.on('change', () => told.push([where(save, 'axe'), codes().length]));
    const calls = [save.pickUp('axe'), save.pickUp('floor'), save.put('axe', 'crate')];
    await settle();
    told.length = 0;
    rows.delete('axe'); // another tab took it
    sent[0].fail(no('rejected', 'item_not_found'));
    expect(await code(calls[0])).toBe('item_not_found');
    // The unrelated one goes on. The other is told at once, although the answer to the one before it is not there yet.
    expect(codes()).toEqual([['pickUp', 'axe', 'item_not_found'], ['put', 'axe', 'target_missing']]);
    expect(told).toEqual([[nowhere, 2]]);
    await settle();
    expect(sent).toHaveLength(2);
    sent[1].ok();
    expect((await calls[1]).status).toBe('awarded');
    expect(await code(calls[2])).toBe('target_missing');
    await settle();
    expect([sent.length, codes().length]).toEqual([2, 2]);
  });

  it('a thing is never in two places or in none, whenever one looks', async () => {
    const { save, sent } = await open([axe(LOC), lumber('floor', LOC, 3), crate]);
    const totals = new Set<string>();
    const look = (): string => `${total(save, 'axe')} ${total(save, 'lumber')}`;
    save.on('change', () => totals.add(look()));
    const calls = Promise.all([
      save.pickUp('floor', { quantity: 1 }),
      save.pickUp('axe'),
      save.put('axe', 'crate'),
      save.pickUp('floor'),
      save.take('axe'),
      save.drop('axe'),
    ]);
    totals.add(look());
    for (let i = 0; i < 6; i++) {
      if (i === 2) sent[i]?.fail(no('rejected'));
      else sent[i]?.ok();
      for (let tick = 0; tick < 60; tick++) {
        await undefined;
        totals.add(look());
      }
    }
    expect((await calls).map(r => r.status)).toContain('failed');
    expect([...totals]).toEqual(['1 3']);
  });

  it('answers in the order of the calls and repeats: each change is told once, and only when something is new', async () => {
    const { save, sent } = await open([axe(LOC), lumber('floor', LOC, 3)]);
    let told = 0;
    save.on('change', () => told++);
    const calls = [save.pickUp('axe'), save.run('axe.buy')];
    await settle();
    expect(told).toBe(1);
    sent[0].ok();
    await calls[0];
    await settle();
    expect(told).toBe(2);
    // Refused: the save is read again, and it is as it was.
    sent[1].fail(no('rejected'));
    await calls[1];
    await settle();
    expect(told).toBe(2);
  });

  describe('new ids', () => {
    it('a queued call that names a new stack is sent with the id of the server, and the old id still works', async () => {
      const { save, sent } = await open([lumber('floor', LOC, 3), crate]);
      const renamed: unknown[] = [];
      save.on('change', c => c.renamed && renamed.push([...c.renamed]));
      const first = save.pickUp('floor', { quantity: 2 });
      const [item] = save.inventory.list().filter(i => i.key === 'lumber');
      expect(where(save, 'lumber')).toEqual({ floor: ['floor:1?'], bag: [`${item.id}:2?`], crate: [] });
      const second = save.put(item, 'crate', { quantity: 1 });
      expect(sent).toHaveLength(1);
      sent[0].ok();
      await first;
      await settle();
      expect(sent[1].req).toMatchObject({ targetInvGuid: 'server-1', destParentInvGuid: 'crate', quantity: 1 });
      expect(renamed).toEqual([[[item.id, 'server-1']]]);
      sent[1].ok();
      await second;
      expect(where(save, 'lumber')).toEqual({ floor: ['floor:1'], bag: ['server-1:1'], crate: ['server-2:1'] });
      void save.put(item, 'crate');
      expect(sent[2].req).toMatchObject({ targetInvGuid: 'server-1', quantity: 1 });
      expect(where(save, 'lumber')).toEqual({ floor: ['floor:1'], bag: [], crate: ['server-2:2?'] });
      const ids = new Set(sent.flatMap(({ req }) => [req.targetInvGuid, req.destParentInvGuid]));
      expect(ids).not.toContain(item.id);
    });

    it('pick up, put away and take out one stack, with no answer yet', async () => {
      const { save, sent, undone } = await open([lumber('floor', LOC, 3), crate]);
      const only = (at: 'bag' | 'crate'): string => where(save, 'lumber')[at][0].split(':')[0];
      const renamed = new Map<string, string>();
      save.on('change', c => c.renamed?.forEach((real, temp) => renamed.set(temp, real)));
      const calls = [save.pickUp('floor'), save.put(only('bag'), 'crate'), save.take(only('crate'))];
      const last = only('bag');
      expect(where(save, 'lumber')).toEqual({ ...nowhere, bag: [`${last}:3?`] });
      for (let i = 0; i < 3; i++) {
        await settle();
        expect(total(save, 'lumber')).toBe(3);
        sent[i].ok();
      }
      expect((await Promise.all(calls)).map(r => r.status)).toEqual(['awarded', 'awarded', 'awarded']);
      expect(sent.map(s => s.req.targetInvGuid)).toEqual(['floor', 'server-1', 'server-2']);
      expect(where(save, 'lumber')).toEqual({ ...nowhere, bag: ['server-3:3'] });
      await settle();
      expect([...renamed]).toEqual([[last, 'server-3']]);
      expect(undone).toEqual([]);
    });

    it('the server puts it on a stack this page does not know', async () => {
      const { save, sent, rows } = await open([lumber('floor', LOC, 1), crate]);
      rows.set('unknown', lumber('unknown', PLAYER, 4));
      const call = save.pickUp('floor');
      const [item] = save.inventory.list().filter(i => i.key === 'lumber');
      sent[0].ok();
      await call;
      expect(where(save, 'lumber').bag).toEqual(['unknown:5']);
      void save.put(item, 'crate');
      expect(sent[1].req).toMatchObject({ targetInvGuid: 'unknown', quantity: 5 });
    });

    it('used up at once by what the pick-up set off: what was to follow is dropped', async () => {
      const { save, sent, codes } = await open([lumber('floor', LOC, 1), crate]);
      const call = save.pickUp('floor');
      const [item] = save.inventory.list().filter(i => i.key === 'lumber');
      const next = save.put(item, 'crate');
      const gone = lumber('server-1', PLAYER, 0);
      sent[0].answer({ changes: [{ ...lumber('floor', LOC, 0), qtyChg: -1 }, { ...gone, qtyChg: 0 }] });
      await call;
      expect(await code(next)).toBe('target_missing');
      expect([sent.length, codes().length, where(save, 'lumber')]).toEqual([1, 1, nowhere]);
    });

    it('contents, target and lock take the id a thing had', async () => {
      const usable = (c: GameConfig): void =>
        void Object.assign(findWorkflow(c, L579.wood, WorkflowType.Sell), { resourceLevelId: L579.lumber, workflowType: WorkflowType.Open, specs: [] });
      const { save, sent } = await open([lumber('floor', LOC, 1)], { config: usable });
      const first = save.pickUp('floor');
      const temp = save.inventory.list().find(i => i.key === 'lumber')!.id;
      const use = save.run('wood.sell', { target: temp });
      sent[0].ok();
      await first;
      await settle();
      expect(sent[1].req.targetInvGuid).toBe('server-1');
      expect(await code(save.run('wood.sell', { target: 'server-1' }))).toBe('in_progress');
      expect(await code(save.run('wood.sell', { target: temp }))).toBe('in_progress');
      sent[1].ok();
      expect((await use).status).toBe('awarded');
      expect(save.inventory.contents(temp)).toEqual([]);
    });
  });

  it('a call made while an answer is being completed leaves what is shown alone', async () => {
    const { save, sent, rows, undone, backend } = await open([lumber('floor', LOC, 3)]);
    const read = deferred<Inventory[]>();
    backend.handlers.inventoryForLocation = () => read.promise;
    const call = save.pickUp('floor', { quantity: 1 });
    // What it set off takes the player elsewhere, so the answer is shown when that place has been read.
    const there = inv({ inventoryGuid: 'overlook-guid', resourceLevelId: 30748, rscType: ResourceType.Location });
    sent[0].answer({
      changes: [{ ...lumber('server-1', PLAYER, 1), qtyChg: 1 }, { ...there, qtyChg: 1 }, { ...rows.get(PLAYER)!, parentInvGuid: 'overlook-guid' }],
    });
    await settle();
    void save.run('wood.buy');
    expect([save.place?.key, save.inventory.count('lumber'), undone]).toEqual(['startLocation', 1, []]);
    read.resolve([]);
    expect((await call).place?.key).toBe('overlook');
    expect([save.inventory.count('lumber'), undone]).toEqual([1, []]);
  });

  describe.each([true, false])('what the bag got, optimistic: %s', optimistic => {
    const take = async (...changes: InventoryChange[]) => {
      const { save, sent } = await open([axe('crate'), crate], { optimistic });
      const call = save.take('axe');
      sent[0].answer({ changes });
      const { status, changes: got } = await call;
      return [status, got.map(c => [c.key, c.delta]), where(save, 'axe').crate, save.inventory.count('axe')];
    };
    const left = { ...axe('crate'), quantity: 0, qtyChg: -1 };
    const landed = { ...axe(PLAYER), qtyChg: 1 };

    it('a unique thing is told once', async () => {
      expect(await take(left, landed)).toEqual(['awarded', [['axe', 1]], [], 1]);
    });

    it('also when another tab had taken it: the server then counts both sides on one row', async () => {
      expect(await take({ ...axe(PLAYER), qtyChg: 2 })).toEqual(['awarded', [['axe', 1]], [], 1]);
    });

    it('a second one that the first set off counts', async () => {
      expect(await take(left, landed, { ...landed, inventoryGuid: 'reward' })).toEqual(['awarded', [['axe', 2]], [], 2]);
    });

    it('so does more of a stack than was moved', async () => {
      const { save, sent } = await open([lumber('floor', LOC, 2), lumber('bag', PLAYER, 3)], { optimistic });
      const call = save.pickUp('floor');
      sent[0].answer({ changes: [{ ...lumber('floor', LOC, 0), qtyChg: -2 }, { ...lumber('bag', PLAYER, 9), qtyChg: 6 }] });
      expect((await call).changes).toMatchObject([{ key: 'lumber', delta: 6 }]);
    });
  });

  it('counts what is still on its way against the space in the bag and in a chest', async () => {
    const { save, sent } = await open([lumber('bag', PLAYER, 6), crate]);
    void save.put('bag', 'crate', { quantity: 3 });
    expect(await code(save.put('bag', 'crate', { quantity: 3 }))).toBe('no_space');
    void save.put('bag', 'crate', { quantity: 2 });
    await settle();
    expect(sent).toHaveLength(1);
    expect(where(save, 'lumber')).toMatchObject({ bag: ['bag:1?'], crate: [expect.stringMatching(/:5\?$/)] });
  });

  it('tells the same changes with and without the option, also when an answer is ambiguous', async () => {
    const results = [];
    for (const optimistic of [true, false]) {
      const { save, sent } = await open([lumber('floor', LOC, 2), lumber('bag', PLAYER, 3)], { optimistic });
      const call = save.pickUp('floor');
      // A workflow it set off took one: its row is copied onto the outer answer with the new quantity but the old amount.
      const inner = proc({ processGuid: 'inner', changes: [{ ...lumber('bag', PLAYER, 4), ord: 1, qtyChg: -1 }] });
      sent[0].answer({
        changes: [{ ...lumber('floor', LOC, 0), ord: 1, qtyChg: -2 }, { ...lumber('bag', PLAYER, 4), ord: 1, qtyChg: 2 }],
        modifiedProcesses: [inner],
      });
      results.push((await call).changes, save.inventory.count('lumber'));
    }
    expect(results.slice(0, 2)).toEqual([[{ key: 'lumber', name: 'Lumber', delta: 1 }], 4]);
    expect(results.slice(2)).toEqual(results.slice(0, 2));
  });

  it('a double tap on an instant action runs it once; a second move of the same thing has nothing left to move', async () => {
    const { save, sent, undone } = await open([axe(LOC)]);
    void save.run('wood.buy');
    expect(await code(save.run('wood.buy'))).toBe('in_progress');
    void save.pickUp('axe');
    expect(await code(save.pickUp('axe'))).toBe('target_missing');
    await settle();
    expect([sent.length, undone]).toEqual([1, []]);
  });

  it('refuses the 51st call at once', async () => {
    const { save, undone } = await open([lumber('bag', PLAYER, 60)]);
    const calls = Array.from({ length: 51 }, () => save.drop('bag', { quantity: 1 }));
    expect(await code(calls[50])).toBe('queue_full');
    expect([save.pending, save.inventory.count('lumber'), undone]).toEqual([50, 10, []]);
  });
});

describe('optimistic: what goes wrong', () => {
  it('a refusal whose re-read fails: the thing is back, it is told, and the next call reads', async () => {
    const { save, sent, backend, codes } = await open([axe(LOC)]);
    const load = backend.handlers.loadGame;
    backend.handlers.loadGame = async () => {
      throw no('unreachable');
    };
    const call = save.pickUp('axe');
    sent[0].fail(no('rejected', 'write_forbidden'));
    expect(await code(call)).toBe('write_forbidden');
    expect([where(save, 'axe').floor, codes()]).toEqual([['axe:1'], [['pickUp', 'axe', 'write_forbidden']]]);
    backend.handlers.loadGame = load;
    backend.calls.length = 0;
    void save.pickUp('axe');
    await settle();
    expect(backend.calls).toEqual(['loadGame', 'inventoryForLocation', 'startProcess']);
  });

  describe('a call that could not be checked, because the save had to be read again', () => {
    /** The last refusal could not be followed by a read, so the next call makes it. */
    async function behind(...extra: Inventory[]) {
      const w = await open(extra);
      const load = w.backend.handlers.loadGame;
      w.backend.handlers.loadGame = async () => {
        throw no('unreachable');
      };
      const refused = w.save.run('axe.buy');
      w.sent[0].fail(no('rejected'));
      await refused;
      w.backend.handlers.loadGame = load;
      w.undone.length = 0;
      return w;
    }

    it('and then fails was never shown, so there is no rollback', async () => {
      const { save, sent, undone } = await behind();
      const call = save.pickUp('axe');
      expect(where(save, 'axe')).toEqual(nowhere);
      expect(await code(call)).toBe('target_missing');
      await settle();
      expect([sent.length, undone]).toEqual([1, []]);
    });

    it('is told when it was shown after that read', async () => {
      const { save, sent, rows, codes } = await behind();
      rows.set('axe', axe(LOC)); // another tab dropped it
      const first = save.run('wood.buy');
      const call = save.pickUp('axe');
      await settle();
      expect(where(save, 'axe').bag).toEqual(['axe:1?']);
      sent[1].ok();
      await first;
      await settle();
      sent[2].fail(no('rejected'));
      expect(await code(call)).toBe('rejected');
      expect(codes()).toEqual([['pickUp', 'axe', 'rejected']]);
    });

    it('is told when it passed the check on what was known', async () => {
      const { save, rows, codes } = await behind(axe(LOC));
      const call = save.pickUp('axe');
      expect(where(save, 'axe').bag).toEqual(['axe:1?']);
      rows.delete('axe');
      expect(await code(call)).toBe('target_missing');
      expect(codes()).toEqual([['pickUp', 'axe', 'target_missing']]);
    });
  });

  it.each<[string, Partial<Process>, string]>([
    ['the server did nothing', { quantity: 0 }, 'nothing_done'],
    ['a Failed answer', { status: EntityStatus.Failed, errMsg: 'No.' }, 'rejected'],
    ['a Cancelled answer', { status: EntityStatus.Cancelled }, 'cancelled'],
  ])('%s: the save is read again, then it is told', async (_, answer, reason) => {
    const { save, sent, backend, codes } = await open();
    const call = save.run('wood.buy');
    sent[0].answer(answer);
    expect(await code(call)).toBe(reason);
    expect(codes()).toEqual([['run', 'wood.buy', reason]]);
    expect(backend.calls).toEqual(['startProcess', 'loadGame', 'inventoryForLocation']);
  });

  it('signed out: throws at once, and what waits is not sent', async () => {
    const { save, sent, codes } = await open([axe(LOC), lumber('floor', LOC, 1)]);
    let told = 0;
    const calls = [save.pickUp('axe'), save.pickUp('floor'), save.run('wood.buy')];
    const turns = [kindOf(save.catchUp()), kindOf(save.foeTurn())];
    await settle();
    save.on('change', () => told++);
    sent[0].fail(no('auth'));
    expect(await kindOf(calls[0])).toBe('auth');
    expect(await Promise.all(calls.slice(1).map(code))).toEqual(['not_sent', 'not_sent']);
    expect(await Promise.all(turns)).toEqual(['unreachable', 'unreachable']);
    expect(codes()).toEqual([['pickUp', 'axe', 'auth'], ['pickUp', 'floor', 'not_sent'], ['run', 'wood.buy', 'not_sent']]);
    expect([sent.length, where(save, 'axe').floor, where(save, 'lumber').floor]).toEqual([1, ['axe:1'], ['floor:1']]);
    await settle();
    expect(told).toBe(1);
  });

  it('another save is opened: nothing that waits is sent, and each is told', async () => {
    const { save, saves, sent, codes } = await open([axe(LOC), lumber('floor', LOC, 1)]);
    const calls = [save.pickUp('axe'), save.pickUp('floor'), save.run('wood.buy'), save.run('axe.buy')];
    await saves.new();
    sent[0].ok();
    expect((await calls[0]).status).toBe('awarded');
    expect(await Promise.all(calls.slice(1).map(kindOf))).toEqual(['precondition', 'precondition', 'precondition']);
    expect([sent.length, codes().map(c => c[2])]).toEqual([1, ['precondition', 'precondition', 'precondition']]);
  });

  it('a promise that nobody holds does not become an unhandled rejection; a mistake in the call does', async () => {
    const unhandled: BackendError[] = [];
    const listener = (e: unknown): void => void unhandled.push(e as BackendError);
    const others = process.listeners('unhandledRejection');
    process.removeAllListeners('unhandledRejection').on('unhandledRejection', listener);
    try {
      const { save, sent } = await open([axe(LOC)]);
      void save.pickUp('axe');
      void save.travel('toOverlook.travel');
      sent[0].fail(no('auth'));
      await settle();
      expect(unhandled).toEqual([]);
      void save.pickUp('axe', { quantity: 0 });
      void save.run('nope' as never);
      await settle();
      expect(unhandled.map(e => e.kind)).toEqual(['precondition', 'precondition']);
    } finally {
      process.removeAllListeners('unhandledRejection');
      for (const other of others) process.on('unhandledRejection', other);
    }
  });

  it('a pick-up made during a trip is taken back on arrival', async () => {
    const { save, sent, rows, codes } = await open([axe(LOC)]);
    const trip = save.travel('toOverlook.travel');
    const late = save.pickUp('axe');
    expect(where(save, 'axe').bag).toEqual(['axe:1?']);
    const there = inv({ inventoryGuid: 'overlook-guid', resourceLevelId: 30748, rscType: ResourceType.Location });
    const states: unknown[] = [];
    save.on('change', () => states.push([save.place?.key, where(save, 'axe').bag, codes().length]));
    sent[0].answer({ changes: [{ ...there, qtyChg: 1 }, { ...rows.get(PLAYER)!, parentInvGuid: 'overlook-guid' }] });
    expect((await trip).place?.key).toBe('overlook');
    expect(await code(late)).toBe('target_missing');
    await settle();
    expect(states.slice(-1)).toEqual([['overlook', [], 1]]);
    expect([sent.length, codes()]).toEqual([1, [['pickUp', 'axe', 'target_missing']]]);
  });
});

describe.each([true, false])('what is meant for the place the player was at (optimistic: %s)', optimistic => {
  const there = inv({ inventoryGuid: 'overlook-guid', resourceLevelId: 30748, rscType: ResourceType.Location });
  const stone = (parentInvGuid: string): Inventory => inv({ inventoryGuid: `stone-${parentInvGuid}`, resourceLevelId: L579.stone, parentInvGuid });
  const making = (workflowType: WorkflowType, atPlace: boolean) => (config: GameConfig): void => {
    const input = { workflowSpecId: 1, specType: SpecType.InputResource, resourceLevelId: L579.stone, quantity: 1, isConsumed: false, whichInv: WhichInventory.Location, chance: 100 };
    Object.assign(findWorkflow(config, L579.sawmill, WorkflowType.Build), { workflowType, specs: atPlace ? [input] : [] });
  };
  /** On the way to a place that has a stone too. The trip is sent and not answered. */
  const leaving = async (config?: (c: GameConfig) => void) => {
    const w = await open([axe(PLAYER)], { config, optimistic });
    const trip = w.save.travel('toOverlook.travel');
    const arrive = async (): Promise<void> => {
      w.backend.handlers.inventoryForLocation = async () => [stone('overlook-guid')];
      w.sent[0].answer({ changes: [{ ...there, qtyChg: 1 }, { ...w.rows.get(PLAYER)!, parentInvGuid: 'overlook-guid' }] });
      expect((await trip).place?.key).toBe('overlook');
    };
    return { ...w, arrive };
  };

  it('a drop is refused after an arrival, and the thing is back in the bag', async () => {
    const { save, sent, arrive, codes } = await leaving();
    const drop = save.drop('axe');
    expect(where(save, 'axe')).toEqual({ ...nowhere, ...(optimistic ? { floor: ['axe:1?'] } : { bag: ['axe:1'] }) });
    await arrive();
    expect(await code(drop)).toBe('place_changed');
    expect([sent.length, where(save, 'axe')]).toEqual([1, { ...nowhere, bag: ['axe:1'] }]);
    expect(codes()).toEqual(optimistic ? [['drop', 'axe', 'place_changed']] : []);
  });

  it.each<[string, WorkflowType, boolean, string | undefined]>([
    ['a build', WorkflowType.Build, false, 'place_changed'],
    ['something to learn with a thing that lies there', WorkflowType.Learn, true, 'place_changed'],
    ['research with a thing that lies there', WorkflowType.Research, true, 'place_changed'],
    ['something to learn that needs nothing there', WorkflowType.Learn, false, undefined],
  ])('%s', async (_, type, atPlace, reason) => {
    const { save, sent, arrive } = await leaving(making(type, atPlace));
    const run = save.run('sawmill.build');
    await arrive();
    await settle();
    expect(sent).toHaveLength(reason ? 1 : 2);
    sent[1]?.ok();
    expect(await code(run)).toBe(reason);
  });

  it('a call made while the save has to be read again takes the place it finds then', async () => {
    const { save, sent, rows, backend } = await open([axe(PLAYER)], { optimistic });
    const load = backend.handlers.loadGame;
    backend.handlers.loadGame = async () => {
      throw no('unreachable');
    };
    const refused = save.run('wood.buy');
    sent[0].fail(no('rejected'));
    await refused;
    backend.handlers.loadGame = load;
    rows.set('overlook-guid', there); // another tab went there
    rows.set(PLAYER, { ...rows.get(PLAYER)!, parentInvGuid: 'overlook-guid' });
    const drop = save.drop('axe');
    await settle();
    expect(sent[1].req).toMatchObject({ targetInvGuid: 'axe', destParentInvGuid: 'overlook-guid' });
    sent[1].ok();
    expect((await drop).status).toBe('awarded');
  });
});

describe('optimistic: a call that does not get through', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => void vi.useRealTimers());
  const wait = async (ms = 0): Promise<void> => void (await vi.advanceTimersByTimeAsync(ms));
  const offline = (): BackendError => no('unreachable');
  const reads = (b: FakeBackend): number => b.calls.filter(c => c === 'loadGame').length;

  it('is sent again after 1, 2, 4, 8 and 16 seconds, always the same, and shown all the while', async () => {
    const { save, sent, backend, undone } = await open([axe(LOC)]);
    const call = save.pickUp('axe');
    for (const [i, pause] of [1000, 2000, 4000, 8000, 16_000].entries()) {
      sent[i].fail(offline());
      await wait(pause - 1);
      expect(sent).toHaveLength(i + 1);
      await wait(1);
      expect(sent).toHaveLength(i + 2);
      expect(where(save, 'axe').bag).toEqual(['axe:1?']);
    }
    expect(reads(backend)).toBe(0);
    sent[5].ok();
    expect((await call).status).toBe('awarded');
    expect(new Set(sent.map(s => JSON.stringify(s.req))).size).toBe(1);
    expect([where(save, 'axe').bag, undone]).toEqual([['axe:1'], []]);
  });

  it('offline for good: one call throws, the rest are not sent, and each is told once', async () => {
    const { save, sent, backend, codes } = await open([axe(LOC), lumber('floor', LOC, 1)]);
    const calls = [save.pickUp('axe'), save.pickUp('floor'), save.run('wood.buy')];
    backend.handlers.loadGame = async () => {
      throw offline();
    };
    for (let i = 0; i < 6; i++) {
      sent[i].fail(offline());
      await wait(16_000);
    }
    expect(await kindOf(calls[0])).toBe('unreachable');
    expect(await Promise.all(calls.slice(1).map(code))).toEqual(['not_sent', 'not_sent']);
    expect(codes().map(c => c[2])).toEqual(['unconfirmed', 'not_sent', 'not_sent']);
    expect([sent.length, save.pending, where(save, 'axe').floor, where(save, 'lumber').floor]).toEqual([6, 0, ['axe:1'], ['floor:1']]);
  });

  it('a busy save is asked again; it did nothing, so there is nothing to look for', async () => {
    const { save, sent, backend, rows, codes } = await open([axe(LOC)]);
    const call = save.pickUp('axe');
    sent[0].fail(no('rejected', 'SaveBusy'));
    await wait(1000);
    rows.delete('axe'); // another tab took it
    sent[1].fail(no('rejected', 'item_not_found'));
    expect(await code(call)).toBe('item_not_found');
    expect([sent.length, reads(backend), codes().length, where(save, 'axe')]).toEqual([2, 1, 1, nowhere]);
  });

  it.each<BackendErrorKind>(['auth', 'not-found', 'precondition'])('%s is not repeated', async kind => {
    const { save, sent, codes } = await open([axe(LOC), lumber('floor', LOC, 1)]);
    const calls = [save.pickUp('axe'), save.pickUp('floor')];
    sent[0].fail(no(kind));
    expect(await kindOf(calls[0])).toBe(kind);
    await wait(60_000);
    // Signed out, the next would fail too. Otherwise it goes on.
    expect([sent.length, codes().length]).toEqual(kind === 'auth' ? [1, 2] : [2, 1]);
  });

  it('another save is opened during a pause: nothing is sent any more', async () => {
    const { save, saves, sent, codes } = await open([axe(LOC), lumber('floor', LOC, 1)]);
    const calls = [save.pickUp('axe'), save.pickUp('floor')].map(kindOf);
    sent[0].fail(offline());
    await wait(10);
    await saves.new();
    await wait(60_000);
    expect(await Promise.all(calls)).toEqual(['precondition', 'precondition']);
    expect([sent.length, codes().length]).toEqual([1, 2]);
  });

  describe('a move that happened, although its answer was lost', () => {
    it.each<[string, (s: Sent) => void]>([
      ['a refusal', s => s.answer({ status: EntityStatus.Failed, errCode: 'item_not_found' })],
      ['a rejected request', s => s.fail(no('rejected'))],
      ['a server error', s => s.fail(no('server'))],
    ])('is found when its repeat ends in %s', async (_, end) => {
      const { save, sent, backend, undone } = await open([lumber('floor', LOC, 3), crate]);
      const renamed: unknown[] = [];
      save.on('change', c => c.renamed && renamed.push([...c.renamed.values()]));
      const call = save.pickUp('floor', { quantity: 2 });
      const [item] = save.inventory.list().filter(i => i.key === 'lumber');
      const next = save.put(item, 'crate');
      sent[0].fail(offline(), true);
      await wait(1000);
      expect(reads(backend)).toBe(0); // it may still be on its way: only an answer tells
      end(sent[1]);
      expect(await call).toMatchObject({ status: 'awarded', quantity: 2, changes: [{ key: 'lumber', delta: 2 }] });
      expect(reads(backend)).toBe(1);
      await wait();
      expect(sent[2].req).toMatchObject({ targetInvGuid: 'server-1', quantity: 2 });
      sent[2].ok();
      expect((await next).status).toBe('awarded');
      expect([where(save, 'lumber'), undone]).toEqual([{ floor: ['floor:1'], bag: [], crate: ['server-2:2'] }, []]);
      await wait();
      expect(renamed).toEqual([['server-2']]);
    });

    it.each<[string, Inventory, (save: AnySave) => Promise<unknown>, number]>([
      ['drop', axe(PLAYER), save => save.drop('axe'), -1],
      ['put', axe(PLAYER), save => save.put('axe', 'crate'), -1],
      ['take', axe('crate'), save => save.take('axe'), 1],
    ])('%s: tells what the bag got or lost', async (_, row, move, delta) => {
      const { save, sent } = await open([row, crate]);
      const call = move(save);
      sent[0].fail(offline(), true);
      await wait(1000);
      sent[1].fail(no('server'));
      expect(await call).toMatchObject({ status: 'awarded', changes: [{ key: 'axe', delta }] });
    });

    it('and one that did not is sent again after a server error, and refused after a refusal', async () => {
      const { save, sent, codes, backend } = await open([axe(LOC)]);
      const call = save.pickUp('axe');
      sent[0].fail(offline());
      await wait(1000);
      sent[1].fail(no('server'));
      await wait(2000);
      expect(sent).toHaveLength(3);
      sent[2].fail(no('rejected'));
      expect(await code(call)).toBe('rejected');
      expect([where(save, 'axe').floor, codes().length, reads(backend)]).toEqual([['axe:1'], 1, 2]);
    });

    it('is not taken for one when the player is somewhere else by then', async () => {
      const { save, sent, rows, codes } = await open([axe(LOC)]);
      const call = save.pickUp('axe');
      sent[0].fail(offline());
      await wait(1000);
      rows.delete(LOC);
      rows.delete('axe');
      rows.set('elsewhere', inv({ inventoryGuid: 'elsewhere', resourceLevelId: 30748, rscType: ResourceType.Location }));
      rows.set(PLAYER, { ...rows.get(PLAYER)!, parentInvGuid: 'elsewhere' });
      sent[1].fail(no('rejected'));
      expect(await code(call)).toBe('rejected');
      expect(codes()).toHaveLength(1);
    });
  });

  describe.each([true, false])('a 400 without a code, optimistic: %s', optimistic => {
    const unreadable = (b: FakeBackend): void => void (b.handlers.loadGame = () => Promise.reject(offline()));

    it('on a move that happened: its result, after one read and no repeat', async () => {
      const { save, sent, backend, undone } = await open([lumber('floor', LOC, 3)], { optimistic });
      const call = save.pickUp('floor', { quantity: 2 });
      sent[0].fail(no('rejected'), true);
      expect(await call).toMatchObject({ status: 'awarded', quantity: 2, changes: [{ key: 'lumber', delta: 2 }] });
      await wait(60_000);
      expect([sent.length, reads(backend), undone]).toEqual([1, 1, []]);
      expect(where(save, 'lumber')).toEqual({ floor: ['floor:1'], bag: ['server-1:2'], crate: [] });
    });

    it('on a move that did not happen: failed with the reason of the server', async () => {
      const { save, sent, backend, codes } = await open([axe(LOC)], { optimistic });
      const call = save.pickUp('axe');
      sent[0].fail(no('rejected'));
      expect(await call).toMatchObject({ status: 'failed', reason: { code: 'rejected', message: 'rejected.' } });
      await wait(60_000);
      expect([sent.length, reads(backend), where(save, 'axe').floor]).toEqual([1, 1, ['axe:1']]);
      expect(codes()).toEqual(optimistic ? [['pickUp', 'axe', 'rejected']] : []);
    });

    it('on a move, and the save cannot be read: throws as unconfirmed', async () => {
      const { save, sent, backend, codes } = await open([axe(LOC)], { optimistic });
      const call = save.pickUp('axe');
      unreadable(backend);
      sent[0].fail(no('rejected'), true);
      await expect(call).rejects.toMatchObject({ kind: 'unreachable', code: 'unconfirmed' });
      expect([sent.length, codes()]).toEqual([1, optimistic ? [['pickUp', 'axe', 'unconfirmed']] : []]);
    });

    it.each<[string, (save: AnySave) => Promise<{ reason?: { code: string } }>, string | undefined]>([
      ['with a code, on a move', save => save.pickUp('axe'), 'write_forbidden'],
      ['on a run', save => save.run('wood.buy'), undefined],
    ])('but %s it is a refusal, whatever the save tells', async (_, make, given) => {
      const { save, sent, backend } = await open([axe(LOC)], { optimistic });
      const call = make(save);
      unreadable(backend);
      sent[0].fail(no('rejected', given), true);
      expect(await code(call)).toBe(given ?? 'rejected');
      expect([sent.length, reads(backend)]).toEqual([1, optimistic ? 1 : 0]);
    });
  });

  describe('a run', () => {
    it('that is repeated reads the save again, because the answer can lack rows', async () => {
      const { save, sent, backend, rows, undone } = await open();
      const call = save.run('wood.buy');
      sent[0].fail(offline());
      await wait(1000);
      expect(sent[1].req).toEqual(sent[0].req);
      const gold = [...rows.values()].find(r => r.resourceLevelId === L579.gold)!;
      rows.set(gold.inventoryGuid, { ...gold, quantity: 25 });
      sent[1].ok();
      expect((await call).status).toBe('awarded');
      expect([save.inventory.count('gold'), reads(backend), undone]).toEqual([25, 1, []]);
    });

    it('a repeated trip that is answered without rows still tells the place', async () => {
      const { save, sent, rows, undone } = await open();
      const trip = save.travel('toOverlook.travel');
      sent[0].fail(offline());
      await wait(1000);
      rows.set('overlook-guid', inv({ inventoryGuid: 'overlook-guid', resourceLevelId: 30748, rscType: ResourceType.Location }));
      rows.set(PLAYER, { ...rows.get(PLAYER)!, parentInvGuid: 'overlook-guid' });
      sent[1].ok();
      expect(await trip).toMatchObject({ status: 'awarded', place: { key: 'overlook' } });
      expect([save.place?.key, undone]).toEqual(['overlook', []]);
    });

    it('that takes time and is refused on its repeat is found among the processes', async () => {
      const { save, sent, processes, undone } = await open();
      const call = save.run('wood.buy');
      sent[0].fail(offline());
      await wait(1000);
      const { processGuid, workflowGuid } = sent[0].req;
      processes.push(proc({ processGuid, workflowGuid, status: EntityStatus.Active, createdOnMs: T0 }));
      sent[1].fail(no('rejected', 'cooldown'));
      expect(await call).toMatchObject({ status: 'active', processId: processGuid });
      expect([save.processes.map(p => p.id), undone]).toEqual([[processGuid], []]);
    });
  });

  describe('when it cannot be known whether it happened', () => {
    const unknown = { code: 'unconfirmed', message: expect.stringContaining('not known') };
    const unreadable = (b: FakeBackend): void => {
      b.handlers.loadGame = async () => {
        throw offline();
      };
    };
    const timed = (config: GameConfig): void => void Object.assign(findWorkflow(config, L579.wood, WorkflowType.Buy), { durationSecs: 10 });

    it.each<[string, (save: AnySave) => Promise<unknown>, (s: Sent) => void]>([
      ['a move', save => save.pickUp('axe'), s => s.answer({ status: EntityStatus.Failed, errCode: 'item_not_found' })],
      ['a rejected move', save => save.pickUp('axe'), s => s.fail(no('rejected'))],
      ['a run', save => save.run('wood.buy'), s => s.fail(no('rejected', 'cooldown'))],
    ])('%s is refused on its repeat and the save cannot be read: throws, and is told as unconfirmed', async (_, make, refuse) => {
      const { save, sent, backend, undone } = await open([axe(LOC)]);
      const call = kindOf(make(save));
      sent[0].fail(offline(), true);
      await wait(1000);
      unreadable(backend);
      refuse(sent[1]);
      expect(await call).toBe('unreachable');
      expect(undone).toMatchObject([{ reason: unknown }]);
      expect([save.pending, where(save, 'axe').bag]).toEqual([0, []]);
    });

    it.each(['in the pause', 'while the repeat is on its way'])('another save is opened %s: precondition, and unconfirmed', async when => {
      const { save, saves, sent, undone } = await open([axe(LOC)]);
      const call = kindOf(save.pickUp('axe'));
      sent[0].fail(offline(), true);
      await wait(when === 'in the pause' ? 10 : 1000);
      await saves.new();
      await wait(1000);
      sent[1]?.fail(no('rejected'));
      expect(await call).toBe('precondition');
      expect(undone).toMatchObject([{ reason: unknown }]);
    });

    it('an instant run that is refused on its repeat, and is not among the processes, is failed as unconfirmed', async () => {
      const { save, sent, undone } = await open();
      const call = save.run('wood.buy');
      sent[0].fail(offline());
      await wait(1000);
      sent[1].fail(no('rejected', 'cooldown'));
      expect(await call).toMatchObject({ status: 'failed', reason: unknown });
      expect(undone).toEqual([{ call: 'run', subject: 'wood.buy', reason: unknown }]);
    });

    it('one that takes time would be among them, so it keeps the reason of the server', async () => {
      const { save, sent, codes } = await open([], { config: timed });
      const call = save.run('wood.buy');
      sent[0].fail(offline());
      await wait(1000);
      sent[1].fail(no('rejected', 'cooldown'));
      expect(await code(call)).toBe('cooldown');
      expect(codes()).toEqual([['run', 'wood.buy', 'cooldown']]);
    });

    it.each<[string, (s: Sent) => void, string]>([
      ['signed out', s => s.fail(no('auth')), 'auth'],
      ['the save stays busy', s => s.fail(no('rejected', 'SaveBusy')), 'rejected'],
      ['no answer to any', s => s.fail(offline()), 'unreachable'],
    ])('after a lost answer, %s: throws that, and is told as unconfirmed', async (_, end, kind) => {
      const { save, sent, undone } = await open([axe(LOC)]);
      const call = kindOf(save.pickUp('axe'));
      sent[0].fail(offline());
      for (let i = 1; i < 6; i++) {
        await wait(16_000);
        if (sent[i]) end(sent[i]);
      }
      expect(await call).toBe(kind);
      expect(undone).toMatchObject([{ reason: unknown }]);
      expect(where(save, 'axe').floor).toEqual(['axe:1']);
    });
  });

  describe('a repeat of a start whose answer the server has forgotten', () => {
    const repeat = async (stored: Partial<Process>, options: Parameters<typeof open>[1] = {}) => {
      const w = await open([], options);
      const call = w.save.run('wood.buy');
      w.sent[0].fail(offline());
      await wait(1000);
      const { processGuid, workflowGuid } = w.sent[0].req;
      const row = proc({ processGuid, workflowGuid, createdOnMs: T0, ...stored });
      w.processes.push(row);
      w.sent[1].answer({ ...row, replayed: true });
      return { ...w, result: await call };
    };

    it('an instant one has happened, and it is not known what it brought', async () => {
      const { result, backend, undone } = await repeat({});
      expect(result).toMatchObject({ status: 'awarded', changes: [], stats: [], finished: [], changesUnknown: true });
      expect([reads(backend), undone]).toEqual([1, []]);
    });

    it('one that takes time is still running, or over by now', async () => {
      const timed = { config: (c: GameConfig): void => void Object.assign(findWorkflow(c, L579.wood, WorkflowType.Buy), { durationSecs: 10 }) };
      const { result, save, undone } = await repeat({ status: EntityStatus.Active }, timed);
      expect(result).toMatchObject({ status: 'active', changesUnknown: true });
      expect([save.processes.length, undone]).toEqual([1, []]);
      expect((await repeat({}, timed)).result).toMatchObject({ status: 'awarded', changesUnknown: true });
    });

    it('one that did nothing stays that', async () => {
      const { result, codes } = await repeat({ quantity: 0 });
      expect(result).toMatchObject({ status: 'failed', reason: { code: 'nothing_done' } });
      expect(codes()).toEqual([['run', 'wood.buy', 'nothing_done']]);
    });

    it('one that failed is told as that, not as unconfirmed', async () => {
      const { save, sent, codes } = await open();
      const call = save.run('wood.buy');
      sent[0].fail(offline());
      await wait(1000);
      sent[1].fail(no('rejected', 'process_failed'));
      expect((await call).reason).toEqual({ code: 'process_failed', message: 'This was started and went wrong. See what you have now.' });
      expect(codes()).toEqual([['run', 'wood.buy', 'process_failed']]);
    });
  });

  it('a repeat that the server took and did nothing for has not happened, although its process is there', async () => {
    const { save, sent, processes, codes } = await open();
    const call = save.run('wood.buy');
    sent[0].fail(offline());
    await wait(1000);
    const { processGuid, workflowGuid } = sent[0].req;
    processes.push(proc({ processGuid, workflowGuid, quantity: 0 }));
    sent[1].answer({ quantity: 0, workflowGuid });
    expect(await code(call)).toBe('nothing_done');
    expect(codes()).toHaveLength(1);
  });

  it('a save that cannot be read before a call is asked for again, and given up like a call', async () => {
    const { save, sent, backend, codes } = await open([axe(LOC), lumber('floor', LOC, 1)]);
    const load = backend.handlers.loadGame;
    backend.handlers.loadGame = async () => {
      throw offline();
    };
    const refused = save.pickUp('axe');
    sent[0].fail(no('rejected', 'write_forbidden'));
    await refused;
    backend.calls.length = 0;
    const calls = [save.pickUp('axe'), save.pickUp('floor')];
    await wait(3000);
    expect(reads(backend)).toBe(3);
    backend.handlers.loadGame = load;
    await wait(4000);
    sent[1].ok();
    expect((await calls[0]).status).toBe('awarded');

    backend.handlers.loadGame = async () => {
      throw offline();
    };
    await wait();
    sent[2].fail(no('rejected', 'write_forbidden'));
    await calls[1];
    const last = [save.pickUp('floor'), save.run('wood.buy')];
    await wait(31_000);
    expect([await kindOf(last[0]), await code(last[1]), sent.length]).toEqual(['unreachable', 'not_sent', 3]);
    expect(codes()).toHaveLength(4);
  });

  it('collect, endTurn, catchUp and foeTurn are never sent twice', async () => {
    const { save, backend } = await open();
    backend.handlers.catchUp = async () => {
      throw offline();
    };
    expect(await kindOf(save.catchUp())).toBe('unreachable');
    await wait(60_000);
    expect(backend.calls.filter(c => c === 'catchUp')).toHaveLength(1);
  });
});

describe('optimistic: what takes time', () => {
  /** `sawmill.produce` as a craft of 10 seconds, from 2 of the wood that lies here. */
  const craft = (config: GameConfig): void =>
    void Object.assign(findWorkflow(config, L579.sawmill, WorkflowType.Produce), { workflowType: WorkflowType.Craft, durationSecs: 10 });
  const mill = inv({ inventoryGuid: 'mill', resourceLevelId: L579.sawmill, rscType: ResourceType.Factory, parentInvGuid: LOC });
  const wood = inv({ inventoryGuid: 'more-wood', resourceLevelId: L579.wood, parentInvGuid: LOC, quantity: 2 });
  const start = async (...extra: Inventory[]) => {
    const s = await open([mill, wood, ...extra], { config: craft });
    /** The server started it. */
    const started = (i: number, createdOnMs: number): void => s.sent[i].answer({ status: EntityStatus.Active, workflowGuid: s.sent[i].req.workflowGuid, targetInvGuid: 'mill', createdOnMs });
    return { ...s, started, call: s.save.run('sawmill.produce') };
  };

  it('the timer runs from the call, and then by the start the server gave', async () => {
    const { save, backend, started, call } = await start();
    expect(save.processes).toMatchObject([{ action: 'sawmill.produce', remaining: 10, due: false, pending: true }]);
    expect(where(save, 'wood').floor).toEqual(['more-wood:1?']); // one of the two stacks is used up
    backend.clockMs = T0 + 300;
    started(0, T0 + 200);
    const result = await call;
    expect(result).toMatchObject({ status: 'active', processId: save.processes[0].id });
    backend.clockMs = T0 + 10_100;
    expect(save.processes).toMatchObject([{ remaining: 1, due: false }]);
    expect(save.processes[0].pending).toBeUndefined();
    expect(save.processes).toHaveLength(1);
  });

  it('collect at the end of a timer that is not confirmed waits for its start', async () => {
    const { save, backend, sent, started, call } = await start();
    backend.handlers.advanceProcess = async id => proc({ processGuid: id });
    backend.clockMs = T0 + 10_000;
    const [{ id, due }] = save.processes;
    expect(due).toBe(true);
    const collected = [save.collect(id), save.collect(id)];
    await settle();
    expect(backend.calls).toEqual(['startProcess']);
    started(0, T0);
    expect((await call).status).toBe('active');
    expect((await Promise.all(collected)).map(r => r.status)).toEqual(['awarded', 'awarded']);
    expect(backend.calls).toEqual(['startProcess', 'advanceProcess']);
    expect([sent.length, save.processes]).toEqual([1, []]);
  });

  it('when the start is refused the timer and the inputs are taken back, and the collect is failed', async () => {
    const { save, backend, sent, call, codes } = await start();
    backend.clockMs = T0 + 10_000;
    const collected = save.collect(save.processes[0].id);
    sent[0].fail(no('rejected', 'cooldown'));
    expect(await code(call)).toBe('cooldown');
    expect(await code(collected)).toBe('target_missing');
    expect([save.processes, where(save, 'wood').floor.length, codes()]).toEqual([[], 2, [['run', 'sawmill.produce', 'cooldown']]]);
    expect(backend.calls).not.toContain('advanceProcess');
    expect(await kindOf(save.collect('nope'))).toBe('precondition');
  });

  it('material for one craft: the second is refused at the call', async () => {
    const second = { ...mill, inventoryGuid: 'second' };
    const { save, sent, undone } = await start(second);
    expect(await code(save.run('sawmill.produce', { target: 'second' }))).toBe('missing_requirement');
    await settle();
    expect([sent.length, undone]).toEqual([1, []]);
  });

  it('without the option neither the timer nor the inputs are shown early', async () => {
    const { save, sent } = await open([mill, wood], { config: craft, optimistic: false });
    void save.run('sawmill.produce');
    expect([sent.length, save.processes, where(save, 'wood').floor.length]).toEqual([1, [], 2]);
  });
});
