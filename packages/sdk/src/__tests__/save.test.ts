import { describe, expect, it } from 'vitest';
import { createSaves } from '../client';
import { generateContract } from '../contract/generate';
import type { GameContract } from '../contract/types';
import { EntityStatus, NULL_GUID, ProcessType, ResourceType, WorkflowType } from '../domain';
import type { GameConfig, GameState, Inventory, InventoryChange, Process, ResourceDef, WorkflowDef } from '../domain';
import { BackendError, type BackendErrorKind } from '../errors';
import { L579, LOC, PLAYER, inv, proc, start579 } from '../rules/__tests__/helpers';
import { findWorkflow, game579Raw, game579Scenes } from '../testing/config-fixtures';
import { settle, shownDuring } from '../testing/deferred';
import { FakeBackend, sampleState } from '../testing/fake-backend';
import type { ActionResult } from '../save';

const T0 = 1_800_000_000_000;
const contract: GameContract = generateContract(game579Raw, game579Scenes);

interface Options {
  config?: (config: GameConfig) => void;
  extra?: Inventory[];
  gold?: number;
  state?: Partial<GameState>;
}

/** The save split the way the server splits it: rows lying at the place, and in a chest there, come from their own call. */
function world(options: Options = {}) {
  const start = start579({ gold: options.gold });
  options.config?.(start.config);
  const items = [...start.items, ...(options.extra ?? [])];
  const lying = new Set(items.filter(i => i.parentInvGuid === LOC && i.inventoryGuid !== PLAYER).map(i => i.inventoryGuid));
  const atPlace = (i: Inventory): boolean => lying.has(i.inventoryGuid) || lying.has(i.parentInvGuid ?? '');
  const backend = new FakeBackend();
  backend.clockMs = T0;
  const state = sampleState({ gameConfigId: 579, inventory: items.filter(i => !atPlace(i)), ...options.state });
  backend.handlers.getGameConfig = async () => start.config;
  backend.handlers.startProcess = async req => proc({ processGuid: req.processGuid });
  backend.handlers.newGame = async () => state;
  backend.handlers.loadGame = async () => state;
  backend.handlers.resetGame = async id => ({ ...state, gameStateId: id + 1 });
  backend.handlers.inventoryForLocation = async () => items.filter(atPlace);
  const saves = createSaves(contract, backend, { resume: async () => false });
  const row = (level: number, where: (i: Inventory) => boolean = () => true): Inventory => {
    const found = items.find(i => i.resourceLevelId === level && where(i));
    if (!found) throw new Error(`no row of level ${level}`);
    return found;
  };
  return { backend, saves, state, row, workflow: (level: number, type: number) => findWorkflow(start.config, level, type) };
}

const change = (row: Inventory, partial: Partial<InventoryChange>): InventoryChange => ({ ...row, qtyChg: 0, ...partial });
/** What the server lists for a unique row that moved: gone where it was, and there where it went. */
const moved = (row: Inventory, parentInvGuid: string): InventoryChange[] => [
  change(row, { quantity: 0, qtyChg: -row.quantity }),
  change(row, { parentInvGuid, qtyChg: row.quantity }),
];
/** A place the player has not been to yet in this session. */
const PLACE_READS = ['inventoryForLocation', 'storiesForLocation', 'locationStories'];
const inShop = (i: Inventory): boolean => i.inShop;
/** The arguments of the last call of a method. */
const argsOf = (b: FakeBackend, method: string): unknown[] => b.callArgs[b.calls.lastIndexOf(method)];
const sawmill = inv({ resourceLevelId: L579.sawmill, rscType: ResourceType.Factory, parentInvGuid: LOC });
const placeWood = inv({ resourceLevelId: L579.wood, quantity: 6, parentInvGuid: LOC });
const bagWood = inv({ resourceLevelId: L579.wood, quantity: 6, parentInvGuid: PLAYER });

/** `sawmill.produce` as a timed action the player collects. */
const timed = (config: GameConfig): WorkflowDef =>
  Object.assign(findWorkflow(config, L579.sawmill, WorkflowType.Produce), { durationSecs: 10, autoAward: false });

const findResource = (config: GameConfig, level: number): ResourceDef =>
  config.resources.find(r => r.levels.some(l => l.resourceLevelId === level))!;

const CRATE = 90001;
const SHELF = 90002;
/** Game 579 has no chest: a Crate with 5 units of space, and a Shelf that is only looked at. */
function addChests(config: GameConfig): void {
  const chest = (resourceLevelId: number, name: string, cap: number): ResourceDef => ({
    resourceId: resourceLevelId,
    name,
    rscType: ResourceType.Chest,
    isUnique: true,
    meta: { canTx: 1 },
    levels: [{ resourceLevelId, resourceId: resourceLevelId, level: 1, cap, rscType: ResourceType.Chest, isUnique: true, workflows: [], tags: [] }],
  });
  config.resources.push(chest(CRATE, 'Crate', 5), chest(SHELF, 'Shelf', 0));
}

async function rejection(p: Promise<unknown>): Promise<BackendError> {
  const e = await p.then(() => undefined, (x: unknown) => x);
  if (!(e instanceof BackendError)) throw new Error(`expected a BackendError, got ${String(e)}`);
  return e;
}

describe('reading a save', () => {
  it('counts the bag only and lists bag, place and shop apart', async () => {
    const save = await world({ extra: [bagWood] }).saves.new();
    expect(save.inventory.count('gold')).toBe(30);
    expect(save.inventory.count('wood')).toBe(6);
    expect(save.inventory.list().map(i => i.key).sort()).toEqual(['gold', 'wood']);
    expect(save.inventory.list('place').map(i => i.key)).toEqual(expect.arrayContaining(['tree', 'oldJournal', 'toOverlook']));
    expect(save.inventory.list('place').map(i => i.key)).not.toContain('frono');
    expect(save.inventory.list('shop').map(i => [i.key, i.quantity])).toEqual([['axe', 1], ['wood', 20]]);
    expect(save.place?.key).toBe('startLocation');
  });

  it('hides things that are not built yet', async () => {
    const draft = { ...sawmill, status: EntityStatus.Draft };
    const save = await world({ extra: [draft] }).saves.new();
    expect(save.inventory.list('place').map(i => i.key)).not.toContain('sawmill');
  });

  it('available() lists what would start, with the most the player can afford', async () => {
    const save = await world().saves.new();
    const found = new Map(save.available().map(a => [a.action, a.max]));
    expect(found.get('wood.buy')).toBe(6); // 30 gold at 5 each, 20 in stock
    expect(found.get('axe.buy')).toBe(1);
    expect(found.has('tree.harvest')).toBe(false); // no axe
    expect(found.has('sawmill.produce')).toBe(false); // not built
  });
});

describe('pick up and drop', () => {
  const dreamHere = inv({ resourceLevelId: L579.dream, rscType: ResourceType.Lore, quantity: 2, parentInvGuid: LOC });

  it('marks what can be picked up and dropped', async () => {
    const save = await world({ extra: [dreamHere] }).saves.new();
    const here = new Map(save.inventory.list('place').map(i => [i.key, i.canPickUp]));
    expect(here.get('theWoodcuttersDream')).toBe(true);
    expect(here.get('oldJournal')).toBeUndefined(); // the game does not let it be moved
    expect(save.inventory.list().every(i => i.canPickUp === undefined)).toBe(true);
  });

  it('picks up with a transfer to the player and applies the answer', async () => {
    const w = world({ extra: [dreamHere] });
    w.backend.handlers.startProcess = async req =>
      proc({ processGuid: req.processGuid, procType: ProcessType.IsTransfer, changes: moved(dreamHere, PLAYER) });
    const save = await w.saves.new();
    const item = save.inventory.list('place').find(i => i.key === 'theWoodcuttersDream')!;
    const result = await save.pickUp(item);
    const [request] = argsOf(w.backend, 'startProcess') as [Record<string, unknown>];
    expect(request).toMatchObject({
      procType: ProcessType.IsTransfer,
      workflowType: WorkflowType.Pickup,
      targetInvGuid: dreamHere.inventoryGuid,
      destParentInvGuid: PLAYER,
      quantity: 2,
    });
    expect(request.workflowGuid).toBeUndefined();
    expect(result.status).toBe('awarded');
    expect(result.changes.map(c => [c.key, c.delta])).toEqual([['theWoodcuttersDream', 2]]);
    expect(save.inventory.count('theWoodcuttersDream')).toBe(2);
    expect(save.inventory.list('place').map(i => i.key)).not.toContain('theWoodcuttersDream');
  });

  it('drops part of a stack at the place', async () => {
    const carried = inv({ resourceLevelId: L579.dream, rscType: ResourceType.Lore, quantity: 3, parentInvGuid: PLAYER });
    const w = world({ extra: [carried] });
    w.backend.handlers.startProcess = async req =>
      proc({
        processGuid: req.processGuid,
        procType: ProcessType.IsTransfer,
        changes: [
          change(carried, { quantity: 2, qtyChg: -1 }),
          change(inv({ resourceLevelId: L579.dream, rscType: ResourceType.Lore, quantity: 1, parentInvGuid: LOC }), { qtyChg: 1 }),
        ],
      });
    const save = await w.saves.new();
    const result = await save.drop(carried.inventoryGuid, { quantity: 1 });
    const [request] = argsOf(w.backend, 'startProcess') as [Record<string, unknown>];
    expect(request).toMatchObject({ workflowType: WorkflowType.Drop, targetInvGuid: carried.inventoryGuid, destParentInvGuid: LOC, quantity: 1 });
    expect(result.changes.map(c => [c.key, c.delta])).toEqual([['theWoodcuttersDream', -1]]);
    expect(save.inventory.count('theWoodcuttersDream')).toBe(2);
  });

  it('refuses before any request what the game does not let the player move', async () => {
    const w = world({ extra: [dreamHere] });
    const save = await w.saves.new();
    const journal = save.inventory.list('place').find(i => i.key === 'oldJournal')!;
    expect((await save.pickUp(journal)).reason?.code).toBe('not_movable');
    expect((await save.pickUp('nope')).reason?.code).toBe('target_missing');
    expect((await save.drop(dreamHere.inventoryGuid)).reason?.code).toBe('target_missing'); // it is not in the bag
    expect((await save.pickUp(dreamHere.inventoryGuid, { quantity: 5 })).reason?.code).toBe('quantity_out_of_range');
    expect(w.backend.calls).not.toContain('startProcess');
  });

  it('refuses before any request what the bag has no room for, and a chest that is not empty', async () => {
    const crate = inv({ inventoryGuid: 'crate', resourceLevelId: CRATE, rscType: ResourceType.Chest, parentInvGuid: LOC });
    const inCrate = inv({ resourceLevelId: L579.lumber, parentInvGuid: 'crate' });
    const full = inv({ resourceLevelId: L579.lumber, quantity: 20, parentInvGuid: PLAYER });
    const filled = world({ config: addChests, extra: [crate, inCrate] });
    expect((await (await filled.saves.new()).pickUp('crate')).reason?.code).toBe('container_not_empty');
    const noRoom = world({ config: addChests, extra: [crate, full] });
    expect((await (await noRoom.saves.new()).pickUp('crate')).reason?.code).toBe('no_space');
    expect([...filled.backend.calls, ...noRoom.backend.calls]).not.toContain('startProcess');
  });

  it('reports each move by itself when two of the same thing move at once', async () => {
    const axes = ['axe-a', 'axe-b'].map(inventoryGuid =>
      inv({ inventoryGuid, resourceLevelId: L579.axe1, rscType: ResourceType.Gear, parentInvGuid: LOC }),
    );
    const movable = (config: GameConfig): void => {
      findResource(config, L579.axe1).meta = { canTx: 1 };
    };
    const w = world({ config: movable, extra: axes });
    const answers: (() => void)[] = [];
    w.backend.handlers.startProcess = req =>
      new Promise(resolve => {
        const row = axes.find(a => a.inventoryGuid === req.targetInvGuid)!;
        answers.push(() => resolve(proc({ processGuid: req.processGuid, procType: ProcessType.IsTransfer, changes: moved(row, PLAYER) })));
      });
    const save = await w.saves.new();
    const moves = axes.map(a => save.pickUp(a.inventoryGuid));
    for (const _ of axes) {
      await settle();
      expect(answers).toHaveLength(1);
      answers.pop()!();
    }
    const results = await Promise.all(moves);
    expect(results.map(r => r.changes.map(c => [c.key, c.delta]))).toEqual([[['axe', 1]], [['axe', 1]]]);
    expect(save.inventory.count('axe')).toBe(2);
  });

  describe('that sets something off (OnAcquire)', () => {
    const crate = inv({ inventoryGuid: 'crate', resourceLevelId: CRATE, rscType: ResourceType.Chest, parentInvGuid: LOC });
    const movable = (config: GameConfig): void => {
      addChests(config);
      for (const level of [L579.axe1, L579.lumber]) findResource(config, level).meta = { canTx: 1 };
    };
    /** Moves `item` into the bag. The server lists what the triggered workflow changed on the move too, as `merged`. */
    const acquire = async (item: Inventory, rows: (paid: InventoryChange) => { merged: InventoryChange[]; own: InventoryChange[] }, extra: Inventory[] = []) => {
      const w = world({ config: movable, extra: [crate, item, ...extra] });
      const { merged, own } = rows(change(w.row(L579.gold), { quantity: 40, qtyChg: 10 }));
      w.backend.handlers.startProcess = async req =>
        proc({
          processGuid: req.processGuid,
          procType: ProcessType.IsTransfer,
          changes: merged,
          modifiedProcesses: [proc({ processGuid: 'acquired', workflowType: WorkflowType.HandleEvent, changes: own })],
        });
      const save = await w.saves.new();
      const result = await (item.parentInvGuid === LOC ? save.pickUp(item.inventoryGuid) : save.take(item.inventoryGuid));
      return { save, changes: result.changes.map(({ key, delta, at }) => [key, delta, ...(at ? [at] : [])]) };
    };
    const axeAt = (parentInvGuid: string) =>
      inv({ inventoryGuid: 'axe', resourceLevelId: L579.axe1, rscType: ResourceType.Gear, parentInvGuid });

    it.each([['picked up', LOC], ['taken from a chest', 'crate']])('tells what a thing %s paid, and the thing once', async (_, from) => {
      const { save, changes } = await acquire(axeAt(from), paid => ({ merged: [...moved(axeAt(from), PLAYER), paid], own: [paid] }));
      expect(changes).toEqual([['axe', 1], ['gold', 10]]);
      expect(save.inventory.count('gold')).toBe(40);
      expect(save.inventory.count('axe')).toBe(1);
    });

    it('tells what it left at the place', async () => {
      const left = change(inv({ resourceLevelId: L579.wood, quantity: 2, parentInvGuid: LOC }), { qtyChg: 2 });
      const { changes } = await acquire(axeAt(LOC), () => ({ merged: [...moved(axeAt(LOC), PLAYER), left], own: [left] }));
      expect(changes).toEqual([['axe', 1], ['wood', 2, 'place']]);
    });

    it('a unique thing that is used up at once was not gained', async () => {
      // The server corrects only the first row with this id, which is the one that left: the other still says 1.
      const used = change(axeAt(PLAYER), { quantity: 0, qtyChg: -1 });
      const { save, changes } = await acquire(axeAt(LOC), paid => ({ merged: [...moved(axeAt(LOC), PLAYER), paid], own: [used, paid] }));
      expect(changes).toEqual([['gold', 10]]);
      expect(save.inventory.count('axe')).toBe(0);
    });

    it('a stack that is partly used up at once is told as what is left of it', async () => {
      const lying = inv({ resourceLevelId: L579.lumber, quantity: 3, parentInvGuid: LOC });
      const carried = inv({ resourceLevelId: L579.lumber, quantity: 2, parentInvGuid: PLAYER });
      const rows = (paid: InventoryChange) => ({
        merged: [change(lying, { quantity: 0, qtyChg: -3 }), change(carried, { quantity: 4, qtyChg: 3 }), paid],
        own: [change(carried, { quantity: 4, qtyChg: -1 }), paid],
      });
      const { save, changes } = await acquire(lying, rows, [carried]);
      expect(changes).toEqual([['lumber', 2], ['gold', 10]]);
      expect(save.inventory.count('lumber')).toBe(4);
    });
  });

  it('moves a unique row whole, whatever the count, as the server does', async () => {
    const lying = inv({ resourceLevelId: L579.axe1, rscType: ResourceType.Gear, quantity: 3, parentInvGuid: LOC });
    const w = world({
      config: config => {
        findResource(config, L579.axe1).meta = { canTx: 1 };
      },
      extra: [lying],
    });
    // The rows are whole, their amounts are the count that was sent.
    w.backend.handlers.startProcess = async req =>
      proc({
        processGuid: req.processGuid,
        procType: ProcessType.IsTransfer,
        changes: [change(lying, { quantity: 0, qtyChg: -req.quantity }), change(lying, { parentInvGuid: PLAYER, qtyChg: req.quantity })],
      });
    const save = await w.saves.new();
    const result = await save.pickUp(lying.inventoryGuid, { quantity: 1 });
    expect(argsOf(w.backend, 'startProcess')).toMatchObject([{ quantity: 3 }]);
    expect(result).toMatchObject({ quantity: 3, changes: [{ key: 'axe', delta: 3 }] });
    expect(save.inventory.count('axe')).toBe(3);
  });

  describe.each([
    // The first is how a server answers that does not know `errCode`: with the status it was sent, which is none.
    ['a text only', { status: 0 as EntityStatus }, 'rejected'],
    ['a code', { status: EntityStatus.Failed, errCode: 'no_space' }, 'no_space'],
  ])('refused by the server with %s', (_, answer, code) => {
    const carried = inv({ resourceLevelId: L579.dream, rscType: ResourceType.Lore, quantity: 3, parentInvGuid: PLAYER });
    const errMsg = 'Destination has no space. Needs 1, 0 free of 20.';

    it.each(['pickUp', 'drop'] as const)('%s is failed, changes nothing, and the save is read again', async kind => {
      const w = world({ extra: [dreamHere, carried] });
      w.backend.handlers.startProcess = async req =>
        proc({ processGuid: req.processGuid, procType: ProcessType.IsTransfer, errMsg, ...answer });
      const save = await w.saves.new();
      const held = () => [save.inventory.list(), save.inventory.list('place')];
      const before = held();
      const result = await save[kind](kind === 'pickUp' ? dreamHere.inventoryGuid : carried.inventoryGuid);
      expect(result).toMatchObject({ status: 'failed', changes: [], reason: { code, message: errMsg } });
      expect(held()).toEqual(before);
      const loads = w.backend.calls.filter(c => c === 'loadGame').length;
      await save.catchUp();
      expect(w.backend.calls.filter(c => c === 'loadGame').length).toBe(loads + 1);
    });
  });
});

describe('chests', () => {
  const crateAt = (parentInvGuid: string) =>
    inv({ inventoryGuid: 'crate', resourceLevelId: CRATE, rscType: ResourceType.Chest, parentInvGuid });
  const crate = crateAt(LOC);
  const shelf = inv({ inventoryGuid: 'shelf', resourceLevelId: SHELF, rscType: ResourceType.Chest, parentInvGuid: LOC });
  const inCrate = inv({ inventoryGuid: 'crate-lumber', resourceLevelId: L579.lumber, quantity: 3, parentInvGuid: 'crate' });
  const bagLumber = inv({ inventoryGuid: 'bag-lumber', resourceLevelId: L579.lumber, quantity: 3, parentInvGuid: PLAYER });
  const axeAt = (parentInvGuid: string) =>
    inv({ inventoryGuid: 'axe', resourceLevelId: L579.axe1, rscType: ResourceType.Gear, parentInvGuid });
  const open = async (...extra: Inventory[]) => {
    const w = world({ config: addChests, extra });
    /** The rows the server answers the next transfer with. */
    const answer = (...changes: InventoryChange[]): void => {
      w.backend.handlers.startProcess = async req =>
        proc({ processGuid: req.processGuid, procType: ProcessType.IsTransfer, workflowType: WorkflowType.Manage, changes });
    };
    return { ...w, answer, save: await w.saves.new() };
  };
  const held = (items: readonly { id: string; quantity: number }[]) => items.map(i => [i.id, i.quantity]);

  it.each([['at the place', LOC], ['in the bag', PLAYER]])('shows what is in a chest %s, apart from the rest', async (_, at) => {
    const { backend, saves, save } = await open(crateAt(at), inCrate);
    const list = at === LOC ? 'place' : 'player';
    const check = (s: typeof save): void => {
      const chest = s.inventory.list(list).find(i => i.chest)!;
      expect(chest).toMatchObject({ id: 'crate', chest: { used: 3, cap: 5 } });
      expect(s.inventory.contents(chest)).toMatchObject([{ id: 'crate-lumber', key: 'lumber', quantity: 3, where: 'chest', canTake: true }]);
      expect([...s.inventory.list(), ...s.inventory.list('place')].map(i => i.id)).not.toContain('crate-lumber');
      expect(s.inventory.count('lumber')).toBe(0);
    };
    check(save);
    const loaded = await saves.load(42);
    check(loaded);
    // Refused, so the save is read again before the next call.
    backend.handlers.startProcess = async req => proc({ processGuid: req.processGuid, status: EntityStatus.Failed, errCode: 'no_space' });
    expect((await loaded.take('crate-lumber')).reason?.code).toBe('no_space');
    await loaded.catchUp();
    check(loaded);
  });

  it('has no contents for what is not a chest that holds things', async () => {
    const onShelf = inv({ resourceLevelId: L579.lumber, parentInvGuid: 'shelf' });
    const { save, row, backend } = await open(shelf, onShelf);
    for (const id of ['nope', 'shelf', PLAYER, row(L579.tree).inventoryGuid]) expect(save.inventory.contents(id)).toEqual([]);
    expect(save.inventory.list('place').find(i => i.id === 'shelf')?.chest).toBeUndefined();
    expect(backend.calls).not.toContain('startProcess');
  });

  it('shows a chest in a chest as a thing that stays there', async () => {
    const inner = { ...crateAt('crate'), inventoryGuid: 'inner' };
    const { save } = await open(crate, inner);
    const [item] = save.inventory.contents('crate');
    expect(item.id).toBe('inner');
    expect([item.chest, item.canTake, item.canPickUp]).toEqual([undefined, undefined, undefined]);
    expect(save.inventory.contents('inner')).toEqual([]);
  });

  it('marks what can be put in a chest', async () => {
    const dream = inv({ resourceLevelId: L579.dream, rscType: ResourceType.Lore, parentInvGuid: PLAYER });
    const { save } = await open(bagLumber, dream);
    const marks = new Map(save.inventory.list().map(i => [i.key, i.canPut]));
    expect([marks.get('lumber'), marks.get('gold'), marks.get('theWoodcuttersDream')]).toEqual([true, true, undefined]);
    expect(save.inventory.list('place').every(i => i.canPut === undefined && i.canTake === undefined)).toBe(true);
  });

  it('puts part of a stack in, then the rest onto the stack that is there', async () => {
    const { save, answer, backend } = await open(crate, bagLumber);
    const stored = { ...inCrate, inventoryGuid: 'new-1' };
    answer(change(bagLumber, { quantity: 2, qtyChg: -1 }), change(stored, { quantity: 1, qtyChg: 1 }));
    const item = save.inventory.list().find(i => i.key === 'lumber')!;
    const chest = save.inventory.list('place').find(i => i.chest)!;
    const first = await save.put(item, chest, { quantity: 1 });
    expect(argsOf(backend, 'startProcess')).toMatchObject([
      { procType: ProcessType.IsTransfer, workflowType: WorkflowType.Manage, targetInvGuid: 'bag-lumber', destParentInvGuid: 'crate', quantity: 1 },
    ]);
    expect(first).toMatchObject({ status: 'awarded', changes: [{ key: 'lumber', delta: -1 }] });
    expect(save.inventory.count('lumber')).toBe(2);
    expect(held(save.inventory.contents('crate'))).toEqual([['new-1', 1]]);

    answer(change(bagLumber, { quantity: 0, qtyChg: -2 }), change(stored, { quantity: 3, qtyChg: 2 }));
    const rest = await save.put('bag-lumber', 'crate');
    expect(argsOf(backend, 'startProcess')).toMatchObject([{ quantity: 2 }]);
    expect(rest.changes).toEqual([{ key: 'lumber', name: 'Lumber', delta: -2 }]);
    expect(save.inventory.count('lumber')).toBe(0);
    expect(held(save.inventory.contents('crate'))).toEqual([['new-1', 3]]);
    expect(save.inventory.list('place').find(i => i.chest)?.chest).toEqual({ used: 3, cap: 5 });
  });

  it('takes a unique thing out: the same id, now in the bag', async () => {
    const { save, answer, backend } = await open(crate, axeAt('crate'));
    answer(...moved(axeAt('crate'), PLAYER));
    const result = await save.take(save.inventory.contents('crate')[0]);
    expect(argsOf(backend, 'startProcess')).toMatchObject([
      { workflowType: WorkflowType.Manage, targetInvGuid: 'axe', destParentInvGuid: PLAYER, quantity: 1 },
    ]);
    expect(result).toMatchObject({ status: 'awarded', changes: [{ key: 'axe', delta: 1 }] });
    expect(save.inventory.contents('crate')).toEqual([]);
    expect(save.inventory.list().filter(i => i.key === 'axe').map(i => i.id)).toEqual(['axe']);
  });

  it('refuses without a request: a full chest, something else than a chest, a bad quantity', async () => {
    const { save, backend } = await open(crate, inCrate, bagLumber);
    expect((await save.put('bag-lumber', 'crate')).reason).toEqual({
      code: 'no_space',
      message: 'Not enough space: this needs 3 and there is room for 2.',
    });
    expect((await save.put('bag-lumber', 'nope')).reason?.code).toBe('destination_not_found');
    expect((await save.take('bag-lumber')).reason?.code).toBe('target_missing');
    expect((await rejection(save.take('crate-lumber', { quantity: 0 }))).kind).toBe('precondition');
    expect(backend.calls).not.toContain('startProcess');
  });

  it('a second take of the same thing while the first is on its way is in_progress', async () => {
    const { save, backend } = await open(crate, axeAt('crate'));
    let answer: (p: Process) => void = () => undefined;
    backend.handlers.startProcess = () => new Promise(resolve => (answer = resolve));
    const first = save.take('axe');
    await Promise.resolve();
    expect((await save.take('axe')).reason?.code).toBe('in_progress');
    answer(proc({ processGuid: 'p1' }));
    expect((await first).status).toBe('awarded');
  });
});

describe('run', () => {
  it('sends the shop row, applies the answer and reports merged changes', async () => {
    const w = world();
    const shopWood = w.row(L579.wood, inShop);
    const gold = w.row(L579.gold);
    w.backend.handlers.startProcess = async req =>
      proc({
        processGuid: req.processGuid,
        quantity: 2,
        changes: [
          change(gold, { quantity: 20, qtyChg: -10 }),
          change(shopWood, { quantity: 18, qtyChg: 0 }),
          change(inv({ resourceLevelId: L579.wood, quantity: 2, parentInvGuid: PLAYER }), { qtyChg: 2 }),
        ],
      });
    const save = await w.saves.new();
    const result = await save.run('wood.buy', { quantity: 2 });
    const [request] = argsOf(w.backend, 'startProcess') as [{ targetInvGuid: string; quantity: number }];
    expect(request).toMatchObject({ targetInvGuid: shopWood.inventoryGuid, quantity: 2 });
    expect(result.status).toBe('awarded');
    expect(result.changes.map(c => [c.key, c.delta])).toEqual([['gold', -10], ['wood', 2]]);
    expect(save.inventory.count('gold')).toBe(20);
    expect(save.inventory.count('wood')).toBe(2);
  });

  it('refuses a quantity the target cannot give instead of quietly running fewer', async () => {
    const w = world();
    const save = await w.saves.new();
    const result = await save.run('axe.buy', { quantity: 3 }); // one axe in stock
    expect(result.status).toBe('failed');
    expect(result.reason).toEqual({ code: 'quantity_out_of_range', message: 'Only 1 at a time here.' });
    expect(w.backend.calls).not.toContain('startProcess');
  });

  it('reports a start the server did nothing for as failed, and reads the save again', async () => {
    // The page thought the player could pay; another tab had spent the gold. The engine answers Awarded with quantity 0.
    const w = world();
    w.backend.handlers.startProcess = async req =>
      proc({ processGuid: req.processGuid, quantity: 0, infoMsg: 'Produced 0 of 1 — not enough inputs.' });
    const save = await w.saves.new();
    const result = await save.run('wood.buy');
    expect(result.status).toBe('failed');
    expect(result.reason).toEqual({ code: 'nothing_done', message: 'Produced 0 of 1 — not enough inputs.' });
    const loads = w.backend.calls.filter(c => c === 'loadGame').length;
    await save.run('wood.buy');
    expect(w.backend.calls.filter(c => c === 'loadGame').length).toBe(loads + 1);
  });

  it('reads the save again after the server refuses a start the local check allowed', async () => {
    // Seen live: another tab spent the coins, the engine refused the Buy, and the page went on showing the old coins.
    const w = world();
    w.backend.handlers.startProcess = async () => {
      throw new BackendError('rejected', "Resource 'Gold' quantity must be >= 5 in inventory.", { status: 400 });
    };
    const save = await w.saves.new();
    const result = await save.run('wood.buy');
    expect(result).toMatchObject({ status: 'failed', reason: { code: 'rejected' } });
    const loads = w.backend.calls.filter(c => c === 'loadGame').length;
    await save.catchUp();
    expect(w.backend.calls.filter(c => c === 'loadGame').length).toBe(loads + 1);
  });

  it('a sale reports what the player lost, not what the shop gained', async () => {
    const w = world({ extra: [bagWood] });
    const gold = w.row(L579.gold);
    w.backend.handlers.startProcess = async req =>
      proc({
        processGuid: req.processGuid,
        changes: [
          change(bagWood, { quantity: 5, qtyChg: -1 }),
          change(w.row(L579.wood, inShop), { quantity: 21, qtyChg: 1 }), // the stall takes it into stock
          change(gold, { quantity: 32, qtyChg: 2 }),
        ],
      });
    const save = await w.saves.new();
    const result = await save.run('wood.sell');
    expect(result.changes.map(c => [c.key, c.delta])).toEqual([['wood', -1], ['gold', 2]]);
  });

  it('refuses before any request when something is missing', async () => {
    const w = world({ gold: 3 });
    const save = await w.saves.new();
    expect((await save.run('wood.buy')).reason?.code).toBe('missing_requirement');
    expect((await save.run('tree.harvest')).reason?.code).toMatch(/^missing_/);
    expect((await save.run('sawmill.produce')).reason?.code).toBe('target_missing');
    expect((await save.run('wood.buy', { target: 'nope' })).reason?.code).toBe('target_missing');
    expect(w.backend.calls).not.toContain('startProcess');
  });

  describe('with the same thing in a chest', () => {
    const crate = inv({ inventoryGuid: 'crate', resourceLevelId: CRATE, rscType: ResourceType.Chest, parentInvGuid: LOC });
    const inCrate = inv({ inventoryGuid: 'crate-lumber', resourceLevelId: L579.lumber, quantity: 9, parentInvGuid: 'crate' });
    const bagLumber = inv({ resourceLevelId: L579.lumber, quantity: 6, parentInvGuid: PLAYER });
    /** An action on lumber, which has none in this game. The contract knows it as `wood.sell`. */
    const usable = (config: GameConfig): void => {
      addChests(config);
      Object.assign(findWorkflow(config, L579.wood, WorkflowType.Sell), { resourceLevelId: L579.lumber, workflowType: WorkflowType.Open, specs: [] });
    };

    it('uses the one the player carries', async () => {
      const w = world({ config: usable, extra: [crate, inCrate, bagLumber] });
      const save = await w.saves.new();
      expect(save.available().find(a => a.action === 'wood.sell')?.max).toBe(bagLumber.quantity);
      expect((await save.run('wood.sell')).status).toBe('awarded');
      expect(argsOf(w.backend, 'startProcess')).toMatchObject([{ targetInvGuid: bagLumber.inventoryGuid }]);
    });

    it('never reaches into the chest', async () => {
      const w = world({ config: usable, extra: [crate, inCrate] });
      const save = await w.saves.new();
      expect(save.available().map(a => a.action)).not.toContain('wood.sell');
      expect((await save.run('wood.sell')).reason?.code).toBe('target_missing');
      expect((await save.run('wood.sell', { target: 'crate-lumber' })).reason?.code).toBe('target_missing');
      expect(w.backend.calls).not.toContain('startProcess');
    });
  });

  describe('with the same thing held by a companion', () => {
    const companion = inv({ inventoryGuid: 'companion', resourceLevelId: L579.frono, rscType: ResourceType.Character, parentInvGuid: LOC });
    const held = inv({ resourceLevelId: L579.lumber, quantity: 9, parentInvGuid: 'companion' });
    const bagLumber = inv({ resourceLevelId: L579.lumber, quantity: 6, parentInvGuid: PLAYER });
    const everywhere = inv({ resourceLevelId: L579.lumber, quantity: 5 });
    const usable = (config: GameConfig): void => {
      Object.assign(findWorkflow(config, L579.wood, WorkflowType.Sell), { resourceLevelId: L579.lumber, workflowType: WorkflowType.Open, specs: [] });
    };

    it.each([
      ['the companion\'s when there is no other', [], held],
      ['the one in the bag first', [bagLumber], bagLumber],
      ['one that is everywhere first', [everywhere], everywhere],
    ])('uses %s', async (_, others, used) => {
      const w = world({ config: usable, extra: [companion, held, ...others] });
      const save = await w.saves.new();
      expect((await save.run('wood.sell')).status).toBe('awarded');
      expect(argsOf(w.backend, 'startProcess')).toMatchObject([{ targetInvGuid: used.inventoryGuid }]);
    });
  });

  it('a harvest sends the gear that can do it', async () => {
    const axe = inv({ resourceLevelId: L579.axe1, rscType: ResourceType.Gear, parentInvGuid: PLAYER });
    const w = world({ extra: [axe] });
    const save = await w.saves.new();
    await save.run('tree.harvest');
    const [request] = argsOf(w.backend, 'startProcess') as [{ inputs: Inventory[]; targetInvGuid: string }];
    expect(request.inputs.map(i => i.inventoryGuid)).toEqual([axe.inventoryGuid]);
    expect(request.targetInvGuid).toBe(w.row(L579.tree).inventoryGuid);
  });

  it('a build never names a target, even when one already stands there', async () => {
    const w = world({ extra: [sawmill] });
    const save = await w.saves.new();
    await save.run('sawmill.build');
    const [request] = argsOf(w.backend, 'startProcess') as [{ targetInvGuid: string }];
    expect(request.targetInvGuid).toBe(NULL_GUID);
  });

  it('a second run of the same thing while the first is on its way is in_progress', async () => {
    const w = world();
    let answer: (p: Process) => void = () => undefined;
    w.backend.handlers.startProcess = () => new Promise(resolve => (answer = resolve));
    const save = await w.saves.new();
    const first = save.run('wood.buy');
    await Promise.resolve();
    expect((await save.run('wood.buy')).reason?.code).toBe('in_progress');
    answer(proc({ processGuid: 'p1' }));
    expect((await first).status).toBe('awarded');
  });

  it('a server refusal is a result with its code; a Failed answer changes nothing', async () => {
    const w = world();
    const save = await w.saves.new();
    w.backend.handlers.startProcess = async () => {
      throw new BackendError('rejected', 'Save is busy.', { status: 400, code: 'SaveBusy' });
    };
    expect(await save.run('wood.buy')).toMatchObject({ status: 'failed', reason: { code: 'SaveBusy', message: 'Save is busy.' } });
    w.backend.handlers.startProcess = async () =>
      proc({ processGuid: 'p', status: EntityStatus.Failed, errMsg: 'No.', changes: [change(w.row(L579.gold), { quantity: 1, qtyChg: -29 })] });
    expect(await save.run('wood.buy')).toMatchObject({ status: 'failed', changes: [], reason: { message: 'No.' } });
    expect(save.inventory.count('gold')).toBe(30);
  });

  it('an action that worked stays awarded, whatever text comes with it', async () => {
    const w = world();
    w.backend.handlers.startProcess = async req => proc({ processGuid: req.processGuid, errMsg: 'Left over.', errCode: 'no_space' });
    const save = await w.saves.new();
    expect((await save.run('wood.buy')).status).toBe('awarded');
  });

  it('a lost answer throws, and the save is read again before it is used', async () => {
    const w = world();
    const save = await w.saves.new();
    w.backend.handlers.startProcess = async () => {
      throw new BackendError('unreachable', 'Offline.');
    };
    const paid = w.state.inventory.map(i => (i.resourceLevelId === L579.gold ? { ...i, quantity: 25 } : i));
    w.backend.handlers.loadGame = async () => ({ ...w.state, inventory: paid });
    expect((await rejection(save.run('wood.buy'))).kind).toBe('unreachable');
    expect(save.inventory.count('gold')).toBe(25);
  });

  describe('a call whose answer was lost says that it may have happened', () => {
    const lost = (kind: BackendErrorKind) => async (): Promise<never> => {
      throw new BackendError(kind, 'Lost.', { status: kind === 'server' ? 502 : undefined });
    };
    const dream = inv({ resourceLevelId: L579.dream, rscType: ResourceType.Lore, quantity: 2, parentInvGuid: LOC });

    it.each<BackendErrorKind>(['unreachable', 'server', 'invalid-response'])('a start and a move: %s', async kind => {
      const w = world({ extra: [dream] });
      const save = await w.saves.new();
      w.backend.handlers.startProcess = lost(kind);
      for (const call of [() => save.run('wood.buy'), () => save.pickUp(dream.inventoryGuid)]) {
        w.backend.calls.length = 0;
        expect(await rejection(call())).toMatchObject({ kind, code: 'unconfirmed', message: expect.stringContaining('not known whether') });
        expect(w.backend.calls).toEqual(['startProcess', 'loadGame', 'inventoryForLocation']);
      }
    });

    it('collect, endTurn, catchUp and foeTurn', async () => {
      const timer = proc({ processGuid: 't1', status: EntityStatus.Completed });
      const foe = inv({ resourceLevelId: L579.frono, rscType: ResourceType.Enemy, parentInvGuid: PLAYER });
      const w = world({
        config: c => {
          c.isTurnBased = true;
          Object.assign(c.resources.flatMap(r => r.levels).find(l => l.resourceLevelId === L579.frono)!, {
            workflows: [{ ...findWorkflow(c, L579.sawmill, WorkflowType.Produce), workflowType: WorkflowType.CombatMove }],
          });
        },
        extra: [foe],
        state: { processes: [timer] },
      });
      const save = await w.saves.new();
      Object.assign(w.backend.handlers, { startProcess: lost('server'), advanceProcess: lost('server'), endTurn: lost('server'), catchUp: lost('server') });
      const codes = [];
      for (const call of [() => save.collect('t1'), () => save.endTurn(), () => save.catchUp(), () => save.foeTurn()]) {
        const { kind, code, status } = await rejection(call());
        codes.push([kind, code, status]);
      }
      expect(codes).toEqual(Array(4).fill(['server', 'unconfirmed', 502]));
    });

    it('not one that was never sent, because the save could not be read before it, and not that read itself', async () => {
      const w = world();
      const save = await w.saves.new();
      w.backend.handlers.startProcess = w.backend.handlers.loadGame = lost('unreachable');
      await rejection(save.run('wood.buy'));
      w.backend.calls.length = 0;
      const { kind, code, message } = await rejection(save.run('wood.buy'));
      expect([kind, code, message]).toEqual(['unreachable', undefined, 'Lost.']);
      expect(w.backend.calls).toEqual(['loadGame']);
    });

    it('not the opening of a save, also not when settling what finished meanwhile gets no answer', async () => {
      const w = world();
      w.backend.handlers.catchUp = lost('unreachable');
      expect(await rejection(w.saves.load(42))).toMatchObject({ kind: 'unreachable', code: undefined, message: 'Lost.' });
      w.backend.handlers.loadGame = lost('unreachable');
      expect((await rejection(w.saves.load(42))).code).toBeUndefined();
    });

    it('not one the server did not act on: signed out', async () => {
      const w = world();
      const save = await w.saves.new();
      w.backend.handlers.startProcess = lost('auth');
      const { kind, code } = await rejection(save.run('wood.buy'));
      expect([kind, code]).toEqual(['auth', undefined]);
    });
  });

  it('when that read fails too, the next call does it', async () => {
    const w = world();
    const save = await w.saves.new();
    const offline = async (): Promise<never> => {
      throw new BackendError('unreachable', 'Offline.');
    };
    w.backend.handlers.startProcess = offline;
    w.backend.handlers.loadGame = offline;
    await rejection(save.run('wood.buy'));
    w.backend.handlers.loadGame = async () => w.state;
    w.backend.handlers.startProcess = async req => proc({ processGuid: req.processGuid });
    w.backend.calls.length = w.backend.callArgs.length = 0;
    expect((await save.run('wood.buy')).status).toBe('awarded');
    expect(w.backend.calls).toEqual(['loadGame', 'inventoryForLocation', 'startProcess']);
  });

  it('throws for an unknown action and a bad quantity', async () => {
    const save = await world().saves.new();
    expect((await rejection(save.run('axe.eat'))).kind).toBe('precondition');
    expect((await rejection(save.run('toString'))).kind).toBe('precondition');
    expect((await rejection(save.run('wood.buy', { quantity: 0 }))).kind).toBe('precondition');
  });

  it('travel reads the new place', async () => {
    const w = world();
    const save = await w.saves.new();
    const there = 'overlook-guid';
    // As the server answers a trip: the place's own row (it counts the visit), then the player's.
    const arrived = inv({ inventoryGuid: there, resourceLevelId: L579.startLocation, rscType: ResourceType.Location });
    w.backend.handlers.startProcess = async req =>
      proc({ processGuid: req.processGuid, changes: [change(arrived, { qtyChg: 1 }), change(w.row(L579.frono), { parentInvGuid: there })] });
    w.backend.handlers.inventoryForLocation = async () => [inv({ resourceLevelId: L579.stone, parentInvGuid: there })];
    await save.run('toOverlook.travel');
    expect(argsOf(w.backend, 'inventoryForLocation')).toEqual([there]);
    expect(save.inventory.list('place').map(i => i.key)).toEqual(['sharpeningStone']);
  });

  it('applies what automatic actions paid in the same answer', async () => {
    const w = world();
    const gold = w.row(L579.gold);
    w.backend.handlers.startProcess = async req =>
      proc({
        processGuid: req.processGuid,
        changes: [change(gold, { quantity: 25, qtyChg: -5 })],
        autoProcesses: [proc({ processGuid: 'auto', changes: [change(gold, { quantity: 26, qtyChg: 1 })] })],
      });
    const save = await w.saves.new();
    const result = await save.run('wood.buy');
    expect(result.changes).toMatchObject([{ key: 'gold', delta: -5 }]); // the action's own
    expect(save.inventory.count('gold')).toBe(26);
  });
});

describe('timed actions', () => {
  async function running() {
    const w = world({ config: timed, extra: [sawmill, placeWood] });
    const save = await w.saves.new();
    w.backend.handlers.startProcess = async req =>
      proc({
        processGuid: 'timed-1',
        status: EntityStatus.Active,
        workflowGuid: req.workflowGuid,
        targetInvGuid: req.targetInvGuid,
        createdOnMs: T0,
        changes: [change(placeWood, { quantity: 4, qtyChg: -2 })],
      });
    const result = await save.run('sawmill.produce');
    return { ...w, save, result };
  }

  it('run is active, the timer counts down, collect waits until it is due', async () => {
    const { backend, save, result } = await running();
    expect(result.reason).toBeUndefined();
    expect(result).toMatchObject({ status: 'active', processId: 'timed-1' });
    backend.clockMs = T0 + 4000;
    expect(save.processes).toMatchObject([{ id: 'timed-1', action: 'sawmill.produce', remaining: 6, progress: 0.4, due: false, needsCollect: true }]);
    expect((await save.run('sawmill.produce')).reason?.code).toBe('in_progress');
    expect((await save.collect('timed-1')).status).toBe('active');
    expect(backend.calls).not.toContain('advanceProcess');

    backend.clockMs = T0 + 10_000;
    expect(save.processes[0]).toMatchObject({ remaining: 0, due: true });
    const lumber = inv({ resourceLevelId: L579.lumber, quantity: 1, parentInvGuid: PLAYER });
    backend.handlers.advanceProcess = async id => proc({ processGuid: id, changes: [change(lumber, { qtyChg: 1 })] });
    const [first, second] = await Promise.all([save.collect('timed-1'), save.collect('timed-1')]);
    expect(first).toMatchObject({ status: 'awarded', changes: [{ key: 'lumber', delta: 1 }] });
    expect(second).toBe(first);
    expect(backend.calls.filter(m => m === 'advanceProcess')).toHaveLength(1);
    expect(save.inventory.count('lumber')).toBe(1);
    expect(save.processes).toEqual([]);
  });

  it('when the server says not yet, the process is not due again until a pause has passed', async () => {
    const { backend, save } = await running();
    backend.clockMs = T0 + 10_000;
    backend.handlers.advanceProcess = async id =>
      proc({ processGuid: id, status: EntityStatus.Active, createdOnMs: T0, workflowGuid: contract.actions['sawmill.produce'].workflowGuid });
    expect((await save.collect('timed-1')).status).toBe('active');
    expect(save.processes[0].due).toBe(false);
    backend.clockMs += 1000;
    expect(save.processes[0].due).toBe(true);
  });

  it('a refused collect is failed and the process is gone; an unknown id throws', async () => {
    const { backend, save } = await running();
    backend.clockMs = T0 + 10_000;
    backend.handlers.advanceProcess = async () => {
      throw new BackendError('rejected', 'Gone.', { status: 400 });
    };
    expect(await save.collect('timed-1')).toMatchObject({ status: 'failed', reason: { code: 'rejected' } });
    expect((await rejection(save.collect('timed-1'))).kind).toBe('precondition');
  });
});

describe('travel', () => {
  const OVERLOOK = 'overlook-guid';
  const overlook = inv({ inventoryGuid: OVERLOOK, resourceLevelId: 30748, rscType: ResourceType.Location, quantity: 1 });
  const dream = inv({ resourceLevelId: L579.dream, rscType: ResourceType.Lore, parentInvGuid: PLAYER });
  const stone = inv({ resourceLevelId: L579.stone, parentInvGuid: OVERLOOK });

  /** What the server sends back: the visited place, the player's row under it, the fare and what arriving gave. */
  const arrival = (w: ReturnType<typeof world>): InventoryChange[] => [
    change(w.row(L579.gold), { quantity: 29, qtyChg: -1 }),
    change(overlook, { qtyChg: 1 }),
    change(w.row(L579.frono), { parentInvGuid: OVERLOOK }),
    change(dream, { qtyChg: 1 }),
  ];

  async function atStart(options: Options = {}) {
    const w = world(options);
    const save = await w.saves.new();
    w.backend.handlers.inventoryForLocation = async guid => (guid === OVERLOOK ? [stone] : []);
    return { ...w, save, nav: w.row(L579.toOverlook) };
  }

  it('navs() lists the navigation items here and where they go', async () => {
    const { save, nav } = await atStart();
    expect(save.navs()).toEqual([
      { action: 'toOverlook.travel', target: nav.inventoryGuid, name: 'To Overlook', to: 'overlook', toName: 'Overlook' },
    ]);
    expect(save.available().map(a => a.action)).toContain('toOverlook.travel');
  });

  it('one the player cannot use yet stays listed, with the reason', async () => {
    const { save } = await atStart({ gold: 0 });
    expect(save.navs()).toMatchObject([{ action: 'toOverlook.travel', reason: { code: 'missing_requirement' } }]);
    expect(save.available().map(a => a.action)).not.toContain('toOverlook.travel');
  });

  it('does not list what is in the bag, for sale, unfinished or not in the contract', async () => {
    const other = (partial: Partial<Inventory>) =>
      inv({ resourceLevelId: L579.toOverlook, rscType: ResourceType.Navigation, parentInvGuid: LOC, ...partial });
    const { save } = await atStart({
      extra: [other({ parentInvGuid: PLAYER }), other({ inShop: true }), other({ status: EntityStatus.Draft })],
    });
    expect(save.navs()).toHaveLength(1);
    const renamed = await atStart({
      config: c => Object.assign(findWorkflow(c, L579.toOverlook, WorkflowType.Travel), { workflowGuid: 'newer' }),
    });
    expect(renamed.save.navs()).toEqual([]);
  });

  it('sends the navigation item and no destination, then stands in the new place', async () => {
    const { backend, save, nav, ...w } = await atStart();
    backend.handlers.startProcess = async req => proc({ processGuid: req.processGuid, changes: arrival({ backend, ...w }) });
    const result = await save.travel(save.navs()[0]);

    const [request] = argsOf(backend, 'startProcess') as [Record<string, unknown>];
    expect(request).toMatchObject({
      workflowGuid: contract.actions['toOverlook.travel'].workflowGuid,
      workflowType: WorkflowType.Travel,
      targetInvGuid: nav.inventoryGuid,
      locationInvGuid: LOC,
      quantity: 1,
    });
    expect(request).not.toHaveProperty('targetNodeId');

    expect(result.status).toBe('awarded');
    expect(result.place).toEqual({ key: 'overlook', name: 'Overlook' });
    expect(result.stories).toEqual([{ key: 'theWoodcuttersDream', name: "The Woodcutter's Dream", resourceId: contract.stories.theWoodcuttersDream.resourceId }]);
    // The visit count of the place is not something the player got.
    expect(result.changes.map(c => [c.key, c.delta])).toEqual([['gold', -1], ['theWoodcuttersDream', 1]]);

    expect(argsOf(backend, 'inventoryForLocation')).toEqual([OVERLOOK]);
    expect(save.place).toEqual({ key: 'overlook', name: 'Overlook' });
    expect(save.inventory.list('place').map(i => i.key)).toEqual(['sharpeningStone']);
    expect(save.navs()).toEqual([]);
    expect(save.available().map(a => a.action)).not.toContain('toOverlook.travel');
  });

  it('reads nothing on arrival when another save was opened meanwhile', async () => {
    const { backend, save, saves, ...w } = await atStart();
    backend.handlers.startProcess = async req => {
      await saves.new();
      return proc({ processGuid: req.processGuid, changes: arrival({ backend, saves, ...w }) });
    };
    expect(await save.travel('toOverlook.travel')).toMatchObject({ status: 'awarded', place: { key: 'overlook' } });
    expect(argsOf(backend, 'inventoryForLocation')).toEqual([LOC]);
  });

  it('takes an action key too, and refuses what is not a navigation item', async () => {
    const { backend, save } = await atStart();
    expect((await save.travel('toOverlook.travel')).status).toBe('awarded');
    expect((await rejection(save.travel('wood.buy'))).kind).toBe('precondition');
    expect((await rejection(save.travel('toString'))).kind).toBe('precondition');
    expect(backend.calls.filter(m => m === 'startProcess')).toHaveLength(1);
  });

  it('a refusal leaves the player where they were', async () => {
    const { backend, save } = await atStart();
    backend.handlers.startProcess = async () => {
      throw new BackendError('rejected', 'Travel to this location is not allowed from your current position', { status: 400 });
    };
    const result = await save.travel('toOverlook.travel');
    expect(result).toMatchObject({ status: 'failed', stories: [], reason: { code: 'rejected' } });
    expect(result).not.toHaveProperty('place');
    expect(save.place?.key).toBe('startLocation');
    expect(argsOf(backend, 'inventoryForLocation')).toEqual([LOC]);
  });

  it('travel that takes time moves the player when it is collected', async () => {
    const { backend, save, ...w } = await atStart({
      config: c => Object.assign(findWorkflow(c, L579.toOverlook, WorkflowType.Travel), { durationSecs: 10 }),
    });
    backend.handlers.startProcess = async req =>
      proc({
        processGuid: 'trip',
        status: EntityStatus.Active,
        workflowGuid: req.workflowGuid,
        targetInvGuid: req.targetInvGuid,
        createdOnMs: T0,
      });
    const started = await save.travel('toOverlook.travel');
    expect(started).toMatchObject({ status: 'active', processId: 'trip' });
    expect(started).not.toHaveProperty('place');
    expect(save.place?.key).toBe('startLocation');
    expect(save.navs()).toMatchObject([{ reason: { code: 'in_progress' } }]);
    expect(save.processes).toMatchObject([{ action: 'toOverlook.travel', remaining: 10, due: false }]);

    backend.clockMs = T0 + 10_000;
    backend.handlers.advanceProcess = async id => proc({ processGuid: id, changes: arrival({ backend, save, ...w } as never) });
    const arrived = await save.collect('trip');
    expect(arrived).toMatchObject({ status: 'awarded', place: { key: 'overlook' }, stories: [{ key: 'theWoodcuttersDream' }] });
    expect(save.place?.key).toBe('overlook');
    expect(save.inventory.list('place').map(i => i.key)).toEqual(['sharpeningStone']);
  });

  it('travel that takes turns moves the player when the turn ends', async () => {
    const { backend, save, ...w } = await atStart({
      config: c => {
        c.isTurnBased = true;
        Object.assign(findWorkflow(c, L579.toOverlook, WorkflowType.Travel), { durationTurns: 1 });
      },
    });
    backend.handlers.endTurn = async () => ({
      currentTurn: 1,
      processes: [proc({ processGuid: 'other' }), proc({ processGuid: 'trip', changes: arrival({ backend, save, ...w } as never) })],
    });
    const [other, trip] = await save.endTurn();
    expect(other).not.toHaveProperty('place');
    expect(trip).toMatchObject({ status: 'awarded', place: { key: 'overlook' }, stories: [{ key: 'theWoodcuttersDream' }] });
    expect(argsOf(backend, 'inventoryForLocation')).toEqual([OVERLOOK]);
    expect(save.place?.key).toBe('overlook');
  });
});

describe('calls made at once', () => {
  const movable = (config: GameConfig): void => {
    for (const level of [L579.lumber, L579.axe1]) findResource(config, level).meta = { canTx: 1 };
  };
  const bagLumber = inv({ inventoryGuid: 'bag', resourceLevelId: L579.lumber, quantity: 2, parentInvGuid: PLAYER });
  const lying = [1, 4].map(quantity => inv({ inventoryGuid: `floor-${quantity}`, resourceLevelId: L579.lumber, quantity, parentInvGuid: LOC }));
  const wait = async (w: ReturnType<typeof world>) => {
    const answers: ((p: Partial<Process>) => void)[] = [];
    w.backend.handlers.startProcess = req => new Promise(resolve => answers.push(p => resolve(proc({ processGuid: req.processGuid, ...p }))));
    return { ...w, save: await w.saves.new(), answers, sent: () => w.backend.calls.filter(c => c === 'startProcess').length };
  };

  it('two moves onto one stack add up, however slow the answer to the first is', async () => {
    const w = world({ config: movable, extra: [bagLumber, ...lying] });
    const save = await w.saves.new();
    let held = bagLumber.quantity; // what the server has, which acts at once and answers later
    const answers: (() => void)[] = [];
    const shownAtSend: number[] = [];
    w.backend.handlers.startProcess = req => {
      shownAtSend.push(save.inventory.count('lumber'));
      const row = lying.find(i => i.inventoryGuid === req.targetInvGuid)!;
      held += row.quantity;
      const changes = [change(row, { quantity: 0, qtyChg: -row.quantity }), change(bagLumber, { quantity: held, qtyChg: row.quantity })];
      return new Promise(resolve => answers.push(() => resolve(proc({ processGuid: req.processGuid, procType: ProcessType.IsTransfer, changes }))));
    };
    const moves = Promise.all(lying.map(i => save.pickUp(i.inventoryGuid)));
    for (let left = lying.length; left > 0; left--) {
      await settle();
      answers.pop()!(); // the latest first, when there are several
    }
    expect((await moves).map(r => r.changes.map(c => c.delta))).toEqual([[1], [4]]);
    expect(save.inventory.count('lumber')).toBe(7);
    expect(shownAtSend).toEqual([2, 3]); // the second was not sent before the first was applied
  });

  it('a call made during a trip is checked again on arrival', async () => {
    const axe = inv({ resourceLevelId: L579.axe1, rscType: ResourceType.Gear, parentInvGuid: PLAYER });
    const w = await wait(world({ extra: [axe] }));
    const trip = w.save.travel('toOverlook.travel');
    const harvest = w.save.run('tree.harvest'); // the tree is still on the screen
    await settle();
    expect(w.sent()).toBe(1);
    w.backend.handlers.inventoryForLocation = async () => [];
    const there = inv({ inventoryGuid: 'overlook-guid', resourceLevelId: 30748, rscType: ResourceType.Location });
    w.answers[0]({ changes: [change(there, { qtyChg: 1 }), change(w.row(L579.frono), { parentInvGuid: 'overlook-guid' })] });
    expect((await trip).place?.key).toBe('overlook');
    expect(await harvest).toMatchObject({ status: 'failed', reason: { code: 'target_missing' } });
    expect(w.sent()).toBe(1);
  });

  describe('a run on one of several stacks', () => {
    const stacks = ['first', 'second'].map(inventoryGuid => inv({ inventoryGuid, resourceLevelId: L579.lumber, quantity: 3, parentInvGuid: PLAYER }));
    const usable = (config: GameConfig): void =>
      void Object.assign(findWorkflow(config, L579.wood, WorkflowType.Sell), { resourceLevelId: L579.lumber, workflowType: WorkflowType.Open, specs: [] });
    const firstGone = change(stacks[0], { quantity: 0, qtyChg: -3 });

    it('stays with the one it had at the call', async () => {
      const w = await wait(world({ config: usable, extra: stacks }));
      const buy = w.save.run('wood.buy');
      const open = w.save.run('wood.sell');
      await settle();
      w.answers[0]({ changes: [firstGone] });
      await buy;
      expect(await open).toMatchObject({ status: 'failed', reason: { code: 'target_missing' } });
      expect(w.sent()).toBe(1);
    });

    it('chooses at its turn when the save had to be read again first', async () => {
      const w = world({ config: usable, extra: stacks });
      const save = await w.saves.new();
      w.backend.handlers.startProcess = async () => {
        throw new BackendError('rejected', 'No.', { status: 400 });
      };
      await save.run('wood.buy');
      w.backend.handlers.loadGame = async () => ({ ...w.state, inventory: w.state.inventory.filter(i => i.inventoryGuid !== 'first') });
      w.backend.handlers.startProcess = async req => proc({ processGuid: req.processGuid });
      const twice = await Promise.all([save.run('wood.sell'), save.run('wood.sell')]);
      expect(twice.map(r => r.reason?.code)).toEqual([undefined, 'in_progress']);
      expect(argsOf(w.backend, 'startProcess')).toMatchObject([{ targetInvGuid: 'second' }]);
    });
  });

  it('collect and catchUp wait for their turn too, and a refusal does not hold them up', async () => {
    const running = proc({ processGuid: 'p1', status: EntityStatus.Completed });
    const w = await wait(world({ state: { processes: [running] } }));
    w.backend.handlers.advanceProcess = async id => proc({ processGuid: id });
    const buy = w.save.run('wood.buy');
    const collected = w.save.collect('p1');
    const settled = w.save.catchUp();
    await settle();
    expect(w.backend.calls.slice(-1)).toEqual(['startProcess']);
    w.answers[0]({ status: EntityStatus.Failed, errMsg: 'No.' });
    expect([(await buy).status, (await collected).status, await settled]).toEqual(['failed', 'awarded', []]);
    expect(w.backend.calls.slice(-3)).toEqual(['startProcess', 'advanceProcess', 'catchUp']);
  });

  it('a lost answer rejects its own call only; the next one runs after the re-read', async () => {
    const w = world();
    const save = await w.saves.new();
    let lost = true;
    w.backend.handlers.startProcess = async req => {
      if (!lost) return proc({ processGuid: req.processGuid });
      lost = false;
      throw new BackendError('unreachable', 'Offline.');
    };
    w.backend.calls.length = 0;
    const [first, second] = [rejection(save.run('wood.buy')), save.run('axe.buy')];
    expect((await first).kind).toBe('unreachable');
    expect((await second).status).toBe('awarded');
    expect(w.backend.calls).toEqual(['startProcess', 'loadGame', 'inventoryForLocation', 'startProcess']);
  });

  it('what still waits when another save is opened is not sent', async () => {
    const w = await wait(world());
    const running = w.save.run('wood.buy');
    const waiting = [w.save.run('axe.buy'), w.save.catchUp()].map(rejection);
    await settle();
    await w.saves.new();
    w.answers[0]({});
    expect((await running).status).toBe('awarded');
    expect((await Promise.all(waiting)).map(e => e.kind)).toEqual(['precondition', 'precondition']);
    expect(w.sent()).toBe(1);
    expect(w.backend.calls).not.toContain('catchUp');
  });

  it('nor when it is opened while the save is read again', async () => {
    const w = world();
    const save = await w.saves.new();
    w.backend.handlers.startProcess = async () => {
      throw new BackendError('rejected', 'No.', { status: 400 });
    };
    await save.run('wood.buy');
    const read = w.backend.handlers.inventoryForLocation;
    let opened = false;
    w.backend.handlers.inventoryForLocation = async guid => {
      if (!opened) {
        opened = true;
        await w.saves.new();
      }
      return read(guid);
    };
    expect((await rejection(save.run('wood.buy'))).kind).toBe('precondition');
    expect(w.backend.calls.filter(c => c === 'startProcess')).toHaveLength(1);
  });
});

describe('what is shown while a call runs', () => {
  const OVERLOOK = 'overlook-guid';
  const overlook = inv({ inventoryGuid: OVERLOOK, resourceLevelId: 30748, rscType: ResourceType.Location });
  const stone = inv({ resourceLevelId: L579.stone, parentInvGuid: OVERLOOK });
  type AnySave = Awaited<ReturnType<ReturnType<typeof world>['saves']['new']>>;
  const look = (save: AnySave) => ({
    place: save.place?.key,
    lying: save.inventory.list('place').map(i => i.key).sort(),
    gold: save.inventory.count('gold'),
    navs: save.navs().length,
    running: save.processes.length,
  });

  /** A trip that costs one gold, under way, and every way an answer can end it. */
  async function onTheWay(isTurnBased: boolean) {
    const trip = proc({ processGuid: 'trip', status: EntityStatus.Active, workflowGuid: contract.actions['toOverlook.travel'].workflowGuid, createdOnMs: T0 });
    const w = world({
      config: c => {
        c.isTurnBased = isTurnBased;
        Object.assign(findWorkflow(c, L579.toOverlook, WorkflowType.Travel), { durationSecs: 10 });
      },
      state: { processes: [trip] },
    });
    const save = await w.saves.new();
    w.backend.clockMs = T0 + 10_000;
    const arrived = proc({
      processGuid: 'trip',
      changes: [
        change(w.row(L579.gold), { quantity: 29, qtyChg: -1 }),
        change(overlook, { qtyChg: 1 }),
        change(w.row(L579.frono), { parentInvGuid: OVERLOOK }),
      ],
    });
    w.backend.handlers.startProcess = async () => arrived;
    w.backend.handlers.advanceProcess = async () => arrived;
    w.backend.handlers.catchUp = async () => [arrived];
    w.backend.handlers.endTurn = async () => ({ currentTurn: 1, processes: [arrived] });
    w.backend.handlers.inventoryForLocation = async guid => (guid === OVERLOOK ? [stone] : []);
    return { ...w, save };
  }
  const there = { place: 'overlook', lying: ['sharpeningStone'], gold: 29, navs: 0, running: 0 };

  it.each<[string, (save: AnySave) => Promise<unknown>]>([
    ['a trip', save => save.travel('toOverlook.travel')],
    ['a collected trip', save => save.collect('trip')],
    ['a trip that catchUp settles', save => save.catchUp()],
    ['the end of a turn', save => save.endTurn()],
  ])('%s goes from the old place to the new one in one step', async (name, call) => {
    const { save } = await onTheWay(name === 'the end of a turn');
    const before = look(save);
    expect(before.lying.length).toBeGreaterThan(0);
    expect(await shownDuring(call(save), () => look(save))).toEqual([before, there]);
  });

  it('when the new place cannot be read, the player is there and the next call reads it', async () => {
    const { backend, save } = await onTheWay(false);
    const read = backend.handlers.inventoryForLocation;
    backend.handlers.inventoryForLocation = async () => {
      throw new BackendError('unreachable', 'Offline.');
    };
    const before = look(save);
    expect(await shownDuring(save.collect('trip'), () => look(save))).toEqual([before, { ...there, lying: [] }]);
    backend.handlers.inventoryForLocation = read;
    backend.handlers.loadGame = async () => sampleState({ gameConfigId: 579, inventory: [overlook, inv({ inventoryGuid: PLAYER, resourceLevelId: L579.frono, parentInvGuid: OVERLOOK })] });
    backend.handlers.catchUp = async () => [];
    await save.catchUp();
    expect(look(save)).toMatchObject({ place: 'overlook', lying: ['sharpeningStone'] });
  });

  /** Another tab spent gold, so a start is refused and the save has to be read again. */
  async function behind() {
    const w = world();
    const save = await w.saves.new();
    w.backend.handlers.startProcess = async () => {
      throw new BackendError('rejected', 'No.', { status: 400 });
    };
    await save.run('wood.buy');
    const inventory = w.state.inventory.map(i => (i.resourceLevelId === L579.gold ? { ...i, quantity: 7 } : i));
    w.backend.handlers.loadGame = async () => ({ ...w.state, inventory });
    return { ...w, save };
  }

  it('the place is never empty while the save is read again', async () => {
    const { save } = await behind();
    const before = look(save);
    expect(await shownDuring(save.catchUp(), () => look(save))).toEqual([before, { ...before, gold: 7 }]);
  });

  it('a re-read that gets the save but not the place changes nothing', async () => {
    const { backend, save } = await behind();
    const read = backend.handlers.inventoryForLocation;
    backend.handlers.inventoryForLocation = async () => {
      throw new BackendError('unreachable', 'Offline.');
    };
    const before = look(save);
    expect(await shownDuring(save.catchUp(), () => look(save))).toEqual([before]);
    backend.handlers.inventoryForLocation = read;
    await save.catchUp();
    expect(look(save)).toEqual({ ...before, gold: 7 });
  });
});

describe("on('change')", () => {
  /** What the player had each time a change was told. */
  async function listening() {
    const w = world();
    const save = await w.saves.new();
    const gold = w.row(L579.gold);
    let left = gold.quantity;
    w.backend.handlers.startProcess = async req => {
      left -= 5;
      return proc({ processGuid: req.processGuid, changes: [change(gold, { quantity: left, qtyChg: -5 })] });
    };
    const told: [gold: number, pending: number][] = [];
    const stop = save.on('change', () => told.push([save.inventory.count('gold'), save.pending]));
    return { ...w, save, told, stop };
  }

  it('is told once per answer, when it can be seen, and not after unsubscribing', async () => {
    const { save, told, stop } = await listening();
    const calls = [save.run('wood.buy'), save.run('axe.buy')];
    expect(save.pending).toBe(2);
    await settle();
    expect(told).toEqual([[25, 1], [20, 0]]);
    await Promise.all(calls);
    stop();
    await save.run('wood.buy');
    await settle();
    expect([told.length, save.inventory.count('gold'), save.pending]).toEqual([2, 15, 0]);
  });

  it('gives the listener an object', async () => {
    const { save } = await listening();
    const given: unknown[] = [];
    save.on('change', (...args) => given.push(args));
    await save.run('wood.buy');
    await settle();
    expect(given).toEqual([[{}]]);
  });

  it('is told once for a trip, at the new place', async () => {
    const { save, backend, row } = await listening();
    const there = inv({ inventoryGuid: 'overlook-guid', resourceLevelId: 30748, rscType: ResourceType.Location });
    backend.handlers.startProcess = async req =>
      proc({ processGuid: req.processGuid, changes: [change(there, { qtyChg: 1 }), change(row(L579.frono), { parentInvGuid: 'overlook-guid' })] });
    backend.handlers.inventoryForLocation = async () => [inv({ resourceLevelId: L579.stone, parentInvGuid: 'overlook-guid' })];
    const seen: unknown[] = [];
    save.on('change', () => seen.push([save.place?.key, save.inventory.list('place').length]));
    await save.travel('toOverlook.travel');
    await settle();
    expect(seen).toEqual([['overlook', 1]]);
  });

  it('a refusal changes nothing; the re-read it asks for is told by itself', async () => {
    const { save, backend, told } = await listening();
    const answer = backend.handlers.startProcess;
    backend.handlers.startProcess = async () => {
      throw new BackendError('rejected', 'No.', { status: 400 });
    };
    await save.run('wood.buy');
    await settle();
    expect(told).toEqual([]);
    backend.handlers.startProcess = answer;
    await save.run('wood.buy');
    await settle();
    expect(told).toEqual([[30, 1], [25, 0]]);
  });

  it('a listener that another one stops is not told any more', async () => {
    const { save, told } = await listening();
    let stopLast = (): void => undefined;
    const last: string[] = [];
    save.on('change', () => stopLast());
    stopLast = save.on('change', () => last.push('told'));
    await save.run('wood.buy');
    await settle();
    expect([told.length, last]).toEqual([1, []]);
  });

  it('a listener that throws or calls the save disturbs neither the calls nor the other listeners', async () => {
    const { save, backend } = await listening();
    const others = process.listeners('uncaughtException');
    const thrown: unknown[] = [];
    process.removeAllListeners('uncaughtException').on('uncaughtException', e => thrown.push(e));
    try {
      const inner: Promise<ActionResult<GameContract>>[] = [];
      save.on('change', () => {
        throw new Error('in the page');
      });
      save.on('change', () => {
        if (inner.length === 0) inner.push(save.run('wood.buy'));
      });
      const calls = [save.run('wood.buy'), save.run('axe.buy')];
      expect((await Promise.all(calls)).map(r => r.status)).toEqual(['awarded', 'awarded']);
      expect((await inner[0]).status).toBe('awarded');
      await settle();
    } finally {
      process.removeAllListeners('uncaughtException');
      for (const other of others) process.on('uncaughtException', other);
    }
    expect(thrown).toHaveLength(3); // reported by the platform each time, like any error in a page
    expect(backend.calls.filter(c => c === 'startProcess')).toHaveLength(3);
    expect(save.pending).toBe(0);
  });
});

describe('turn-based games', () => {
  it('endTurn moves the turn, settles processes and counts turns left', async () => {
    const w = world({
      config: c => {
        c.isTurnBased = true;
        Object.assign(findWorkflow(c, L579.sawmill, WorkflowType.Produce), { durationTurns: 2 });
      },
      state: {
        currentTurn: 1,
        processes: [proc({ processGuid: 't1', status: EntityStatus.Active, procType: ProcessType.IsTurnBased, startTurn: 1, totalTurns: 2 })],
      },
    });
    const save = await w.saves.new();
    expect(save.processes[0]).toMatchObject({ remaining: 2, due: false });
    w.backend.handlers.endTurn = async () => ({ currentTurn: 2, processes: [] });
    expect(await save.endTurn()).toEqual([]);
    expect(save.turn).toBe(2);
    expect(save.processes[0]).toMatchObject({ remaining: 1, progress: 0.5 });
  });

  it('endTurn in a real-time game is a precondition error', async () => {
    const save = await world().saves.new();
    expect((await rejection(save.endTurn())).kind).toBe('precondition');
  });
});

describe('opening saves', () => {
  it('loads the latest save and settles it, or starts one when there is none', async () => {
    const w = world();
    await w.saves.latestOrNew();
    expect(w.backend.calls).toEqual(['latestGame', 'getGameConfig', 'newGame', ...PLACE_READS]);
    w.backend.calls.length = w.backend.callArgs.length = 0;
    w.backend.handlers.latestGame = async () => 42;
    await w.saves.latestOrNew();
    expect(w.backend.calls).toEqual(['latestGame', 'loadGame', ...PLACE_READS, 'catchUp']);
  });

  it('only the last opened save can act', async () => {
    const w = world();
    const first = await w.saves.new();
    const second = await w.saves.reset(first.id);
    expect((await rejection(first.run('wood.buy'))).kind).toBe('precondition');
    expect((await second.run('wood.buy')).status).toBe('awarded');
  });

  it('refuses a save of another game', async () => {
    const w = world({ state: { gameConfigId: 8 } });
    expect((await rejection(w.saves.load(42))).message).toMatch(/another game/);
  });
});
