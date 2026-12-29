import { describe, expect, it } from 'vitest';
import { EntityStatus, ProcessType } from '../domain';
import type { Inventory } from '../domain';
import { predictTransfer } from '../predict';
import { LOC, PLAYER, inv, start579, L579 } from '../rules/__tests__/helpers';
import { SaveStore, type Snapshot } from '../state/store';
import { sampleState } from '../testing/fake-backend';

const { config } = start579();
const store = new SaveStore(config, sampleState(), 0);
const at = (...rows: Inventory[]): Snapshot =>
  store.confirmed.with({ byGuid: new Map(rows.map(r => [r.inventoryGuid, Object.freeze(r)])), locationInvGuid: LOC });
const shown = (s: Snapshot) => s.items.map(i => [i.inventoryGuid, i.parentInvGuid, i.quantity, i.pending]);

describe('predictTransfer', () => {
  const stack = (inventoryGuid: string, parentInvGuid: string, quantity: number, more: Partial<Inventory> = {}): Inventory =>
    inv({ inventoryGuid, resourceLevelId: L579.lumber, parentInvGuid, quantity, ...more });
  const move = (view: Snapshot, row: Inventory, quantity = row.quantity) => {
    const request = {
      processGuid: 'guid',
      procType: ProcessType.IsTransfer,
      targetInvGuid: row.inventoryGuid,
      destParentInvGuid: PLAYER,
      playerInvGuid: PLAYER,
      locationInvGuid: LOC,
      quantity,
    };
    const before = JSON.stringify(view.items);
    const after = predictTransfer(view, { row, request }, store.index);
    expect(JSON.stringify(view.items)).toBe(before);
    return shown(after);
  };

  it('a unique thing keeps its id', () => {
    const axe = inv({ inventoryGuid: 'axe', resourceLevelId: L579.axe1, parentInvGuid: LOC });
    expect(move(at(axe), axe)).toEqual([['axe', PLAYER, 1, true]]);
  });

  it('a stack, or part of it, goes onto the one that is there, or becomes a new one', () => {
    const [floor, bag] = [stack('floor', LOC, 3), stack('bag', PLAYER, 2)];
    expect(move(at(floor, bag), floor)).toEqual([['bag', PLAYER, 5, true]]);
    expect(move(at(floor, bag), floor, 1)).toEqual([['floor', LOC, 2, true], ['bag', PLAYER, 3, true]]);
    expect(move(at(floor), floor)).toEqual([['guid', PLAYER, 3, true]]);
    expect(move(at(floor), floor, 1)).toEqual([['floor', LOC, 2, true], ['guid', PLAYER, 1, true]]);
  });

  it('never goes onto a shop row, a used up, unlimited or unfinished one, or another level', () => {
    const floor = stack('floor', LOC, 3);
    const others: Partial<Inventory>[] = [{ inShop: true }, { quantity: 0 }, { quantity: -1 }, { status: EntityStatus.Draft }, { resourceLevelId: L579.wood }];
    for (const other of others) {
      expect(move(at(floor, stack('bag', PLAYER, 2, other)), floor).slice(1)).toEqual([['guid', PLAYER, 3, true]]);
    }
  });
});
