import { describe, expect, it } from 'vitest';
import { EntityStatus, ProcessType, WorkflowType } from '../domain';
import type { Inventory } from '../domain';
import { FAILED_PROCESS_FALLBACK_MESSAGE } from '../domain/process-outcome';
import { LOC, PLAYER, inv, makeView, proc, synthetic } from '../rules/__tests__/helpers';
import { planTransfer, transferOutcome, transferRefusal, type ReadyTransfer, type TransferKind, type TransferOrder } from '../transfers';

const { config, idx: index } = synthetic();
/** Levels of the synthetic game. The Pebble and the Quest Token (which must stay in the bag) can be moved, and so can the chest here. */
const LEVEL = { hero: 1001, gold: 1101, stew: 1401, chest: 1601, box: 1701, pebble: 2001, questToken: 2101 };
config.resources.find(r => r.levels.some(l => l.resourceLevelId === LEVEL.chest))!.meta = { canTx: 1 };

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

describe('transferOutcome', () => {
  const ready = (destParentInvGuid: string): ReadyTransfer => ({
    row: inv({ resourceLevelId: 1 }),
    request: {
      processGuid: 'p',
      procType: ProcessType.IsTransfer,
      targetInvGuid: 'item',
      destParentInvGuid,
      playerInvGuid: PLAYER,
      locationInvGuid: LOC,
      quantity: 3,
    },
  });

  it('is what the bag gained or lost: the quantity asked for', () => {
    expect(transferOutcome(proc({ processGuid: 'p' }), ready(PLAYER))).toEqual({ bagDelta: 3 });
    expect(transferOutcome(proc({ processGuid: 'p' }), ready(LOC))).toEqual({ bagDelta: -3 });
  });

  it('is the reason when the server refused', () => {
    const refused = proc({ processGuid: 'p', status: EntityStatus.Failed, errCode: 'none_left', errMsg: 'None left.' });
    expect(transferOutcome(refused, ready(PLAYER))).toEqual({ code: 'none_left', message: 'None left.' });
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
      message: 'Not enough space: this needs 2, and 1 is free.',
    });
    expect(code('pickUp', here(LEVEL.pebble, { quantity: 2 }), [nine], { quantity: 1 })).toBe('ok');
  });

  it('an overfull bag takes nothing more, also not what needs no space', () => {
    expect(code('pickUp', here(LEVEL.questToken), [bag(LEVEL.stew, { quantity: 10 })])).toBe('ok');
    expect(code('pickUp', here(LEVEL.questToken), [bag(LEVEL.stew, { quantity: 11 })])).toBe('no_space');
  });
});
