import { describe, expect, it } from 'vitest';
import { EntityStatus, ProcessType, ResourceType, WorkflowType } from '../domain';
import type { Inventory } from '../domain';
import { FAILED_PROCESS_FALLBACK_MESSAGE } from '../domain/process-outcome';
import { LOC, PLAYER, inv, makeView, proc, synthetic } from '../rules/__tests__/helpers';
import { buildConfigIndex } from '../rules/config-index';
import { isMovable, planTransfer, transferRefusal, withoutOtherSide, type TransferKind, type TransferOrder } from '../transfers';

const { config, idx: index } = synthetic();
/** Levels of the synthetic game. The Pebble and the Quest Token (which must stay in the bag) can be moved. */
const LEVEL = { hero: 1001, gold: 1101, stew: 1401, chest: 1601, box: 1701, pebble: 2001, questToken: 2101, machine: 2601, token: 1302, keepsake: 1202 };
// What the game lacks: a chest that can be carried, gear that must stay in the bag, and a token.
const resourceOf = (level: number) => config.resources.find(r => r.levels.some(l => l.resourceLevelId === level))!;
resourceOf(LEVEL.chest).meta = { canTx: 1 };
resourceOf(LEVEL.keepsake).meta = { canTx: 1, noDrop: 1 };
for (const level of resourceOf(LEVEL.token).levels) level.rscType = ResourceType.Token;

describe('transferRefusal', () => {
  const FULL = 'Destination has no space. Needs 1, 0 free of 20.';
  // A server without `errCode` repeats the status it was sent, which is 0, in none of the names of the enum.
  const ECHOED = 0 as EntityStatus;
  const refusal = (partial: Partial<Parameters<typeof proc>[0]>) => transferRefusal(proc({ processGuid: 'p', ...partial }));

  it('is undefined for a move that happened, also with blank texts', () => {
    expect(refusal({ status: EntityStatus.Awarded })).toBeUndefined();
    expect(refusal({ status: EntityStatus.Awarded, errMsg: ' ', errCode: '' })).toBeUndefined();
  });

  it('reads a server that sends only a text', () => {
    expect(refusal({ status: ECHOED, errMsg: FULL })).toEqual({ code: 'rejected', message: FULL });
  });

  it('reads a server that sends a code', () => {
    expect(refusal({ status: EntityStatus.Failed, errCode: 'no_space', errMsg: FULL })).toEqual({ code: 'no_space', message: FULL });
    expect(refusal({ status: ECHOED, errCode: 'no_space' })).toEqual({ code: 'no_space', message: FAILED_PROCESS_FALLBACK_MESSAGE });
  });

  it('has one code for a thing that is not there', () => {
    expect(refusal({ status: EntityStatus.Failed, errCode: 'item_not_found', errMsg: 'Source inventory not found.' })).toEqual({
      code: 'target_missing',
      message: 'Source inventory not found.',
    });
  });

  it('hands on a code it does not know, but not its text, which may not be for players', () => {
    for (const errCode of ['too_heavy', 'transfer_failed']) {
      expect(refusal({ status: EntityStatus.Failed, errCode, errMsg: 'Object reference not set.' })).toEqual({
        code: errCode,
        message: FAILED_PROCESS_FALLBACK_MESSAGE,
      });
    }
  });

  it('a failure without any text still has a message', () => {
    expect(refusal({ status: EntityStatus.Failed })).toEqual({ code: 'rejected', message: FAILED_PROCESS_FALLBACK_MESSAGE });
  });
});

describe('withoutOtherSide', () => {
  const at = (inventoryGuid: string, parentInvGuid: string, qtyChg: number) => ({ ...inv({ resourceLevelId: 1, inventoryGuid, parentInvGuid }), qtyChg });
  const left = (from: string, to: string, ...rows: ReturnType<typeof at>[]) => {
    const request = {
      processGuid: 'p',
      procType: ProcessType.IsTransfer,
      targetInvGuid: 'item',
      destParentInvGuid: to,
      playerInvGuid: PLAYER,
      locationInvGuid: LOC,
      quantity: 3,
    };
    return withoutOtherSide(rows, { row: at('item', from, 0), request }).map(r => [r.inventoryGuid, r.qtyChg]);
  };

  it('into the bag: not the row that left, but everything else', () => {
    for (const from of [LOC, 'crate']) {
      expect(left(from, PLAYER, at('item', from, -3), at('stack', PLAYER, 3))).toEqual([['stack', 3]]);
      expect(left(from, PLAYER, at('item', from, -1), at('item', PLAYER, 1), at('new', LOC, 2))).toEqual([['item', 1], ['new', 2]]);
    }
  });

  it('into the bag: what was there already is told once, and other rows are left alone', () => {
    // The server names both sides in one row when they are the same, and adds the amounts up.
    expect(left('crate', PLAYER, at('item', PLAYER, 6))).toEqual([['item', 3]]);
    expect(left('crate', PLAYER, at('item', 'crate', -3), at('stack', PLAYER, 5))).toEqual([['stack', 5]]);
  });

  it('out of the bag: not the row it went to', () => {
    for (const to of [LOC, 'crate']) {
      expect(left(PLAYER, to, at('item', PLAYER, -3), at('stack', to, 3))).toEqual([['item', -3]]);
      expect(left(PLAYER, to, at('item', PLAYER, -1), at('item', to, 1))).toEqual([['item', -1]]);
    }
  });
});

describe('planTransfer', () => {
  const player = inv({ inventoryGuid: PLAYER, resourceLevelId: LEVEL.hero, parentInvGuid: LOC });
  const bag = (resourceLevelId: number, partial: Partial<Inventory> = {}) => inv({ resourceLevelId, parentInvGuid: PLAYER, ...partial });
  const here = (resourceLevelId: number, partial: Partial<Inventory> = {}) => inv({ resourceLevelId, parentInvGuid: LOC, ...partial });
  const plan = (kind: TransferKind, item: Inventory, others: Inventory[] = [], more: Partial<TransferOrder> = {}) =>
    planTransfer({ kind, item: item.inventoryGuid, ...more }, makeView([player, item, ...others]), index, row => `#${row.resourceLevelId}`, 'guid-1');
  const code = (...args: Parameters<typeof plan>) => {
    const result = plan(...args);
    return 'code' in result ? result.code : 'ok';
  };

  it.each([
    ['pickUp', here(LEVEL.pebble, { quantity: 3 }), WorkflowType.Pickup, PLAYER],
    ['drop', bag(LEVEL.pebble, { quantity: 3 }), WorkflowType.Drop, LOC],
  ] as const)('%s: moves the whole stack, or part of it', (kind, item, workflowType, destParentInvGuid) => {
    const request = {
      processGuid: 'guid-1',
      procType: ProcessType.IsTransfer,
      workflowType,
      targetInvGuid: item.inventoryGuid,
      destParentInvGuid,
      playerInvGuid: PLAYER,
      locationInvGuid: LOC,
      quantity: 3,
    };
    expect(plan(kind, item)).toEqual({ row: item, request });
    expect(plan(kind, item, [], { quantity: 2 })).toEqual({ row: item, request: { ...request, quantity: 2 } });
  });

  describe('with a chest', () => {
    const chest = (partial: Partial<Inventory> = {}) => here(LEVEL.chest, { inventoryGuid: 'crate', ...partial }); // holds 5
    const inside = (resourceLevelId: number, partial: Partial<Inventory> = {}) => inv({ resourceLevelId, parentInvGuid: 'crate', ...partial });
    const into = { chest: 'crate' };

    it.each([
      ['put', bag(LEVEL.pebble, { quantity: 3 }), 'crate'],
      ['take', inside(LEVEL.pebble, { quantity: 3 }), PLAYER],
    ] as const)('%s: moves the whole stack, or part of it', (kind, item, destParentInvGuid) => {
      const request = { workflowType: WorkflowType.Manage, targetInvGuid: item.inventoryGuid, destParentInvGuid, quantity: 3 };
      for (const parentInvGuid of [LOC, PLAYER]) {
        expect(plan(kind, item, [chest({ parentInvGuid })], into)).toMatchObject({ request });
      }
      expect(plan(kind, item, [chest()], { ...into, quantity: 2 })).toMatchObject({ request: { ...request, quantity: 2 } });
    });

    it('put refuses what is not in the bag, take what is not in a chest in reach', () => {
      expect(code('put', here(LEVEL.pebble), [chest()], into)).toBe('target_missing');
      expect(code('take', bag(LEVEL.pebble), [chest()])).toBe('target_missing');
      expect(code('take', inside(LEVEL.pebble, { quantity: 0 }), [chest()])).toBe('target_missing');
      expect(code('take', inside(LEVEL.pebble))).toBe('target_missing');
      expect(code('take', inside(LEVEL.pebble), [chest({ parentInvGuid: 'elsewhere' })])).toBe('target_missing');
    });

    it('put needs a chest in reach that holds things', () => {
      const refused = (...others: Inventory[]) => code('put', bag(LEVEL.pebble), others, into);
      expect(refused()).toBe('destination_not_found');
      expect(refused(chest({ resourceLevelId: LEVEL.box }))).toBe('destination_not_found'); // it has no cap
      expect(refused(chest({ resourceLevelId: LEVEL.machine }))).toBe('destination_not_found');
      expect(refused(chest({ inShop: true }))).toBe('destination_not_found');
      expect(refused(chest({ status: EntityStatus.Draft }))).toBe('destination_not_found'); // under construction
      expect(refused(chest({ parentInvGuid: 'outer' }), here(LEVEL.chest, { inventoryGuid: 'outer' }))).toBe('destination_not_found');
      expect(code('put', bag(LEVEL.pebble), [chest()])).toBe('destination_not_found');
    });

    it('a chest does not go into a chest, nor into itself', () => {
      const carried = bag(LEVEL.chest);
      expect(code('put', carried, [chest()], into)).toBe('not_movable');
      expect(code('put', carried, [], { chest: carried.inventoryGuid })).toBe('not_movable');
      expect(code('take', inside(LEVEL.chest), [chest()])).toBe('not_movable');
    });

    it('looks at the type only: what cannot be dropped can be stored', () => {
      expect(code('drop', bag(LEVEL.keepsake))).toBe('not_movable');
      expect(code('put', bag(LEVEL.keepsake), [chest()], into)).toBe('ok');
      expect(code('take', inside(LEVEL.stew), [chest()])).toBe('ok');
      expect(code('put', bag(LEVEL.questToken), [chest()], into)).toBe('not_movable'); // a quest
    });

    it('a token comes out but does not go in', () => {
      expect(code('put', bag(LEVEL.token), [chest()], into)).toBe('not_movable');
      expect(code('take', inside(LEVEL.token), [chest()])).toBe('ok');
    });

    it('checks the number and the space on the side it goes to', () => {
      expect(code('put', bag(LEVEL.pebble), [chest()], { ...into, quantity: 2 })).toBe('quantity_out_of_range');
      expect(code('take', inside(LEVEL.pebble, { quantity: -1 }), [chest()])).toBe('none_left');
      expect(code('put', bag(LEVEL.pebble, { quantity: 5 }), [chest()], into)).toBe('ok');
      expect(code('put', bag(LEVEL.pebble, { quantity: 5 }), [chest(), inside(LEVEL.stew)], into)).toBe('no_space');
      expect(code('take', inside(LEVEL.pebble), [chest(), bag(LEVEL.stew, { quantity: 10 })])).toBe('no_space');
    });
  });

  it('refuses what is somewhere else, for sale, used up or not finished', () => {
    expect(code('pickUp', bag(LEVEL.pebble))).toBe('target_missing');
    expect(code('drop', here(LEVEL.pebble))).toBe('target_missing');
    expect(code('pickUp', here(LEVEL.pebble, { inShop: true }))).toBe('target_missing');
    expect(code('pickUp', here(LEVEL.pebble, { quantity: 0 }))).toBe('target_missing');
    expect(code('pickUp', here(LEVEL.pebble, { status: EntityStatus.Draft }))).toBe('target_missing');
    expect(code('pickUp', here(LEVEL.pebble, { status: EntityStatus.Deleted }))).toBe('target_missing');
  });

  it('refuses what the game keeps where it is', () => {
    expect(code('pickUp', here(LEVEL.stew))).toBe('not_movable');
    expect(code('pickUp', here(LEVEL.questToken))).toBe('ok');
    expect(code('drop', bag(LEVEL.questToken))).toBe('not_movable');
  });

  it('refuses more than there is, and anything from a stack without a number', () => {
    expect(code('drop', bag(LEVEL.pebble, { quantity: 2 }), [], { quantity: 3 })).toBe('quantity_out_of_range');
    expect(code('drop', bag(LEVEL.pebble, { quantity: -1 }))).toBe('none_left');
  });

  it('refuses a chest with something in it, but only what counts as contents', () => {
    const crate = here(LEVEL.chest, { inventoryGuid: 'crate' });
    const inside = (resourceLevelId: number, partial: Partial<Inventory> = {}) => inv({ resourceLevelId, parentInvGuid: 'crate', ...partial });
    expect(code('pickUp', crate)).toBe('ok');
    expect(code('pickUp', crate, [inside(LEVEL.gold)])).toBe('container_not_empty');
    expect(code('pickUp', crate, [inside(LEVEL.gold, { quantity: 0 })])).toBe('ok');
    expect(code('pickUp', crate, [inside(LEVEL.gold, { status: EntityStatus.Deleted })])).toBe('ok');
    expect(code('pickUp', crate, [inside(LEVEL.box)])).toBe('ok');
    expect(code('drop', { ...crate, parentInvGuid: PLAYER }, [inside(LEVEL.gold)])).toBe('ok');
  });

  it('refuses what the bag has no room for, and says how much there is', () => {
    const nine = bag(LEVEL.stew, { quantity: 9 }); // the hero carries 10
    expect(code('pickUp', here(LEVEL.pebble), [nine])).toBe('ok');
    expect(plan('pickUp', here(LEVEL.pebble, { quantity: 2 }), [nine])).toEqual({
      code: 'no_space',
      message: 'Not enough space: this needs 2 and there is room for 1.',
    });
    expect(code('pickUp', here(LEVEL.pebble, { quantity: 2 }), [nine], { quantity: 1 })).toBe('ok');
  });

  it('an overfull bag takes nothing more, also not what needs no space', () => {
    expect(code('pickUp', here(LEVEL.questToken), [bag(LEVEL.stew, { quantity: 10 })])).toBe('ok');
    expect(code('pickUp', here(LEVEL.questToken), [bag(LEVEL.stew, { quantity: 11 })])).toBe('no_space');
  });
});

describe('planTransfer in a 3D game', () => {
  const in3d = buildConfigIndex({ ...config, is3d: true });
  const player = inv({ inventoryGuid: PLAYER, resourceLevelId: LEVEL.hero, parentInvGuid: LOC });
  const row = (resourceLevelId: number, parentInvGuid: string, partial: Partial<Inventory> = {}) => inv({ inventoryGuid: 'item', resourceLevelId, parentInvGuid, x: 1, y: 2, ...partial });
  const plan = (kind: TransferKind, item: Inventory, more: Partial<TransferOrder> = {}, others: Inventory[] = []) =>
    planTransfer({ kind, item: 'item', ...more }, makeView([player, item, ...others]), in3d, () => 'It', 'guid-1');
  const request = {
    processGuid: 'guid-1', procType: ProcessType.IsTransfer, workflowType: WorkflowType.Manage,
    targetInvGuid: 'item', destParentInvGuid: LOC, playerInvGuid: PLAYER, locationInvGuid: LOC, quantity: 3,
  };
  const point = { locX: 0, locY: -1.5, locZ: 0, locRot: 90 };
  // The game lets the player pick the Pebble up. These two may be moved about, the chest only that.
  resourceOf(LEVEL.pebble).meta = { canTx: 1, canDrag: 1 };
  resourceOf(LEVEL.box).meta = { canDrag: 1 };

  it('drop: with a point, and without one the request is as it was', () => {
    const bag = row(LEVEL.pebble, PLAYER, { quantity: 3 });
    const drop = { ...request, workflowType: WorkflowType.Drop };
    expect(plan('drop', bag, { point })).toStrictEqual({ row: bag, request: { ...drop, ...point } });
    expect(plan('drop', bag, { quantity: 2 })).toStrictEqual({ row: bag, request: { ...drop, quantity: 2 } });
  });

  it('move and unplace: the whole stack, to the place it is at', () => {
    const here = row(LEVEL.pebble, LOC, { quantity: 3 });
    expect(plan('move', here, { point })).toStrictEqual({ row: here, request: { ...request, ...point } });
    expect(plan('unplace', here)).toStrictEqual({ row: here, request: { ...request, unplace: true } });
  });

  it('move and unplace refuse what does not lie at the place', () => {
    for (const kind of ['move', 'unplace'] as const) {
      for (const item of [row(LEVEL.pebble, PLAYER), row(LEVEL.pebble, 'crate'), row(LEVEL.pebble, LOC, { inShop: true }), row(LEVEL.pebble, LOC, { quantity: 0 })]) {
        expect(plan(kind, item, {}, [inv({ inventoryGuid: 'crate', resourceLevelId: LEVEL.chest, parentInvGuid: LOC })])).toEqual({ code: 'target_missing', message: 'That is not here.' });
      }
      expect(plan(kind, row(LEVEL.pebble, LOC, { quantity: -1 }))).toMatchObject({ code: 'none_left' });
    }
  });

  it('a full bag does not matter to them, nor what is in a chest that is moved', () => {
    const full = inv({ resourceLevelId: LEVEL.stew, parentInvGuid: PLAYER, quantity: 11 });
    const inside = inv({ resourceLevelId: LEVEL.gold, parentInvGuid: 'item' });
    expect(plan('move', row(LEVEL.box, LOC), { point }, [full, inside])).toHaveProperty('request');
  });

  it('only what the game lets the player move about, or what stands nowhere yet', () => {
    expect(plan('move', row(LEVEL.stew, LOC), { point })).toEqual({ code: 'not_movable', message: 'It cannot be moved.' });
    expect(plan('unplace', row(LEVEL.stew, LOC))).toEqual({ code: 'not_movable', message: 'It cannot be moved.' });
    const none = { x: null, y: null };
    const allowed = (kind: TransferKind, level: number, at: Partial<Inventory> = {}, idx = in3d) => isMovable(kind, row(level, LOC, at), idx);
    expect([allowed('move', LEVEL.box), allowed('move', LEVEL.box, { x: 0, y: 0 }), allowed('move', LEVEL.stew, { x: 0, y: 0 }), allowed('move', LEVEL.stew, none)]).toEqual([true, true, false, true]);
    expect([allowed('unplace', LEVEL.box), allowed('unplace', LEVEL.box, none), allowed('unplace', LEVEL.stew, none)]).toEqual([true, true, false]);
    expect([allowed('move', LEVEL.box, {}, index), allowed('move', LEVEL.stew, none, index), allowed('unplace', LEVEL.box, {}, index)]).toEqual([false, false, false]);
  });

  it('never a way out or somebody, whatever their mark says', () => {
    const level = in3d.level(LEVEL.box)!;
    const { rscType } = level;
    for (const type of [ResourceType.Navigation, ResourceType.Npc]) {
      level.rscType = type;
      expect(isMovable('move', row(LEVEL.box, LOC), in3d)).toBe(false);
      expect(isMovable('unplace', row(LEVEL.box, LOC), in3d)).toBe(false);
    }
    level.rscType = rscType;
  });
});
