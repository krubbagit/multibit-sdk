import { describe, expect, it } from 'vitest';
import { findWorkflow } from '../../testing/config-fixtures';
import { ResourceType, SpecType, WhichInventory, WorkflowType } from '../../domain';
import type { WorkflowSpecDef } from '../../domain';
import {
  attributeRequirementMet,
  availableQuantity,
  effectiveTags,
  evaluateOperator,
  missingRequirements,
  specParentInvGuid,
} from '../requirements';
import { scopeOf } from '../view';
import { L579, LOC, PLAYER, inv, makeView, start579, synthetic, withItems } from './helpers';

const spec = (over: Partial<WorkflowSpecDef>): WorkflowSpecDef => ({
  workflowSpecId: 1,
  specType: SpecType.InputResource,
  quantity: 1,
  isConsumed: true,
  whichInv: WhichInventory.Player,
  chance: 100,
  ...over,
});

describe('evaluateOperator', () => {
  it.each([
    [5, '>=', 5, true],
    [4, '>=', 5, false],
    [5, '>', 5, false],
    [6, '>', 5, true],
    [5, '=', 5, true],
    [4, '=', 5, false],
    [5, '<=', 5, true],
    [6, '<=', 5, false],
    [4, '<', 5, true],
    [5, '<', 5, false],
    [1, 'y', 99, true],
    [0, 'y', 99, false],
    [7, undefined, 7, true],
    [6, undefined, 7, false],
    [7, '', 7, true],
    [7, '  ', 7, true],
    [7, '??', 7, true],
    [6, '??', 7, false],
    [5, ' >= ', 5, true],
  ] as const)('available %s %s required %s -> %s', (available, op, required, expected) => {
    expect(evaluateOperator(available, op, required)).toBe(expected);
  });
});

describe('scopeOf', () => {
  it('maps parent to player, global (no parent) or location', () => {
    expect(scopeOf(undefined, PLAYER)).toBe('global');
    expect(scopeOf(PLAYER, PLAYER)).toBe('player');
    expect(scopeOf(LOC, PLAYER)).toBe('location');
  });
});

describe('specParentInvGuid', () => {
  const { idx } = synthetic();
  const view = makeView([]);
  it('skills and research belong to the player whatever whichInv says', () => {
    expect(specParentInvGuid(spec({ resourceLevelId: 1301, whichInv: WhichInventory.Location }), idx, view)).toBe(PLAYER);
  });
  it('a Harvestable is checked in the location', () => {
    expect(specParentInvGuid(spec({ resourceLevelId: 2301, whichInv: WhichInventory.Player }), idx, view)).toBe(LOC);
  });
  it.each([
    [WhichInventory.Location, LOC],
    [WhichInventory.Default, LOC],
    [WhichInventory.Player, PLAYER],
    [WhichInventory.BothLocationFirst, PLAYER],
  ])('whichInv %s -> %s', (whichInv, expected) => {
    expect(specParentInvGuid(spec({ resourceLevelId: 1101, whichInv }), idx, view)).toBe(expected);
  });
  it('is undefined when the location is unknown and the spec reads it', () => {
    expect(specParentInvGuid(spec({ resourceLevelId: 1101, whichInv: WhichInventory.Location }), idx, makeView([], { locationInvGuid: undefined }))).toBeUndefined();
  });
});

describe('availableQuantity', () => {
  const { idx } = synthetic();
  const gold = 1101;
  it('sums stacks under the spec parent and ignores shop stacks, zero stacks and deleted rows', () => {
    const view = makeView([
      inv({ resourceLevelId: gold, quantity: 5, parentInvGuid: PLAYER }),
      inv({ resourceLevelId: gold, quantity: 7, parentInvGuid: PLAYER }),
      inv({ resourceLevelId: gold, quantity: 100, parentInvGuid: PLAYER, inShop: true }),
      inv({ resourceLevelId: gold, quantity: 0, parentInvGuid: PLAYER }),
      inv({ resourceLevelId: gold, quantity: 9, parentInvGuid: PLAYER, status: 3 }),
      inv({ resourceLevelId: gold, quantity: 50, parentInvGuid: LOC }),
    ]);
    expect(availableQuantity(spec({ resourceLevelId: gold }), idx, view)).toBe(12);
    expect(availableQuantity(spec({ resourceLevelId: gold, whichInv: WhichInventory.Location }), idx, view)).toBe(50);
  });

  it('a consumed spec counts the exact level; a non-consumed one counts that level or higher', () => {
    const view = makeView([inv({ resourceLevelId: 1302, quantity: 1, parentInvGuid: PLAYER })]);
    const l1 = { resourceLevelId: 1301, specType: SpecType.ReqSkill };
    expect(availableQuantity(spec({ ...l1, isConsumed: false }), idx, view)).toBe(1); // L2 satisfies L1
    expect(availableQuantity(spec({ ...l1, isConsumed: true }), idx, view)).toBe(0); // exact level only
    expect(availableQuantity(spec({ resourceLevelId: 1302, isConsumed: false }), idx, makeView([inv({ resourceLevelId: 1301, parentInvGuid: PLAYER })]))).toBe(0);
  });

  it('is 0 for an unknown level, an unknown parent and a non-quantity spec type', () => {
    expect(availableQuantity(spec({ resourceLevelId: 999999 }), idx, makeView([]))).toBe(0);
    expect(availableQuantity(spec({ specType: SpecType.ReqGearAttr, resourceLevelId: gold }), idx, makeView([]))).toBe(0);
  });
});

describe('effectiveTags', () => {
  const { idx } = synthetic();
  it('uses the row tags when present, else the level tags', () => {
    const own = [{ resourceTagId: 1, tagId: 7, value: 9, max: 100 }];
    expect(effectiveTags(inv({ resourceLevelId: 1201, tags: own }), idx)).toBe(own);
    expect(effectiveTags(inv({ resourceLevelId: 1201 }), idx).map(t => t.tagId)).toEqual([7, 5]);
    expect(effectiveTags(inv({ resourceLevelId: 424242 }), idx)).toEqual([]);
  });
});

describe('attributeRequirementMet (server per-item semantics)', () => {
  const { idx } = synthetic();
  const tagRow = (value: number) => [{ resourceTagId: 1, tagId: 5, value, max: 100 }];
  const strength = (op: string | undefined, quantity: number, type: SpecType = SpecType.ReqCharAttr) =>
    spec({ specType: type, tagId: 5, tagOperator: op, quantity, tagName: 'Strength', tagGroup: 'attribute', whichInv: WhichInventory.Default });
  const hero = (value: number) => inv({ inventoryGuid: PLAYER, resourceLevelId: 1001, tags: tagRow(value) });

  it('ReqCharAttr reads only the player object', () => {
    const view = makeView([hero(3), inv({ resourceLevelId: 1201, parentInvGuid: PLAYER, tags: tagRow(10) })]);
    expect(attributeRequirementMet(strength('>=', 5), idx, view)).toBe(false);
    expect(attributeRequirementMet(strength('>=', 3), idx, view)).toBe(true);
  });

  it('two rows of 3 do NOT satisfy >= 5 (the client does not sum; the server checks per item)', () => {
    const view = makeView([
      inv({ inventoryGuid: PLAYER, resourceLevelId: 1001, tags: tagRow(3) }),
      inv({ resourceLevelId: 1201, parentInvGuid: PLAYER, tags: tagRow(3) }),
    ]);
    expect(attributeRequirementMet(strength('>=', 5, SpecType.ReqGearAttr), idx, view)).toBe(false);
    // ...but one row of 5 does
    const view2 = makeView([...view.items, inv({ resourceLevelId: 1202, parentInvGuid: PLAYER, tags: tagRow(5) })]);
    expect(attributeRequirementMet(strength('>=', 5, SpecType.ReqGearAttr), idx, view2)).toBe(true);
  });

  it('ReqGearAttr reads every child of the player and never the player object', () => {
    const view = makeView([hero(99), inv({ resourceLevelId: 1201, parentInvGuid: PLAYER })]);
    expect(attributeRequirementMet(strength('>=', 2, SpecType.ReqGearAttr), idx, view)).toBe(true); // Sword L1 level tag 2
    expect(attributeRequirementMet(strength('>=', 3, SpecType.ReqGearAttr), idx, view)).toBe(false);
  });

  it('gear in the location or in a shop does not count; neither does a zero or deleted row', () => {
    const base = { resourceLevelId: 1201, tags: tagRow(9) };
    expect(attributeRequirementMet(strength('y', 0, SpecType.ReqGearAttr), idx, makeView([inv({ ...base, parentInvGuid: LOC })]))).toBe(false);
    expect(attributeRequirementMet(strength('y', 0, SpecType.ReqGearAttr), idx, makeView([inv({ ...base, parentInvGuid: PLAYER, quantity: 0 })]))).toBe(false);
    expect(attributeRequirementMet(strength('y', 0, SpecType.ReqGearAttr), idx, makeView([inv({ ...base, parentInvGuid: PLAYER, status: 3 })]))).toBe(false);
  });

  it.each([
    ['y', 0, true],
    ['=', 4, true],
    ['=', 3, false],
    ['<=', 4, true],
    ['<=', 3, false],
    ['<', 5, true],
    ['<', 4, false],
    ['>', 3, true],
    ['>', 4, false],
    ['>=', 4, true],
    ['>=', 5, false],
    ['', 1, false], // blank operator: the server fails it (default branch)
    [undefined, 1, false],
    ['??', 1, false],
  ] as const)('operator %s quantity %s with a tag value of 4 -> %s', (op, quantity, expected) => {
    const view = makeView([hero(4)]);
    expect(attributeRequirementMet(strength(op, quantity), idx, view)).toBe(expected);
  });

  it('fails when the tag is absent or the spec has no tag id', () => {
    expect(attributeRequirementMet(spec({ specType: SpecType.ReqCharAttr, tagOperator: 'y' }), idx, makeView([hero(4)]))).toBe(false);
    expect(attributeRequirementMet(strength('y', 0), idx, makeView([inv({ inventoryGuid: PLAYER, resourceLevelId: 1101 })]))).toBe(false);
  });
});

describe('game 579 requirements', () => {
  const wf = (world: ReturnType<typeof start579>, levelId: number, type: number) => findWorkflow(world.config, levelId, type);

  it('Buy Axe is met at Gold 30 and missing at 24', () => {
    const w = start579();
    const buyAxe = wf(w, L579.axe1, WorkflowType.Buy);
    expect(missingRequirements(buyAxe, w.idx, w.view)).toEqual([]);
    const poor = start579({ gold: 24 });
    const missing = missingRequirements(buyAxe, poor.idx, poor.view);
    expect(missing).toHaveLength(1);
    expect(missing[0]).toMatchObject({ available: 24 });
    expect(missing[0].spec.quantity).toBe(25);
  });

  it('Harvest is missing the capability without an Axe', () => {
    const w = start579();
    const missing = missingRequirements(wf(w, L579.tree, WorkflowType.Harvest), w.idx, w.view);
    expect(missing.map(m => m.spec.specType)).toEqual([SpecType.ReqGearAttr]);
  });

  it('Harvest is met with Axe L1 in the bag, through level tags (row tags empty)', () => {
    const w = withItems(start579(), [inv({ resourceLevelId: L579.axe1, rscType: ResourceType.Gear, parentInvGuid: PLAYER })]);
    expect(missingRequirements(wf(w, L579.tree, WorkflowType.Harvest), w.idx, w.view)).toEqual([]);
  });

  it('Harvest is met with inventory-scoped tags and an unknown level', () => {
    const w = withItems(start579(), [
      inv({ resourceLevelId: 999, parentInvGuid: PLAYER, tags: [{ resourceTagId: 1, tagId: 837, value: 1, max: 100 }] }),
    ]);
    expect(missingRequirements(wf(w, L579.tree, WorkflowType.Harvest), w.idx, w.view)).toEqual([]);
  });

  it('Harvest is NOT met when the Axe is only in the shop or the location', () => {
    const w = start579(); // the shop Axe is global + inShop
    expect(missingRequirements(wf(w, L579.tree, WorkflowType.Harvest), w.idx, w.view)).toHaveLength(1);
    const w2 = withItems(w, [inv({ resourceLevelId: L579.axe1, parentInvGuid: LOC })]);
    expect(missingRequirements(wf(w2, L579.tree, WorkflowType.Harvest), w2.idx, w2.view)).toHaveLength(1);
  });

  it('Produce needs 2 Wood in the location: 1 is missing, 2 passes, shop Wood does not count', () => {
    const w = start579();
    const produce = wf(w, L579.sawmill, WorkflowType.Produce);
    const m = missingRequirements(produce, w.idx, w.view);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ available: 1 });
    const w2 = withItems(w, [inv({ resourceLevelId: L579.wood, quantity: 2, parentInvGuid: LOC })]);
    expect(missingRequirements(produce, w2.idx, w2.view)).toEqual([]);
  });

  it('Upgrade is missing both Sharpening Stone (player) and 40 Gold in the start state', () => {
    const w = start579();
    const upgrade = wf(w, L579.axe1, WorkflowType.Upgrade);
    const m = missingRequirements(upgrade, w.idx, w.view);
    // Spec order in the config: Gold first, then the stone. The only stone is in the location and
    // the spec reads the player's bag, so it is missing even though one exists.
    expect(m.map(x => [x.spec.resourceName, x.spec.quantity, x.available])).toEqual([
      ['Gold', 40, 30],
      ['Sharpening Stone', 1, 0],
    ]);
  });

  it('Build Sawmill needs 5 Gold; Open Old Journal and Sell Wood have no requirements', () => {
    const w = start579();
    expect(missingRequirements(wf(w, L579.sawmill, WorkflowType.Build), w.idx, w.view)).toEqual([]);
    expect(missingRequirements(wf(w, L579.sawmill, WorkflowType.Build), start579({ gold: 4 }).idx, start579({ gold: 4 }).view)).toHaveLength(1);
    expect(missingRequirements(wf(w, L579.journal, WorkflowType.Open), w.idx, w.view)).toEqual([]);
    expect(missingRequirements(wf(w, L579.wood, WorkflowType.Sell), w.idx, w.view)).toEqual([]);
  });
});

describe('synthetic requirements', () => {
  const { config, idx } = synthetic();
  const cook = findWorkflow(config, 1401, WorkflowType.Produce);
  const door = findWorkflow(config, 2301, WorkflowType.Harvest);

  it('ReqSkill L1 is met by a skill of level 2 (non-consumed counts higher levels)', () => {
    const view = makeView([inv({ resourceLevelId: 1302, parentInvGuid: PLAYER }), inv({ resourceLevelId: 1101, quantity: 2, parentInvGuid: PLAYER })]);
    expect(missingRequirements(cook, idx, view)).toEqual([]);
  });

  it('an OptionalInput never blocks', () => {
    const view = makeView([inv({ resourceLevelId: 1301, parentInvGuid: PLAYER }), inv({ resourceLevelId: 1101, quantity: 2, parentInvGuid: PLAYER })]);
    expect(missingRequirements(cook, idx, view).map(m => m.spec.specType)).toEqual([]);
  });

  it('reports the skill and the gold when both are missing, in spec order', () => {
    const m = missingRequirements(cook, idx, makeView([]));
    expect(m.map(x => x.spec.specType)).toEqual([SpecType.ReqSkill, SpecType.InputResource]);
  });

  it('a numeric ReqCharAttr >= 5 is not met by hero 3 + sword 2 (no summing)', () => {
    const view = makeView([
      inv({ inventoryGuid: PLAYER, resourceLevelId: 1001, parentInvGuid: LOC }),
      inv({ resourceLevelId: 1201, parentInvGuid: PLAYER }),
    ]);
    const m = missingRequirements(door, idx, view);
    expect(m.map(x => x.spec.specType)).toEqual([SpecType.ReqCharAttr]); // gear capability y is met by the sword
  });

  it('skips a spec whose level is unknown (the built-in client parity)', () => {
    const wf = { ...cook, specs: [spec({ resourceLevelId: 31337, quantity: 5 })] };
    expect(missingRequirements(wf, idx, makeView([]))).toEqual([]);
  });
});
