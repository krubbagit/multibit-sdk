// Putting things on and taking them off, on a small game written here: a diver whose air tank gives more air.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createSaves } from '../client';
import { generateContract } from '../contract/generate';
import type { GameContract } from '../contract/types';
import { ProcessType, ResourceType, SpecType, WorkflowType } from '../domain';
import type { Inventory, InventoryChange, Process, StartProcessRequest } from '../domain';
import { BackendError, type BackendErrorKind } from '../errors';
import { LOC, PLAYER, inv, proc } from '../rules/__tests__/helpers';
import type { Item, Rollback, Save } from '../save';
import { Snapshot } from '../state/store';
import { deferred, settle } from '../testing/deferred';
import { FakeBackend, sampleState } from '../testing/fake-backend';
import { mapGameConfig } from '../wire-config';

const [AIR, TANK, HAT] = [9002, 9001, 9000];
const L = { reef: 1, diver: 2, tankA: 3, tankB: 4, charm: 5, flask: 6, pump: 7, buddy: 8, chest: 9 };

const level = (resourceLevelId: number, name: string, more: object = {}) => ({ resourceLevelId, level: 1, name, status: 2, workflows: [], tags: [], ...more });
const resource = (rscType: number, name: string, resourceLevel: { resourceLevelId: number }, more: object = {}) => ({
  resourceId: 100 + resourceLevel.resourceLevelId, rscType, name, status: 2, meta: '{"canTx":1}', isUnique: true, resourceLevels: [resourceLevel], ...more,
});
const slotTag = { resourceTagId: 1, tagId: TANK, name: 'Tank', group: 'slot', value: 1 };
const bonus = (value: number) => ({ resourceTagId: 2, affectTagId: AIR, name: 'Air', group: 'custom-attribute', value });
const raw = {
  gameConfigId: 7, organizationId: 19, name: 'Dive', playerRscLvlId: L.diver, isTurnBased: false,
  tags: [
    { tagId: AIR, name: 'Air', group: 'custom-attribute' },
    { tagId: TANK, name: 'Tank', group: 'slot' },
    { tagId: HAT, name: 'Hat', group: 'slot' },
  ],
  resources: [
    resource(ResourceType.Location, 'Reef', level(L.reef, 'Reef')),
    resource(ResourceType.Character, 'Diver', level(L.diver, 'Diver', {
      tags: [{ resourceTagId: 3, tagId: AIR, name: 'Air', group: 'custom-attribute', value: 90, max: 90 }],
      slots: [{ tagId: TANK, tagName: 'Tank', count: 1 }, { tagId: HAT, tagName: 'Hat', count: 1 }],
    })),
    resource(ResourceType.Gear, 'Air tank', level(L.tankA, 'Air tank', { tags: [bonus(60)] }), { tags: [slotTag] }),
    resource(ResourceType.Gear, 'Big tank', level(L.tankB, 'Big tank', { tags: [bonus(60)] }), { tags: [slotTag] }),
    resource(ResourceType.Gear, 'Charm', level(L.charm, 'Charm', { tags: [bonus(20)] })),
    resource(ResourceType.Powerup, 'Flask', level(L.flask, 'Flask', { tags: [slotTag] }), { isUnique: false }),
    resource(ResourceType.Factory, 'Pump', level(L.pump, 'Pump', {
      workflows: [{
        workflowGuid: 'refill', workflowType: WorkflowType.Produce, name: 'Refill', status: 2, durationSecs: 0, durationTurns: 0, cooldown: 0, sysTrigger: 0, autoExec: false, autoAward: true,
        workflowSpecs: [{ specType: SpecType.ModCharAttr, tagId: AIR, tagName: 'Air', tagOperator: '+', quantity: 200 }],
      }],
    })),
    resource(ResourceType.Character, 'Buddy', level(L.buddy, 'Buddy'), { tags: [slotTag] }),
    resource(ResourceType.Chest, 'Chest', level(L.chest, 'Chest', { cap: 9 })),
  ],
};
const contract: GameContract = generateContract(raw);

const thing = (inventoryGuid: string, resourceLevelId: number, more: Partial<Inventory> = {}): Inventory =>
  inv({ inventoryGuid, resourceLevelId, rscType: ResourceType.Gear, parentInvGuid: PLAYER, ...more });
const tankA = (more?: Partial<Inventory>): Inventory => thing('a', L.tankA, { imgPath: 'a.png', ...more });
const tankB = (more?: Partial<Inventory>): Inventory => thing('b', L.tankB, more);
const no = (kind: BackendErrorKind, code?: string): BackendError => new BackendError(kind, `${code ?? kind}.`, { code, ...(kind === 'rejected' ? { status: 400 } : {}) });

/** A request on its way: a start, or `[item, slot]`. The test says when the server acts on it and what comes back. */
interface Sent {
  readonly req: StartProcessRequest | readonly [string, number | undefined];
  /** The server does it, or refuses it, and its answer arrives. */
  ok(): void;
  /** The server does it, or not, and this arrives instead of the answer. */
  fail(error: BackendError, acted?: boolean): void;
}

/** A server that adds what is worn or carried to the most air there can be, and lowers the air to that. */
function server(extra: Inventory[], optimistic: boolean) {
  const start = [
    inv({ inventoryGuid: LOC, resourceLevelId: L.reef, rscType: ResourceType.Location }),
    inv({ inventoryGuid: PLAYER, resourceLevelId: L.diver, rscType: ResourceType.Character, parentInvGuid: LOC }),
    inv({ inventoryGuid: 'pump', resourceLevelId: L.pump, rscType: ResourceType.Factory, parentInvGuid: LOC }),
    ...extra,
  ];
  const rows = new Map(start.map(i => [i.inventoryGuid, i]));
  let air = 90;
  const world = { answers: 'full' as 'full' | 'no stats', get air() { return air; }, set air(value: number) { air = value; } };
  const player = (qtyChg?: number): Inventory => {
    const sources = [...rows.values()]
      .filter(i => i.parentInvGuid === PLAYER && ([L.tankA, L.tankB].includes(i.resourceLevelId) ? i.slotTagId === TANK : i.resourceLevelId === L.charm))
      .map(({ inventoryGuid, resourceLevelId }) => ({ inventoryGuid, resourceLevelId, name: undefined, value: resourceLevelId === L.charm ? 20 : 60 }));
    const max = sources.reduce((sum, s) => sum + s.value, 90);
    air = Math.min(air, max);
    const tag = { resourceTagId: 3, tagId: AIR, name: 'Air', group: 'custom-attribute', value: air, max, ...(sources.length ? { base: 90, sources } : {}), ...(qtyChg === undefined ? {} : { qtyChg }) };
    return { ...rows.get(PLAYER)!, tags: [tag] };
  };
  const wear = (item: Inventory, slotTagId: number | undefined): Inventory[] => {
    const row = rows.get(item.inventoryGuid);
    if (!row) throw new BackendError('rejected', 'No matching record found to update', { status: 400 });
    if (row.slotTagId === slotTagId) return [row]; // nothing changed, so nothing is told of the wearer
    if (slotTagId && [...rows.values()].some(i => i.parentInvGuid === PLAYER && i.slotTagId === slotTagId)) throw no('rejected', 'slot_full');
    const { slotTagId: _, ...off } = row;
    rows.set(row.inventoryGuid, slotTagId === undefined ? off : { ...row, slotTagId });
    return [rows.get(row.inventoryGuid)!, { ...player(), ...(world.answers === 'no stats' && { tags: [] }) }];
  };
  let made = 0;
  const run = (req: StartProcessRequest): Partial<Process> => {
    if (req.procType !== ProcessType.IsTransfer) {
      const before = air;
      air = Infinity;
      const full = player();
      return { changes: [{ ...full, tags: player(full.tags[0].value - before).tags, qtyChg: 0 }] };
    }
    const { targetInvGuid, destParentInvGuid: parentInvGuid, quantity } = req;
    const from = rows.get(targetInvGuid)!;
    const { slotTagId: _, ...row } = from;
    const isStack = row.resourceLevelId === L.flask;
    const onto = isStack ? [...rows.values()].find(i => i.parentInvGuid === parentInvGuid && i.resourceLevelId === L.flask) : undefined;
    const to = onto ? { ...onto, quantity: onto.quantity + quantity } : { ...row, parentInvGuid, ...(isStack && { inventoryGuid: `server-${++made}`, quantity }) };
    const left = { ...from, quantity: row.quantity - quantity }; // what is left of a stack stays on
    if (left.quantity > 0) rows.set(targetInvGuid, left);
    else rows.delete(targetInvGuid);
    rows.set(to.inventoryGuid, to);
    const changes: InventoryChange[] = [{ ...left, qtyChg: -quantity }, { ...to, qtyChg: quantity }, { ...player(), qtyChg: 0 }];
    return { procType: ProcessType.IsTransfer, changes };
  };

  const backend = new FakeBackend();
  const sent: Sent[] = [];
  const request = <T>(req: Sent['req'], act: () => T): Promise<T> => {
    const { promise, resolve, reject } = deferred<T>();
    sent.push({
      req,
      ok: () => {
        try {
          resolve(act());
        } catch (e) {
          reject(e);
        }
      },
      fail: (error, acted = false) => {
        if (acted) act();
        reject(error);
      },
    });
    if (auto.decide) auto.decide(sent[sent.length - 1]);
    else if (!optimistic && auto.on) sent[sent.length - 1].ok();
    return promise;
  };
  const auto = { on: true, decide: undefined as ((sent: Sent) => void) | undefined };
  /** A start that comes twice gets the answer of the first time. */
  const answered = new Map<string, Process>();
  const once = (req: StartProcessRequest): Process => {
    const answer = answered.get(req.processGuid) ?? proc({ processGuid: req.processGuid, ...run(req) });
    answered.set(req.processGuid, answer);
    return answer;
  };
  const atPlace = (i: Inventory): boolean => i.inventoryGuid !== PLAYER && (i.parentInvGuid === LOC || i.parentInvGuid === 'chest');
  const all = (): Inventory[] => [...rows.values()].map(i => (i.inventoryGuid === PLAYER ? player() : i));
  const state = (id: number) => sampleState({ gameStateId: id, inventory: all().filter(i => !atPlace(i)) });
  Object.assign(backend.handlers, {
    startProcess: (req: StartProcessRequest) => request(req, () => once(req)),
    setSlot: (item: Inventory, slotTagId: number | undefined) => request([item.inventoryGuid, slotTagId], () => wear(item, slotTagId)),
    getGameConfig: async () => mapGameConfig(raw),
    newGame: async () => state(42),
    loadGame: async (id: number) => state(id),
    inventoryForLocation: async () => all().filter(atPlace),
  });
  const saves = createSaves(contract, backend, { resume: async () => false }, 'lazy', optimistic);
  return { backend, saves, rows, sent, world, auto };
}

type AnySave = Save<GameContract>;

async function open(extra: Inventory[], optimistic = false) {
  const s = server(extra, optimistic);
  const save: AnySave = await s.saves.new();
  s.backend.calls.length = 0;
  const undone: Rollback[] = [];
  save.on('rollback', u => undone.push(u));
  return { ...s, save, codes: () => undone.map(u => [u.call, u.subject, u.reason.code]), reads: () => s.backend.calls.filter(c => c === 'loadGame').length };
}

const airOf = (save: AnySave) => save.player!.stats!.air!;
const itemOf = (save: AnySave, id: string): Item<GameContract> | undefined =>
  (['player', 'place'] as const).flatMap(where => save.inventory.list(where)).find(i => i.id === id);
/** The slot something is in, with a mark when that is not confirmed. */
const slotOf = (save: AnySave, id: string): string | undefined => {
  const item = itemOf(save, id);
  return item?.slot && `${item.slot.key}${item.pending ? '?' : ''}`;
};
const slots = (save: AnySave) => save.slots().map(s => [s.key, s.name, s.count, s.worn.map(i => i.id), s.fits.map(i => i.id)]);
const code = async (p: Promise<{ reason?: { code: string } }>): Promise<string | undefined> => (await p).reason?.code;
const thrown = (p: Promise<unknown>): Promise<unknown> => p.then(() => 'resolved', (e: BackendError) => [e.kind, e.code]);
const EQUIPPED = { status: 'awarded', quantity: 1, changes: [], stats: [], finished: [], stories: [] };

describe('equip and unequip', () => {
  it('a tank raises the limit of the air and gives none; taking it off lowers both', async () => {
    const { save, sent, world } = await open([tankA()]);
    expect(airOf(save)).toEqual({ value: 90, max: 90 });
    expect(await save.equip(itemOf(save, 'a')!)).toEqual(EQUIPPED);
    expect(sent[0].req).toEqual(['a', TANK]);
    expect(airOf(save)).toEqual({ value: 90, max: 150, base: 90, sources: [{ id: 'a', key: 'airTank', name: 'Air tank', value: 60 }] });
    world.air = 150;
    expect(await save.unequip('a')).toEqual(EQUIPPED);
    expect(sent[1].req).toEqual(['a', undefined]);
    expect([airOf(save), itemOf(save, 'a')!.slot]).toEqual([{ value: 90, max: 90 }, undefined]);
  });

  it('shows the slots by tag, with what is worn and what fits, and marks both on the items', async () => {
    const friend = thing('friend', L.buddy, { rscType: ResourceType.Character });
    const { save, backend } = await open([tankA(), tankB(), thing('charm', L.charm), friend, tankB({ inventoryGuid: 'floor', parentInvGuid: LOC })]);
    expect(slots(save)).toEqual([['hat', 'Hat', 1, [], []], ['tank', 'Tank', 1, [], ['a', 'b']]]);
    const can = () => [...save.inventory.list(), ...save.inventory.list('place'), save.player!].filter(i => i.canEquip).map(i => i.id);
    expect(can()).toEqual(['a', 'b']);
    expect(backend.calls).toEqual([]);
    const before = itemOf(save, 'a')!;
    await save.equip('a', 'tank');
    expect(slots(save)).toEqual([['hat', 'Hat', 1, [], []], ['tank', 'Tank', 1, ['a'], ['b']]]);
    expect(can()).toEqual(['b']);
    const { canEquip: _, ...same } = before;
    expect(itemOf(save, 'a')).toEqual({ ...same, slot: { key: 'tank', name: 'Tank' } });
  });

  it('a list looks through the rows as often for many things as for few', async () => {
    const looks = async (n: number): Promise<number[]> => {
      const things = Array.from({ length: n }, (_, i) => [tankA({ inventoryGuid: `a${i}` }), tankB({ inventoryGuid: `b${i}`, parentInvGuid: LOC })]).flat();
      const counts = [];
      for (const read of [(s: AnySave) => s.inventory.list(), (s: AnySave) => s.inventory.list('place'), (s: AnySave) => s.slots()]) {
        const { save } = await open(things);
        const rows = vi.spyOn(Snapshot.prototype, 'rows');
        read(save);
        counts.push(rows.mock.calls.length);
        rows.mockRestore();
      }
      return counts;
    };
    expect(await looks(40)).toEqual(await looks(2));
  });

  it('a contract made before slots has no keys for them, and works', async () => {
    const { slots: _, ...older } = contract;
    const { backend } = server([tankA()], false);
    const save = await createSaves(older as GameContract, backend, { resume: async () => false }).new();
    expect((await save.equip('a')).status).toBe('awarded');
    expect(save.slots()[1]).toMatchObject({ key: undefined, name: 'Tank', worn: [{ id: 'a', slot: { key: undefined, name: 'Tank' } }] });
  });

  it('refuses on the spot, without a request, what the rules do not allow', async () => {
    const { save, sent } = await open([tankA(), tankB(), thing('charm', L.charm), tankB({ inventoryGuid: 'floor', parentInvGuid: LOC })]);
    await save.equip('a');
    const codes = [save.equip('b'), save.equip('a'), save.equip('charm'), save.equip('floor'), save.equip('b', 'hat'), save.unequip('b'), save.unequip('nothing')];
    expect(await Promise.all(codes.map(code))).toEqual([
      'slot_full', 'already_equipped', 'item_does_not_fit', 'target_missing', 'item_does_not_fit', 'not_equipped', 'target_missing',
    ]);
    expect(sent).toHaveLength(1);
    expect(await thrown(save.equip('b', 'tnak'))).toEqual(['precondition', undefined]);
    expect(await thrown(save.equip('b', 'toString'))).toEqual(['precondition', undefined]);
  });

  it('a worn tank that is dropped is off, and its air is gone with it', async () => {
    const { save, world } = await open([tankA({ slotTagId: TANK })]);
    world.air = 150;
    await save.catchUp();
    expect((await save.drop('a')).changes).toEqual([{ key: 'airTank', name: 'Air tank', delta: -1 }]);
    expect([itemOf(save, 'a')!.where, itemOf(save, 'a')!.slot, airOf(save)]).toEqual(['place', undefined, { value: 90, max: 90 }]);
  });

  it('something that needs no slot counts while it is carried', async () => {
    const { save } = await open([thing('charm', L.charm, { parentInvGuid: LOC })]);
    await save.pickUp('charm');
    expect(airOf(save).max).toBe(110);
    await save.drop('charm');
    expect(airOf(save)).toEqual({ value: 90, max: 90 });
  });

  it('a refusal by the server is failed with its code, and the save is read before the next call', async () => {
    const { save, rows, reads } = await open([tankA(), tankB()]);
    rows.set('b', tankB({ slotTagId: TANK })); // another tab
    expect(await save.equip('a')).toMatchObject({ status: 'failed', reason: { code: 'slot_full' }, quantity: 0 });
    expect(reads()).toBe(0);
    expect(await code(save.equip('a'))).toBe('slot_full');
    expect([reads(), slotOf(save, 'b')]).toEqual([1, 'tank']);
  });

  it('is sent after the calls before it, and checked again then', async () => {
    const { save, sent, auto } = await open([tankA(), tankB()]);
    auto.on = false;
    const calls = [save.drop('a'), save.equip('b'), save.equip('a')];
    expect(await code(calls[2])).toBe('in_progress');
    expect(sent).toHaveLength(1);
    sent[0].ok();
    await settle();
    expect(sent[1].req).toEqual(['b', TANK]);
    expect([itemOf(save, 'b')!.pending, itemOf(save, 'b')!.slot]).toEqual([undefined, undefined]);
    sent[1].ok();
    expect((await calls[1]).status).toBe('awarded');
  });

  it("tells 'change' once", async () => {
    const { save } = await open([tankA()]);
    let told = 0;
    save.on('change', () => told++);
    await save.equip('a');
    await settle();
    expect(told).toBe(1);
  });

  it('goes to the place another tab took the player to', async () => {
    const { save, rows, backend } = await open([tankA(), inv({ inventoryGuid: 'cave', resourceLevelId: L.reef, rscType: ResourceType.Location, name: 'Cave' })]);
    rows.set(PLAYER, { ...rows.get(PLAYER)!, parentInvGuid: 'cave' });
    backend.handlers.inventoryForLocation = async guid => (guid === 'cave' ? [thing('pearl', L.charm, { parentInvGuid: 'cave' })] : []);
    await save.equip('a');
    expect([save.place?.name, save.inventory.list('place').map(i => i.id)]).toEqual(['Cave', ['pearl']]);
  });
});

describe('equip without `optimistic`, when the answer does not tell', () => {
  it.each<BackendErrorKind>(['unreachable', 'server', 'invalid-response'])('lost (%s): unconfirmed; the same call again does no harm', async kind => {
    const { save, sent, auto } = await open([tankA()]);
    auto.on = false;
    for (const [call, again] of [[() => save.equip('a'), 'already_equipped'], [() => save.unequip('a'), 'not_equipped']] as const) {
      for (const acted of [false, true]) {
        const lost = thrown(call());
        sent[sent.length - 1].fail(no(kind), acted);
        expect(await lost).toEqual([kind, 'unconfirmed']);
      }
      const { length } = sent;
      expect([await code(call()), sent.length]).toEqual([again, length]);
    }
  });

  it('a 400 without a code: the save tells whether it happened', async () => {
    const { save, sent, auto, reads } = await open([tankA()]);
    auto.on = false;
    for (const [acted, result] of [[false, { status: 'failed', reason: { code: 'rejected' } }], [true, EQUIPPED]] as const) {
      const call = save.equip('a');
      sent[sent.length - 1].fail(no('rejected'), acted);
      expect(await call).toMatchObject(result);
    }
    expect([reads(), slotOf(save, 'a'), airOf(save).max]).toEqual([2, 'tank', 150]);
  });

  it.each([false, true])('when the thing is gone: nothing to put on, and nothing to take off (optimistic: %s)', async optimistic => {
    const { save, sent, rows, reads, codes } = await open([tankA(), tankB({ slotTagId: TANK })], optimistic);
    const calls = [save.unequip('b'), ...(optimistic ? [save.equip('a')] : [])];
    rows.clear();
    for (const row of [inv({ inventoryGuid: LOC, resourceLevelId: L.reef }), inv({ inventoryGuid: PLAYER, resourceLevelId: L.diver, parentInvGuid: LOC })]) rows.set(row.inventoryGuid, row);
    if (optimistic) sent[0].ok();
    expect(await calls[0]).toEqual(EQUIPPED);
    expect(await code(calls[1] ?? save.equip('a'))).toBe('target_missing');
    expect([reads(), codes()]).toEqual([1, optimistic ? [['equip', 'a', 'target_missing']] : []]);
  });

  it('refused as gone at the first attempt: told in words of the SDK', async () => {
    for (const optimistic of [false, true]) {
      const { save, sent, rows } = await open([tankA()], optimistic);
      rows.delete('a');
      const call = save.equip('a');
      if (optimistic) sent[0].ok();
      expect(await call).toMatchObject({ status: 'failed', reason: { code: 'target_missing', message: 'You do not carry that.' } });
    }
  });
});

describe('equip with `optimistic`', () => {
  it('shows the slot at once and the new limit with the answer', async () => {
    const { save, sent, codes } = await open([tankA()], true);
    let told = 0;
    save.on('change', () => told++);
    const call = save.equip('a');
    expect([slotOf(save, 'a'), slots(save)[1], itemOf(save, 'a')!.canEquip, airOf(save)]).toEqual(['tank?', ['tank', 'Tank', 1, ['a'], []], undefined, { value: 90, max: 90 }]);
    sent[0].ok();
    expect(await call).toEqual(EQUIPPED);
    await settle();
    expect([slotOf(save, 'a'), airOf(save).max, told, codes()]).toEqual(['tank', 150, 2, []]);
  });

  it('two for one slot: the second is refused at the call', async () => {
    const { save, sent, codes } = await open([tankA(), tankB()], true);
    void save.equip('a');
    expect(await code(save.equip('b'))).toBe('slot_full');
    expect([sent.length, codes()]).toEqual([1, []]);
  });

  it('a unique thing that is still being picked up', async () => {
    const { save, sent } = await open([tankA({ parentInvGuid: LOC })], true);
    const calls = [save.pickUp('a'), save.equip('a')];
    expect(slotOf(save, 'a')).toBe('tank?');
    sent[0].ok();
    await calls[0];
    await settle();
    expect([sent[1].req, slotOf(save, 'a')]).toEqual([['a', TANK], 'tank?']);
    sent[1].ok();
    expect((await calls[1]).status).toBe('awarded');
    expect([slotOf(save, 'a'), airOf(save).max]).toEqual(['tank', 150]);
  });

  it('a stack that is still being picked up is sent with the id of the server', async () => {
    const { save, sent } = await open([thing('flasks', L.flask, { parentInvGuid: LOC, quantity: 3, rscType: ResourceType.Powerup })], true);
    void save.pickUp('flasks');
    const [stack] = save.inventory.list();
    const equip = save.equip(stack);
    expect(slotOf(save, stack.id)).toBe('tank?');
    sent[0].ok();
    await settle();
    expect(sent[1].req).toEqual(['server-1', TANK]);
    sent[1].ok();
    expect((await equip).status).toBe('awarded');
    expect(slots(save)[1]).toEqual(['tank', 'Tank', 1, ['server-1'], []]);
    void save.unequip(stack);
    expect(sent[2].req).toEqual(['server-1', undefined]);
  });

  it('when the pick-up is refused both are taken back, in order', async () => {
    const { save, sent, codes } = await open([tankA({ parentInvGuid: LOC })], true);
    const calls = [save.pickUp('a'), save.equip('a')];
    sent[0].fail(no('rejected', 'write_forbidden'));
    expect(await Promise.all(calls.map(code))).toEqual(['write_forbidden', 'target_missing']);
    expect([sent.length, codes(), slotOf(save, 'a')]).toEqual([1, [['pickUp', 'a', 'write_forbidden'], ['equip', 'a', 'target_missing']], undefined]);
  });

  it('a swap is two calls, with no need to wait', async () => {
    const { save, sent } = await open([tankA({ slotTagId: TANK }), tankB()], true);
    const calls = [save.unequip('a'), save.equip('b')];
    expect([slotOf(save, 'a'), slotOf(save, 'b')]).toEqual([undefined, 'tank?']);
    sent[0].ok();
    await calls[0];
    await settle();
    expect([sent[1].req, airOf(save).max]).toEqual([['b', TANK], 90]);
    sent[1].ok();
    await calls[1];
    expect([slotOf(save, 'a'), slotOf(save, 'b'), airOf(save).sources!.map(s => s.id)]).toEqual([undefined, 'tank', ['b']]);
  });

  it('a refusal takes the slot back, after the save was read again', async () => {
    const { save, sent, rows, codes, reads } = await open([tankA(), tankB()], true);
    const call = save.equip('a');
    rows.set('b', tankB({ slotTagId: TANK })); // another tab
    sent[0].ok();
    expect(await code(call)).toBe('slot_full');
    expect([slotOf(save, 'a'), slotOf(save, 'b'), airOf(save).max, reads(), codes()]).toEqual([undefined, 'tank', 150, 1, [['equip', 'a', 'slot_full']]]);
  });

  describe('when an answer is lost', () => {
    beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
    afterEach(() => void vi.useRealTimers());
    const wait = async (ms = 0): Promise<void> => void (await vi.advanceTimersByTimeAsync(ms));

    it('the same is sent again, and the save read after it: its answer lacks the new limit', async () => {
      const { save, sent, reads, codes } = await open([tankA()], true);
      const call = save.equip('a');
      sent[0].fail(no('unreachable'), true);
      await wait(1000);
      expect([sent[1].req, slotOf(save, 'a'), reads()]).toEqual([['a', TANK], 'tank?', 0]);
      sent[1].ok();
      expect(await call).toEqual(EQUIPPED);
      expect([slotOf(save, 'a'), airOf(save).max, reads(), codes()]).toEqual(['tank', 150, 1, []]);
    });

    it('that read fails: it is on all the same, and the next call reads first', async () => {
      const { save, sent, backend, reads } = await open([tankA(), tankB()], true);
      const load = backend.handlers.loadGame;
      const call = save.equip('a');
      sent[0].fail(no('unreachable'), true);
      await wait(1000);
      backend.handlers.loadGame = async () => {
        throw no('unreachable');
      };
      sent[1].ok();
      expect(await call).toEqual(EQUIPPED);
      expect([slotOf(save, 'a'), airOf(save).max]).toEqual(['tank', 90]);
      backend.handlers.loadGame = load;
      expect(await code(save.equip('b'))).toBe('slot_full');
      expect([airOf(save).max, reads(), sent.length]).toEqual([150, 2, 2]);
    });

    it.each<[string, boolean, string | undefined]>([
      ['is not on: failed with the reason of the server', false, 'slot_full'],
      ['is on: it happened', true, undefined],
    ])('the repeat is refused, and it %s', async (_, isOn, reason) => {
      const { save, sent, codes, reads } = await open([tankA()], true);
      const call = save.equip('a');
      sent[0].fail(no('server'), isOn);
      await wait(1000);
      sent[1].fail(no('rejected', 'slot_full'));
      expect(await code(call)).toBe(reason);
      expect([slotOf(save, 'a'), reads(), codes()]).toEqual(isOn ? ['tank', 1, []] : [undefined, 1, [['equip', 'a', 'slot_full']]]);
    });

    it('taken off, and by the time of the repeat it is used up: done', async () => {
      const { save, sent, rows, codes } = await open([tankA({ slotTagId: TANK })], true);
      const call = save.unequip('a');
      sent[0].fail(no('unreachable'), true);
      rows.delete('a');
      await wait(1000);
      sent[1].ok();
      expect(await call).toEqual(EQUIPPED);
      expect([itemOf(save, 'a'), codes()]).toEqual([undefined, []]);
    });

    it('no attempt is answered and the save cannot be read: throws as unconfirmed', async () => {
      const { save, sent, backend, codes } = await open([tankA()], true);
      backend.handlers.loadGame = async () => {
        throw no('unreachable');
      };
      const call = thrown(save.equip('a'));
      for (let i = 0; i < 6; i++) {
        sent[i].fail(no('unreachable'));
        await wait(16_000);
      }
      expect(await call).toEqual(['unreachable', 'unconfirmed']);
      expect([sent.length, slotOf(save, 'a'), codes()]).toEqual([6, undefined, [['equip', 'a', 'unconfirmed']]]);
    });

    it('a busy save is asked again', async () => {
      const { save, sent, reads } = await open([tankA()], true);
      const call = save.equip('a');
      sent[0].fail(no('rejected', 'SaveBusy'));
      await wait(1000);
      sent[1].ok();
      expect(await call).toEqual(EQUIPPED);
      expect([airOf(save).max, reads()]).toEqual([150, 0]);
    });
  });
});

/** The recipe of the README: the page counts the air down, and the server is not told. */
describe.each([false, true])('a countdown the page owns (optimistic: %s)', optimistic => {
  const dive = async () => {
    const w = await open([tankA(), tankB()], optimistic);
    const { save, sent } = w;
    let { value: air, max } = airOf(save);
    const said: string[] = [];
    const say = (text: string) => said.push(text);
    save.on('change', () => {
      max = save.player?.stats?.air?.max ?? max;
      air = Math.min(air, max);
    });
    const answered = async <T>(call: Promise<T>): Promise<T> => {
      if (optimistic && !w.auto.decide) sent[sent.length - 1].ok();
      return call; // nothing in between: the page goes on as soon as the call has ended
    };
    return {
      ...w,
      answered,
      said,
      gauge: () => [air, max],
      breathe: (seconds: number) => void (air = Math.max(0, air - seconds)),
      equip: (id: string) => answered(save.equip(id)),
      unequip: (id: string) => answered(save.unequip(id)),
      refill: async () => {
        try {
          const result = await answered(save.run('pump.refill'));
          if (result.status === 'awarded') air = max;
          else if (result.reason) say(result.reason.message);
          return result;
        } catch (e) {
          return void say((e as Error).message);
        }
      },
    };
  };

  it("'change' is told before the caller goes on, so the limit is the new one by then", async () => {
    const { save, answered } = await dive();
    const log: string[] = [];
    save.on('change', () => log.push(`change ${airOf(save).max}`));
    await answered(save.equip('a').then(() => log.push('caller')));
    expect(log.slice(-2)).toEqual(['change 150', 'caller']);
  });

  it('an answer without the stats of the player leaves the limit as it was', async () => {
    const d = await dive();
    await d.equip('a');
    d.world.answers = 'no stats';
    await d.unequip('a');
    expect([d.save.player!.stats, d.gauge()]).toEqual([undefined, [90, 150]]);
    d.world.answers = 'full';
    await d.equip('b');
    expect(d.gauge()).toEqual([90, 150]);
  });

  it('a tank raises the limit only; taking it off costs what no longer fits', async () => {
    const d = await dive();
    d.breathe(10);
    await d.equip('a');
    expect(d.gauge()).toEqual([80, 150]);
    await d.refill();
    expect(d.gauge()).toEqual([150, 150]);
    d.breathe(20);
    await d.unequip('a');
    expect(d.gauge()).toEqual([90, 90]);
    d.breathe(50);
    await d.equip('b');
    await d.unequip('b');
    expect(d.gauge()).toEqual([40, 90]);
  });

  it('a swap leaves what the smaller limit in between allows', async () => {
    const d = await dive();
    await d.equip('a');
    await d.refill();
    await d.unequip('a');
    await d.equip('b');
    expect(d.gauge()).toEqual([90, 150]);
    expect(airOf(d.save).value).toBe(90);
  });

  it('a refill works while the server believes that the air is full: it is awarded, and tells of no change', async () => {
    const d = await dive();
    await d.equip('a');
    await d.refill();
    d.breathe(100);
    expect([d.gauge(), airOf(d.save).value]).toEqual([[50, 150], 150]);
    expect(await d.refill()).toMatchObject({ status: 'awarded', stats: [] });
    expect(d.gauge()).toEqual([150, 150]);
  });

  it.each([['ran', true], ['did not run', false]])('a refill whose answer is lost leaves the air alone, and the player can do it again: it %s', async (_, acted) => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      const d = await dive();
      await d.equip('a');
      await d.refill();
      d.breathe(100);
      d.sent.length = 0;
      d.auto.decide = one => one.fail(no('unreachable'), acted);
      const lost = d.refill();
      await vi.advanceTimersByTimeAsync(31_000);
      await lost;
      expect(d.said).toEqual(['The connection was lost, so it is not known whether this happened.']);
      expect([d.gauge(), airOf(d.save).value]).toEqual([[50, 150], 150]); // the server was full before: its number tells nothing
      expect(new Set(d.sent.map(one => (one.req as StartProcessRequest).processGuid)).size).toBe(1); // never a second refill by itself
      d.auto.decide = one => one.ok();
      await d.refill();
      expect(d.gauge()).toEqual([150, 150]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe.each([false, true])('whatever gets lost, the page ends up with what the server has (optimistic: %s)', optimistic => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => void vi.useRealTimers());

  it('random calls, with random failures before and after the server acted', async () => {
    let seed = 20261228;
    const random = (n: number): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor((seed / 2 ** 32) * n);
    };
    const pick = <T>(from: readonly T[]): T => from[random(from.length)];
    const seen = { lost: 0, repeated: 0, failed: 0, awarded: 0 };

    for (let round = 0; round < 60; round++) {
      const floor = { parentInvGuid: LOC };
      const { save, sent, rows, auto, world } = await open(
        [tankA(), tankB(floor), thing('charm', L.charm, floor), thing('flasks', L.flask, { ...floor, quantity: 5, rscType: ResourceType.Powerup })],
        optimistic,
      );
      const errors: unknown[] = [];
      auto.decide = one => {
        const isStart = !Array.isArray(one.req);
        const isTransfer = isStart && (one.req as StartProcessRequest).procType === ProcessType.IsTransfer;
        const chance = random(10);
        if (chance < 5) return one.ok();
        seen.lost++;
        const acted = chance >= 7 && canAct(one);
        if (chance === 5) one.fail(no('rejected', 'SaveBusy'));
        else if (chance === 9 && (isTransfer || !isStart)) one.fail(no('rejected'), acted);
        else one.fail(no(pick(['unreachable', 'server', 'invalid-response'])), acted);
      };
      /** An equip that the server would refuse cannot have happened. */
      const canAct = ({ req }: Sent): boolean => {
        if (!Array.isArray(req)) return true;
        const [guid, slot] = req as readonly [string, number | undefined];
        return rows.has(guid) && (!slot || ![...rows.values()].some(i => i.inventoryGuid !== guid && i.parentInvGuid === PLAYER && i.slotTagId === slot));
      };

      const calls: Promise<unknown>[] = [];
      for (let n = 0; n < 8; n++) {
        const item = pick([...save.inventory.list(), ...save.inventory.list('place').filter(i => i.canPickUp)]);
        const options = item.quantity > 1 && random(2) ? { quantity: 1 } : {};
        const make = item.where === 'place' ? () => save.pickUp(item, options) : pick([() => save.equip(item), () => save.unequip(item), () => save.drop(item, options)]);
        const call = make().then(result => void seen[result.status === 'awarded' ? 'awarded' : 'failed']++, e => void errors.push(e));
        calls.push(call);
        if (random(2)) await vi.advanceTimersByTimeAsync(pick([0, 1000, 40_000]));
      }
      while (save.pending > 0) await vi.advanceTimersByTimeAsync(40_000);
      await Promise.all(calls);

      expect(errors.filter(e => !(e instanceof BackendError))).toEqual([]);
      const things = (['player', 'place'] as const).flatMap(where => save.inventory.list(where));
      expect([...things, save.player!].filter(i => i.pending)).toEqual([]);
      const mine = things.filter(i => i.id !== 'pump').map(i => [i.id, i.where, i.quantity, i.slot?.key]).sort();
      const theirs = [...rows.values()]
        .filter(i => ![LOC, PLAYER, 'pump'].includes(i.inventoryGuid))
        .map(i => [i.inventoryGuid, i.parentInvGuid === PLAYER ? 'player' : 'place', i.quantity, i.slotTagId && 'tank'])
        .sort();
      expect([round, mine]).toEqual([round, theirs]);
      const worn = [...rows.values()].some(i => i.slotTagId === TANK && i.resourceLevelId !== L.flask);
      expect(airOf(save).max).toBe(90 + (worn ? 60 : 0) + (rows.get('charm')!.parentInvGuid === PLAYER ? 20 : 0));
      expect(airOf(save).value).toBe(world.air);
      const starts = sent.flatMap(({ req }) => ('processGuid' in req ? [req.processGuid] : []));
      seen.repeated += starts.length - new Set(starts).size;
    }
    // Enough of everything happened for this to mean something.
    expect(Math.min(seen.lost, seen.awarded, seen.failed)).toBeGreaterThan(30);
    if (optimistic) expect(seen.repeated).toBeGreaterThan(30);
  });
});
