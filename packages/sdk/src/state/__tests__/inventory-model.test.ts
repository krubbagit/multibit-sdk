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

  it('does not mutate the previous model', () => {
    const m = base();
    replaceLocation(m, LOC, [], P);
    expect(m.byGuid.has('wood')).toBe(true);
  });
});

describe('applyChanges', () => {
  it('replaces quantity absolutely: qtyChg is display only', () => {
    const r = applyChanges(base(), [change({ ...gold, quantity: 5 }, { qtyChg: -25 })], P, LOC);
    expect(get(r.model, 'gold')?.quantity).toBe(5);
    const again = applyChanges(r.model, [change({ ...gold, quantity: 5 }, { qtyChg: -25 })], P, LOC);
    expect(get(again.model, 'gold')?.quantity).toBe(5); // idempotent re-apply
  });

  it('removes a row at quantity 0 and reports its scope and guid', () => {
    const r = applyChanges(base(), [change({ ...wood, quantity: 0 })], P, LOC);
    expect(get(r.model, 'wood')).toBeUndefined();
    expect(r.removed).toEqual(['wood']);
    expect([...r.changedScopes]).toEqual(['location']);
  });

  it('removes a Deleted row whatever its quantity', () => {
    const r = applyChanges(base(), [change({ ...wood, quantity: 4, status: EntityStatus.Deleted })], P, LOC);
    expect(get(r.model, 'wood')).toBeUndefined();
  });

  it('keeps an unlimited (negative) stack', () => {
    const shop = inv({ inventoryGuid: 'infinite', resourceLevelId: 60, quantity: -1, inShop: true });
    const r = applyChanges(base(), [change(shop)], P, LOC);
    expect(get(r.model, 'infinite')?.quantity).toBe(-1);
    expect(r.added).toEqual(['infinite']);
    expect([...r.changedScopes]).toEqual(['global']);
  });

  it('adds a new stack to the scope of its parent', () => {
    const lore = inv({ inventoryGuid: 'lore', resourceLevelId: 70, parentInvGuid: P });
    const r = applyChanges(base(), [change(lore, { qtyChg: 1 })], P, LOC);
    expect(r.added).toEqual(['lore']);
    expect(get(r.model, 'lore')?.parentInvGuid).toBe(P);
    expect([...r.changedScopes]).toEqual(['player']);
  });

  it('moves a row between scopes (pickup) and reports both scopes', () => {
    const r = applyChanges(base(), [change({ ...wood, parentInvGuid: P })], P, LOC);
    expect(get(r.model, 'wood')?.parentInvGuid).toBe(P);
    expect(new Set(r.changedScopes)).toEqual(new Set(['player', 'location']));
    expect(r.added).toEqual([]);
  });

  it('preserves assignedToProcessGuid when the change omits it, replaces it when present', () => {
    const assigned = { ...wood, assignedToProcessGuid: 'proc-9' };
    const m = modelFromState(state([location, player, assigned]));
    const omit: InventoryChange = { ...wood, quantity: 2 };
    delete (omit as { assignedToProcessGuid?: string }).assignedToProcessGuid;
    expect(get(applyChanges(m, [omit], P, LOC).model, 'wood')?.assignedToProcessGuid).toBe('proc-9');
    expect(get(applyChanges(m, [{ ...wood, quantity: 2, assignedToProcessGuid: 'proc-10' }], P, LOC).model, 'wood')?.assignedToProcessGuid).toBe('proc-10');
  });

  it('records a level up, keeps the new level and drops leveledUpTo/qtyChg from the stored row', () => {
    const axe = inv({ inventoryGuid: 'axe', resourceLevelId: 80, parentInvGuid: P, name: 'Axe' });
    const m = modelFromState(state([location, player, axe]));
    const r = applyChanges(m, [change({ ...axe, resourceLevelId: 81, lvl: 2 }, { leveledUpTo: 2, qtyChg: 0 })], P, LOC);
    expect(r.levelUps).toEqual([{ inventoryGuid: 'axe', name: 'Axe', level: 2 }]);
    const stored = get(r.model, 'axe')!;
    expect(stored.resourceLevelId).toBe(81);
    expect(stored.lvl).toBe(2);
    expect('leveledUpTo' in stored).toBe(false);
    expect('qtyChg' in stored).toBe(false);
  });

  it('ignores a row for a non-current location', () => {
    const elsewhere = inv({ inventoryGuid: 'far', resourceLevelId: 90, parentInvGuid: 'other-location' });
    const r = applyChanges(base(), [change(elsewhere)], P, LOC);
    expect(get(r.model, 'far')).toBeUndefined();
    expect(r.added).toEqual([]);
  });

  it('accepts a child of a chest in the current location', () => {
    const chest = inv({ inventoryGuid: 'chest', resourceLevelId: 91, rscType: ResourceType.Chest, parentInvGuid: LOC });
    const m = modelFromState(state([location, player, chest]));
    const inside = inv({ inventoryGuid: 'coin', resourceLevelId: 92, parentInvGuid: 'chest' });
    expect(get(applyChanges(m, [change(inside)], P, LOC).model, 'coin')).toBeDefined();
  });

  it('applies changes in order: a later change to the same row wins', () => {
    const r = applyChanges(base(), [change({ ...gold, quantity: 20 }), change({ ...gold, quantity: 3 })], P, LOC);
    expect(get(r.model, 'gold')?.quantity).toBe(3);
  });

  it('does not mutate the previous model or the change objects', () => {
    const m = base();
    const c = change({ ...gold, quantity: 1 }, { qtyChg: -29, leveledUpTo: 2 });
    applyChanges(m, [c], P, LOC);
    expect(get(m, 'gold')?.quantity).toBe(30);
    expect(c.leveledUpTo).toBe(2);
  });

  it('removing an unknown row is a no-op with nothing removed', () => {
    const r = applyChanges(base(), [change(inv({ inventoryGuid: 'ghost', resourceLevelId: 1, quantity: 0, parentInvGuid: LOC }))], P, LOC);
    expect(r.removed).toEqual([]);
    expect(r.model.byGuid.size).toBe(4);
  });
});
