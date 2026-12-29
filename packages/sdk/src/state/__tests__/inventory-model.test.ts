import { describe, expect, it } from 'vitest';
import { EntityStatus, ResourceType } from '../../domain';
import type { Inventory, InventoryChange } from '../../domain';
import { applyChanges, modelFromState, replaceLocation } from '../inventory-model';
import { LOC, PLAYER, inv } from '../../rules/__tests__/helpers';

const P = PLAYER;
const state = (items: Inventory[]) => ({ gameStateId: 1, gameConfigId: 1, currentTurn: 0, inventory: items, processes: [] });
const change = (i: Inventory, extra: Partial<InventoryChange> = {}): InventoryChange => ({ ...i, ...extra });
const get = (m: ReturnType<typeof modelFromState>, guid: string) => m.byGuid.get(guid);

const player = inv({ inventoryGuid: P, resourceLevelId: 10, rscType: ResourceType.Character, parentInvGuid: LOC });
const location = inv({ inventoryGuid: LOC, resourceLevelId: 11, rscType: ResourceType.Location });
const gold = inv({ inventoryGuid: 'gold', resourceLevelId: 20, quantity: 30, parentInvGuid: P });
const wood = inv({ inventoryGuid: 'wood', resourceLevelId: 21, quantity: 1, parentInvGuid: LOC });
const base = () => modelFromState(state([location, player, gold, wood]));

describe('modelFromState', () => {
  it('indexes every row by guid', () => {
    const m = base();
    expect([...m.byGuid.keys()]).toEqual([LOC, P, 'gold', 'wood']);
  });
});

describe('replaceLocation', () => {
  it('drops old location rows, keeps the player, the player bag and global rows, and adds the new rows', () => {
    const global = inv({ inventoryGuid: 'shop', resourceLevelId: 30, inShop: true });
    const m = modelFromState(state([location, player, gold, global, wood]));
    const fresh = [inv({ inventoryGuid: 'tree', resourceLevelId: 40, parentInvGuid: LOC }), { ...player }];
    const next = replaceLocation(m, LOC, fresh, P);
    expect([...next.byGuid.keys()].sort()).toEqual([LOC, P, 'gold', 'shop', 'tree'].sort());
  });

  it('keeps a quantity-0 designer slot (needed for Build to appear)', () => {
    const slot = inv({ inventoryGuid: 'slot', resourceLevelId: 50, quantity: 0, parentInvGuid: LOC });
    const next = replaceLocation(base(), LOC, [slot], P);
    expect(get(next, 'slot')?.quantity).toBe(0);
  });

  describe('with chests', () => {
    const chest = (inventoryGuid: string, parentInvGuid: string | undefined) =>
      inv({ inventoryGuid, resourceLevelId: 91, rscType: ResourceType.Chest, parentInvGuid });
    const coin = (parentInvGuid: string) => inv({ inventoryGuid: `coin in ${parentInvGuid}`, resourceLevelId: 92, parentInvGuid });
    const kept = (...rows: Inventory[]) => {
      const m = modelFromState(state([location, player, ...rows]));
      return [...replaceLocation(m, LOC, [], P).byGuid.keys()].filter(guid => guid !== LOC && guid !== P);
    };

    it('keeps what is in a carried chest, and in a chest inside that one', () => {
      expect(kept(coin('inner'), chest('inner', 'outer'), chest('outer', P), coin('outer'))).toEqual([
        'coin in inner', 'inner', 'outer', 'coin in outer',
      ]);
    });

    it('drops what is in a chest at the place that was left', () => {
      expect(kept(chest('crate', LOC), coin('crate'))).toEqual([]);
      expect(kept(coin('a chest nobody knows'))).toEqual([]);
    });

    it('drops what hangs under a row without a parent, as the place itself is', () => {
      expect(kept(chest('stall', undefined), coin('stall'))).toEqual(['stall']);
    });

    it('is not caught in a ring of rows that hold each other', () => {
      expect(kept(chest('self', 'self'), coin('self'), chest('a', 'b'), chest('b', 'a'))).toEqual([]);
    });
  });

  it('does not mutate the previous model', () => {
    const m = base();
    replaceLocation(m, LOC, [], P);
    expect(m.byGuid.has('wood')).toBe(true);
  });
});

describe('applyChanges', () => {
  it('replaces quantity absolutely: qtyChg is display only', () => {
    const r = applyChanges(base(), [change({ ...gold, quantity: 5 }, { qtyChg: -25 })], P, LOC);
    expect(get(r, 'gold')?.quantity).toBe(5);
    const again = applyChanges(r, [change({ ...gold, quantity: 5 }, { qtyChg: -25 })], P, LOC);
    expect(get(again, 'gold')?.quantity).toBe(5); // idempotent re-apply
  });

  it('removes a row at quantity 0, and only that one', () => {
    const r = applyChanges(base(), [change({ ...wood, quantity: 0 })], P, LOC);
    expect(get(r, 'wood')).toBeUndefined();
    expect([...r.byGuid.keys()]).toEqual([LOC, P, 'gold']);
  });

  it('keeps the current place at quantity 0, which only means that the player never came there', () => {
    const r = applyChanges(base(), [change({ ...location, quantity: 0 }, { qtyChg: 0 })], P, LOC);
    expect(get(r, LOC)?.quantity).toBe(0);
    expect(get(applyChanges(base(), [change({ ...location, status: EntityStatus.Deleted })], P, LOC), LOC)).toBeUndefined();
  });

  it('removes a Deleted row whatever its quantity', () => {
    const r = applyChanges(base(), [change({ ...wood, quantity: 4, status: EntityStatus.Deleted })], P, LOC);
    expect(get(r, 'wood')).toBeUndefined();
  });

  it('keeps an unlimited (negative) stack', () => {
    const shop = inv({ inventoryGuid: 'infinite', resourceLevelId: 60, quantity: -1, inShop: true });
    const r = applyChanges(base(), [change(shop)], P, LOC);
    expect(get(r, 'infinite')?.quantity).toBe(-1);
  });

  it('adds a new stack to the scope of its parent', () => {
    const lore = inv({ inventoryGuid: 'lore', resourceLevelId: 70, parentInvGuid: P });
    const r = applyChanges(base(), [change(lore, { qtyChg: 1 })], P, LOC);
    expect(r.byGuid.size).toBe(5);
    expect(get(r, 'lore')?.parentInvGuid).toBe(P);
  });

  it('moves a row between scopes (pickup)', () => {
    const r = applyChanges(base(), [change({ ...wood, parentInvGuid: P })], P, LOC);
    expect(get(r, 'wood')?.parentInvGuid).toBe(P);
    expect(r.byGuid.size).toBe(4);
  });

  it('preserves assignedToProcessGuid when the change omits it, replaces it when present', () => {
    const assigned = { ...wood, assignedToProcessGuid: 'proc-9' };
    const m = modelFromState(state([location, player, assigned]));
    const omit: InventoryChange = { ...wood, quantity: 2 };
    delete (omit as { assignedToProcessGuid?: string }).assignedToProcessGuid;
    expect(get(applyChanges(m, [omit], P, LOC), 'wood')?.assignedToProcessGuid).toBe('proc-9');
    expect(get(applyChanges(m, [{ ...wood, quantity: 2, assignedToProcessGuid: 'proc-10' }], P, LOC), 'wood')?.assignedToProcessGuid).toBe('proc-10');
  });

  it('keeps the new level and drops leveledUpTo/qtyChg from the stored row', () => {
    const axe = inv({ inventoryGuid: 'axe', resourceLevelId: 80, parentInvGuid: P, name: 'Axe' });
    const m = modelFromState(state([location, player, axe]));
    const r = applyChanges(m, [change({ ...axe, resourceLevelId: 81, lvl: 2 }, { leveledUpTo: 2, qtyChg: 0 })], P, LOC);
    const stored = get(r, 'axe')!;
    expect(stored.resourceLevelId).toBe(81);
    expect(stored.lvl).toBe(2);
    expect('leveledUpTo' in stored).toBe(false);
    expect('qtyChg' in stored).toBe(false);
  });

  it('ignores a row for a non-current location', () => {
    const elsewhere = inv({ inventoryGuid: 'far', resourceLevelId: 90, parentInvGuid: 'other-location' });
    const r = applyChanges(base(), [change(elsewhere)], P, LOC);
    expect(get(r, 'far')).toBeUndefined();
    expect(r.byGuid.size).toBe(4);
  });

  it('accepts a child of a chest in the current location', () => {
    const chest = inv({ inventoryGuid: 'chest', resourceLevelId: 91, rscType: ResourceType.Chest, parentInvGuid: LOC });
    const m = modelFromState(state([location, player, chest]));
    const inside = inv({ inventoryGuid: 'coin', resourceLevelId: 92, parentInvGuid: 'chest' });
    expect(get(applyChanges(m, [change(inside)], P, LOC), 'coin')).toBeDefined();
  });

  it('a unique row moved into a chest and out again is one row with the new parent', () => {
    // The server names it twice: gone from where it was, then the same guid where it is now.
    const chest = inv({ inventoryGuid: 'chest', resourceLevelId: 91, rscType: ResourceType.Chest, parentInvGuid: LOC });
    const axe = inv({ inventoryGuid: 'axe', resourceLevelId: 80, parentInvGuid: P });
    const moved = (from: string, to: string): InventoryChange[] => [
      change({ ...axe, parentInvGuid: from, quantity: 0 }, { qtyChg: -1 }),
      change({ ...axe, parentInvGuid: to }, { qtyChg: 1 }),
    ];
    const m = modelFromState(state([location, player, chest, axe]));
    const inside = applyChanges(m, moved(P, 'chest'), P, LOC);
    expect(get(inside, 'axe')).toMatchObject({ parentInvGuid: 'chest', quantity: 1 });
    const back = applyChanges(inside, moved('chest', P), P, LOC);
    expect(get(back, 'axe')).toMatchObject({ parentInvGuid: P, quantity: 1 });
    expect(back.byGuid.size).toBe(m.byGuid.size);
  });

  it('applies changes in order: a later change to the same row wins', () => {
    const r = applyChanges(base(), [change({ ...gold, quantity: 20 }), change({ ...gold, quantity: 3 })], P, LOC);
    expect(get(r, 'gold')?.quantity).toBe(3);
  });

  it('does not mutate the previous model or the change objects', () => {
    const m = base();
    const c = change({ ...gold, quantity: 1 }, { qtyChg: -29, leveledUpTo: 2 });
    applyChanges(m, [c], P, LOC);
    expect(get(m, 'gold')?.quantity).toBe(30);
    expect(c.leveledUpTo).toBe(2);
  });

  it('removing an unknown row is a no-op', () => {
    const r = applyChanges(base(), [change(inv({ inventoryGuid: 'ghost', resourceLevelId: 1, quantity: 0, parentInvGuid: LOC }))], P, LOC);
    expect(r.byGuid.size).toBe(4);
  });
});
