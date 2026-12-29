import { describe, expect, it } from 'vitest';
import { EntityStatus, ResourceType } from '../../domain';
import type { Inventory } from '../../domain';
import { buildConfigIndex } from '../config-index';
import { hasSpace, isContainerContent, spaceNeeded, spaceUsed } from '../capacity';
import { L579, inv } from './helpers';
import { game579Config } from '../../testing/config-fixtures';

/** Game 579 with one level of its own set to a type and a size. */
function indexWith(rscType: ResourceType, invSpace?: number) {
  const config = game579Config();
  const resource = config.resources.find(r => r.levels.some(l => l.resourceLevelId === L579.stone))!;
  resource.rscType = rscType;
  resource.invSpace = invSpace;
  for (const level of resource.levels) level.rscType = rscType;
  return buildConfigIndex(config);
}

describe('spaceNeeded', () => {
  const stone = inv({ resourceLevelId: L579.stone });

  it.each([
    [ResourceType.Material, 3, 3],
    [ResourceType.Gear, 3, 3],
    [ResourceType.Powerup, 3, 3],
    [ResourceType.LootBox, 3, 3],
    [ResourceType.Chest, 3, 3],
    [ResourceType.Currency, 0, 0],
    [ResourceType.Token, 0, 0],
    [ResourceType.Lore, 0, 0],
    [ResourceType.Recipe, 0, 3],
  ])('type %i: 3 of them take %i in the bag and %i in a chest', (type, bag, chest) => {
    const idx = indexWith(type);
    expect(spaceNeeded(stone, 3, 'bag', idx)).toBe(bag);
    expect(spaceNeeded(stone, 3, 'chest', idx)).toBe(chest);
  });

  it('multiplies by the size of one, which can be 0; a recipe is always 1', () => {
    expect(spaceNeeded(stone, 2, 'bag', indexWith(ResourceType.Material, 3))).toBe(6);
    expect(spaceNeeded(stone, 2, 'bag', indexWith(ResourceType.Material, 0))).toBe(0);
    expect(spaceNeeded(stone, 2, 'chest', indexWith(ResourceType.Recipe, 5))).toBe(2);
  });

  it('something the config does not know takes 1 each', () => {
    expect(spaceNeeded(inv({ resourceLevelId: 999_999 }), 4, 'bag', indexWith(ResourceType.Material))).toBe(4);
  });
});

describe('spaceUsed', () => {
  const idx = indexWith(ResourceType.Material);
  const used = (...rows: Partial<Inventory>[]) =>
    spaceUsed('crate', 'chest', rows.map(row => inv({ resourceLevelId: L579.stone, parentInvGuid: 'crate', ...row })), idx);

  it('adds up what lies directly in it, also what is still being built', () => {
    expect(used({ quantity: 2 }, { quantity: 3 })).toBe(5);
    expect(used({ status: EntityStatus.Draft })).toBe(1);
    expect(used({ quantity: 2 }, { parentInvGuid: 'elsewhere' })).toBe(2);
  });

  it('leaves out empty, unlimited, deleted and shop rows', () => {
    expect(used({ quantity: 0 }, { quantity: -1 }, { quantity: 4, status: EntityStatus.Deleted }, { quantity: 4, inShop: true })).toBe(0);
  });
});

describe('hasSpace', () => {
  it('takes exactly full, not one more', () => {
    expect(hasSpace(5, 3, 2)).toBe(true);
    expect(hasSpace(5, 3, 3)).toBe(false);
  });

  it('a holder that is overfull takes nothing, not even what needs no space', () => {
    expect(hasSpace(5, 5, 0)).toBe(true);
    expect(hasSpace(5, 6, 0)).toBe(false);
  });

  it('has no limit without a cap', () => {
    expect(hasSpace(0, 1000, 1000)).toBe(true);
  });
});

describe('isContainerContent', () => {
  it('is what the game counts as the contents of a chest', () => {
    const { Currency, Material, Gear, Recipe, Powerup, Token, Chest, LootBox, Lore } = ResourceType;
    expect([Currency, Material, Gear, Recipe, Powerup, Token].every(isContainerContent)).toBe(true);
    expect([Chest, LootBox, Lore].some(isContainerContent)).toBe(false);
  });
});
