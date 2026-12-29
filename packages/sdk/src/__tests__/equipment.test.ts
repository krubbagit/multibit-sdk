import { describe, expect, it } from 'vitest';
import { EntityStatus, ResourceType } from '../domain';
import type { GameConfig, Inventory, ResourceDef, ResourceLevelDef, ResourceTagDef } from '../domain';
import { canEquip, planEquip, planUnequip, predictSlot, slotsOf, wornIn } from '../equipment';
import { LOC, PLAYER, inv } from '../rules/__tests__/helpers';
import { SaveStore, type Snapshot } from '../state/store';
import { sampleConfig, sampleState } from '../testing/fake-backend';

const [PARTY, TANK, HAT, BELT, GONE] = [1, 41, 42, 43, 44];
const [HERO, AIR_TANK, CAP, STONE, OVERALLS, GHOST] = [100, 200, 300, 400, 500, 600];

const slotTag = (tagId: number, more: Partial<ResourceTagDef> = {}): ResourceTagDef => ({ resourceTagId: tagId, tagId, group: 'slot', value: 1, max: 0, ...more });
const level = (resourceId: number, n: number, more: Partial<ResourceLevelDef> = {}): ResourceLevelDef => ({
  resourceLevelId: resourceId + n, resourceId, level: n, cap: 0, rscType: ResourceType.Gear, isUnique: true, workflows: [], tags: [], ...more,
});
const resource = (resourceId: number, levels: ResourceLevelDef[], more: Partial<ResourceDef> = {}): ResourceDef => ({
  resourceId, name: `R${resourceId}`, rscType: ResourceType.Gear, isUnique: true, levels, ...more,
});
const config: GameConfig = sampleConfig({
  tags: [
    { tagId: PARTY, name: 'Party Member', group: 'system' },
    { tagId: TANK, name: 'Tank', group: 'slot' },
    { tagId: HAT, name: 'Hat', group: 'slot' },
    { tagId: BELT, name: 'Belt', group: 'slot' },
  ],
  resources: [
    resource(HERO, [
      level(HERO, 1, { slots: [{ tagId: HAT, count: 1 }, { tagId: TANK, count: 1 }, { tagId: PARTY, count: 4 }, { tagId: BELT, count: 0 }] }),
      level(HERO, 2, { slots: [{ tagId: TANK, count: 1 }] }),
      level(HERO, 3, { slots: [{ tagId: TANK, count: 5 }, { tagId: BELT, count: 1 }] }),
    ]),
    resource(AIR_TANK, [level(AIR_TANK, 1)], { tags: [slotTag(TANK, { value: 0 })] }),
    resource(CAP, [level(CAP, 1), level(CAP, 2, { tags: [slotTag(HAT)] }), level(CAP, 3)]),
    resource(STONE, [level(STONE, 1, { tags: [slotTag(5, { group: 'custom-attribute' }), { ...slotTag(TANK), tagId: undefined }] })]),
    resource(OVERALLS, [level(OVERALLS, 1, { tags: [slotTag(TANK), slotTag(HAT), slotTag(BELT)] })]),
    resource(GHOST, [level(GHOST, 1, { tags: [slotTag(BELT)] })]),
  ],
});
const store = new SaveStore(config, sampleState(), 0);
const { index } = store;

const hero = (n = 1): Inventory => inv({ inventoryGuid: PLAYER, resourceLevelId: HERO + n, rscType: ResourceType.Character, parentInvGuid: LOC });
const held = (inventoryGuid: string, resourceLevelId: number, slotTagId?: number, more: Partial<Inventory> = {}): Inventory =>
  inv({ inventoryGuid, resourceLevelId, rscType: ResourceType.Gear, parentInvGuid: PLAYER, slotTagId, ...more });
const at = (...rows: Inventory[]): Snapshot =>
  store.confirmed.with({ byGuid: new Map(rows.map(r => [r.inventoryGuid, Object.freeze(r)])), locationInvGuid: LOC });

/** The slot it would go in, or why not. */
const equip = (view: Snapshot, item: string, slot?: number): unknown => {
  const plan = planEquip(item, slot, view, index);
  return 'code' in plan ? plan.code : plan.slotTagId;
};
const unequip = (view: Snapshot, item: string): unknown => {
  const plan = planUnequip(item, view, index);
  return 'code' in plan ? plan.code : [plan.row.inventoryGuid, plan.slotTagId];
};

describe('the slots of a character', () => {
  it('are those of its levels up to its own, added up, by tag; not one without places, nor that of the party', () => {
    const slots = (n: number) => slotsOf(at(hero(n)), index).map(s => [s.tagId, s.count]);
    expect(slots(1)).toEqual([[TANK, 1], [HAT, 1]]);
    expect(slots(2)).toEqual([[TANK, 2], [HAT, 1]]);
    expect(slots(3)).toEqual([[TANK, 7], [HAT, 1], [BELT, 1]]);
  });

  it('none without a character, or when its level is not known', () => {
    expect(slotsOf(at(), index)).toEqual([]);
    expect(slotsOf(at(hero(9)), index)).toEqual([]);
  });

  it('tell what is worn in them: not what is used up, for sale or held by another', () => {
    const view = at(
      hero(),
      held('worn', AIR_TANK + 1, TANK),
      held('empty', AIR_TANK + 1, TANK, { quantity: 0 }),
      held('gone', AIR_TANK + 1, TANK, { status: EntityStatus.Deleted }),
      held('sale', AIR_TANK + 1, TANK, { inShop: true }),
      held('friends', AIR_TANK + 1, TANK, { parentInvGuid: 'friend' }),
    );
    expect(slotsOf(view, index).map(s => s.worn.map(i => i.inventoryGuid))).toEqual([['worn'], []]);
  });
});

describe('whether something fits', () => {
  it('by a tag of the component, at any value', () => {
    expect(equip(at(hero(), held('i', AIR_TANK + 1)), 'i', TANK)).toBe(TANK);
  });

  it('by a tag of its own level or of one below, not of one above', () => {
    const cap = (n: number) => equip(at(hero(), held('i', CAP + n)), 'i', HAT);
    expect([cap(1), cap(2), cap(3)]).toEqual(['item_does_not_fit', HAT, HAT]);
  });

  it('not by a stat, or by a tag it only changes', () => {
    expect(equip(at(hero(), held('i', STONE + 1)), 'i', TANK)).toBe('item_does_not_fit');
  });

  it('and can be worn: only what the player holds, never a foe or another character', () => {
    const can = (i: Inventory): unknown => [canEquip(i, at(hero(), i), index), equip(at(hero(), i), i.inventoryGuid)];
    expect(can(held('i', AIR_TANK + 1))).toEqual([true, TANK]);
    for (const more of [
      { parentInvGuid: LOC },
      { parentInvGuid: 'chest' },
      { parentInvGuid: 'friend' },
      { parentInvGuid: undefined, inShop: true },
      { quantity: 0 },
      { status: EntityStatus.Draft },
      { rscType: ResourceType.Enemy },
      { rscType: ResourceType.Character },
    ]) {
      expect(can(held('i', AIR_TANK + 1, undefined, more))).toEqual([false, 'target_missing']);
    }
    expect(equip(at(hero()), 'nothing')).toBe('target_missing');
    expect(equip(at(hero()), PLAYER)).toBe('target_missing');
  });

  it('a full slot is still one it fits; something worn is not offered again', () => {
    const [worn, spare] = [held('worn', AIR_TANK + 1, TANK), held('spare', AIR_TANK + 1)];
    expect([worn, spare].map(i => canEquip(i, at(hero(), worn, spare), index))).toEqual([false, true]);
    expect(canEquip(held('i', GHOST + 1), at(hero()), index)).toBe(false);
  });
});

describe('planEquip', () => {
  it('takes the first free slot by tag that it fits, and the next when that is full', () => {
    const overalls = held('i', OVERALLS + 1);
    expect(equip(at(hero(), overalls), 'i')).toBe(TANK);
    expect(equip(at(hero(), overalls, held('a', AIR_TANK + 1, TANK)), 'i')).toBe(HAT);
    expect(equip(at(hero(), overalls, held('a', AIR_TANK + 1, TANK), held('b', CAP + 2, HAT)), 'i')).toBe('slot_full');
  });

  it('counts places, and a stack as one', () => {
    const [a, b, c] = [held('a', AIR_TANK + 1, TANK, { quantity: 9 }), held('b', AIR_TANK + 1, TANK), held('c', AIR_TANK + 1)];
    expect(equip(at(hero(2), a, c), 'c')).toBe(TANK);
    expect(equip(at(hero(2), a, b, c), 'c')).toBe('slot_full');
  });

  it('refuses in the order of the server', () => {
    const worn = held('worn', AIR_TANK + 1, TANK);
    // The character has no such slot, and it would not fit either.
    expect(equip(at(hero(), held('i', STONE + 1)), 'i', BELT)).toBe('no_such_slot');
    expect(equip(at(hero(), held('i', STONE + 1)), 'i')).toBe('item_does_not_fit');
    // It fits a slot, but not one of this character.
    expect(equip(at(hero(), held('i', GHOST + 1)), 'i')).toBe('no_such_slot');
    // The slot is full, and it would not fit.
    expect(equip(at(hero(), worn, held('i', CAP + 2)), 'i', TANK)).toBe('item_does_not_fit');
    expect(equip(at(hero(), worn, held('i', AIR_TANK + 1)), 'i', TANK)).toBe('slot_full');
    expect(equip(at(hero(), worn), 'worn', TANK)).toBe('already_equipped');
    expect(equip(at(hero(), worn), 'worn')).toBe('already_equipped');
  });

  it('moves something worn to another slot, where it does not count itself', () => {
    const worn = held('i', OVERALLS + 1, TANK);
    expect(equip(at(hero(), worn), 'i', HAT)).toBe(HAT);
    expect(equip(at(hero(), worn, held('b', CAP + 2, HAT)), 'i', HAT)).toBe('slot_full');
  });

  it('a party member tag is no slot, neither to have nor to be in', () => {
    const view = at(hero(), held('i', AIR_TANK + 1, PARTY));
    expect(wornIn(view.row('i')!, view, index)).toBeUndefined();
    expect(equip(view, 'i')).toBe(TANK);
    expect(equip(view, 'i', PARTY)).toBe('no_such_slot');
    expect(unequip(view, 'i')).toBe('not_equipped');
  });
});

describe('planUnequip', () => {
  it('takes off what is worn, also in a slot that the character or the game no longer has', () => {
    for (const slot of [TANK, BELT, GONE]) expect(unequip(at(hero(), held('i', STONE + 1, slot)), 'i')).toEqual(['i', undefined]);
  });

  it('refuses what is not worn or not in the bag', () => {
    expect(unequip(at(hero(), held('i', AIR_TANK + 1)), 'i')).toBe('not_equipped');
    expect(unequip(at(hero(), held('i', AIR_TANK + 1, TANK, { parentInvGuid: LOC })), 'i')).toBe('target_missing');
    expect(unequip(at(hero()), 'i')).toBe('target_missing');
  });
});

it('predicts the slot of the item and nothing else', () => {
  const row = held('i', AIR_TANK + 1);
  const view = at(hero(), row);
  const on = predictSlot(view, { row, slotTagId: TANK });
  expect(on.items).toEqual([view.row(PLAYER), { ...row, slotTagId: TANK, pending: true }]);
  expect(view.row('i')).toBe(row);
  expect(predictSlot(on, { row: on.row('i')!, slotTagId: undefined }).row('i')).toEqual({ ...row, slotTagId: undefined, pending: true });
});
