import { describe, expect, it } from 'vitest';
import { findWorkflow } from '../../testing/config-fixtures';
import { EntityStatus, NULL_GUID, ResourceType, SysTriggerType, WorkflowType } from '../../domain';
import {
  SCENE_TYPES,
  activeProcessFor,
  availableWorkflows,
  capableGear,
  clampQuantity,
  pseudoWorkflow,
  requiredCapability,
} from '../eligibility';
import { L579, LOC, PLAYER, inv, makeView, proc, start579, synthetic, withItems } from './helpers';

const NAME_OF = new Map<number, string>(Object.entries(WorkflowType).map(([name, value]) => [value, name]));
const types = (opts: ReturnType<typeof availableWorkflows>) => opts.map(o => `${o.pseudo ? '~' : ''}${NAME_OF.get(o.workflow.workflowType)}`);

describe('pseudoWorkflow', () => {
  it('has the null guid, the type and no specs', () => {
    const p = pseudoWorkflow(WorkflowType.Pickup);
    expect(p.workflowGuid).toBe(NULL_GUID);
    expect(p.workflowType).toBe(WorkflowType.Pickup);
    expect(p.specs).toEqual([]);
    expect(p.status).toBe(EntityStatus.Active);
  });
});

describe('SCENE_TYPES', () => {
  it('lists the scene-icon types plus Pickup and Drop, and not Buy/Sell/Build', () => {
    expect(SCENE_TYPES).toEqual(
      expect.arrayContaining([WorkflowType.Harvest, WorkflowType.Open, WorkflowType.Produce, WorkflowType.Upgrade, WorkflowType.Destroy, WorkflowType.PlayStory, WorkflowType.Travel, WorkflowType.Pickup, WorkflowType.Drop]),
    );
    for (const t of [WorkflowType.Buy, WorkflowType.Sell, WorkflowType.Build]) expect(SCENE_TYPES).not.toContain(t);
  });
});

describe('availableWorkflows on game 579', () => {
  it('Tree offers Harvest, Old Journal offers Open, Sawmill offers Produce, Axe offers Upgrade', () => {
    const w = start579();
    expect(types(availableWorkflows(w.byLevel(L579.tree), SCENE_TYPES, w.idx, w.view))).toEqual(['Harvest']);
    expect(types(availableWorkflows(w.byLevel(L579.journal), SCENE_TYPES, w.idx, w.view))).toEqual(['Open']);
    expect(types(availableWorkflows(w.byLevel(L579.sawmill), SCENE_TYPES, w.idx, w.view))).toEqual(['Produce']);
    const axe = inv({ resourceLevelId: L579.axe1, parentInvGuid: PLAYER });
    expect(types(availableWorkflows(axe, SCENE_TYPES, w.idx, w.view))).toEqual(['Upgrade']);
  });

  it('a Buy request returns the Buy workflow and no pseudo ones', () => {
    const w = start579();
    const axe = w.byLevel(L579.axe1);
    expect(types(availableWorkflows(axe, [WorkflowType.Buy], w.idx, w.view))).toEqual(['Buy']);
    // Mixed with scene types: the real Upgrade comes too, but still no pseudo workflow.
    const mixed = availableWorkflows(axe, [WorkflowType.Buy, ...SCENE_TYPES], w.idx, w.view);
    expect(types(mixed)).toEqual(['Buy', 'Upgrade']);
    expect(mixed.some(o => o.pseudo)).toBe(false);
  });

  it('a Sell request skips pseudo workflows too', () => {
    const w = start579();
    const wood = inv({ resourceLevelId: L579.wood, parentInvGuid: PLAYER, rscType: ResourceType.Material });
    expect(types(availableWorkflows(wood, [WorkflowType.Sell], w.idx, w.view))).toEqual(['Sell']);
  });

  it('the Lore item (canTx) in the player bag offers a pseudo Drop, in the location a pseudo Pickup', () => {
    const w = start579();
    const inBag = inv({ resourceLevelId: L579.dream, parentInvGuid: PLAYER, rscType: ResourceType.Lore });
    expect(types(availableWorkflows(inBag, SCENE_TYPES, w.idx, w.view))).toEqual(['~Drop']);
    const onFloor = inv({ resourceLevelId: L579.dream, parentInvGuid: LOC, rscType: ResourceType.Lore });
    expect(types(availableWorkflows(onFloor, SCENE_TYPES, w.idx, w.view))).toEqual(['~Pickup']);
  });

  it('the location item To Overlook (Navigation) has its authored Travel; the Start Location (parentless Location) gets pseudo Travel', () => {
    const w = start579();
    expect(types(availableWorkflows(w.byLevel(L579.toOverlook), SCENE_TYPES, w.idx, w.view))).toEqual(['Travel']);
    expect(types(availableWorkflows(w.byLevel(L579.startLocation), SCENE_TYPES, w.idx, w.view))).toEqual(['~Travel']);
  });
});

describe('availableWorkflows on the synthetic config', () => {
  const { idx } = synthetic();
  const view = makeView([]);
  const on = (levelId: number, over = {}) => inv({ resourceLevelId: levelId, parentInvGuid: LOC, ...over });

  it('hides Draft and system-triggered workflows but keeps Complete even when system triggered', () => {
    const got = availableWorkflows(on(2601, { rscType: ResourceType.Interactable }), [WorkflowType.Harvest, WorkflowType.Produce, WorkflowType.Complete, WorkflowType.Open], idx, view);
    expect(got.map(o => o.workflow.name)).toEqual(['Finish', 'Open Lid']);
    expect(got.find(o => o.workflow.name === 'Finish')!.workflow.sysTrigger).toBe(SysTriggerType.PlayerEarned);
  });

  it('only returns the requested types', () => {
    expect(availableWorkflows(on(2601), [WorkflowType.Open], idx, view).map(o => o.workflow.name)).toEqual(['Open Lid']);
    expect(availableWorkflows(on(2601), [WorkflowType.Sell], idx, view)).toEqual([]);
  });

  it('pseudo Pickup needs canTx; pseudo Drop needs canTx and no noDrop', () => {
    const pebbleHere = availableWorkflows(on(2001, { rscType: ResourceType.Material }), SCENE_TYPES, idx, view);
    expect(types(pebbleHere)).toEqual(['~Pickup']);
    const pebbleBag = availableWorkflows(inv({ resourceLevelId: 2001, parentInvGuid: PLAYER }), SCENE_TYPES, idx, view);
    expect(types(pebbleBag)).toEqual(['~Drop']);
    const questHere = availableWorkflows(on(2101), SCENE_TYPES, idx, view);
    expect(types(questHere)).toEqual(['~Pickup']);
    const questBag = availableWorkflows(inv({ resourceLevelId: 2101, parentInvGuid: PLAYER }), SCENE_TYPES, idx, view);
    expect(types(questBag)).toEqual([]); // noDrop
  });

  it('pseudo transfers are not offered when the caller did not ask for those types', () => {
    expect(availableWorkflows(on(2001), [WorkflowType.Open], idx, view)).toEqual([]);
  });

  it('a parentless Location offers pseudo Travel', () => {
    const village = inv({ resourceLevelId: 2201, rscType: ResourceType.Location });
    expect(types(availableWorkflows(village, SCENE_TYPES, idx, view))).toEqual(['~Travel']);
  });

  it('a Menu resource offers pseudo Open only without an authored Open', () => {
    expect(types(availableWorkflows(on(1801, { rscType: ResourceType.MenuShop }), [WorkflowType.Open], idx, view))).toEqual(['~Open']);
    expect(types(availableWorkflows(on(1901, { rscType: ResourceType.MenuJournal }), [WorkflowType.Open], idx, view))).toEqual(['Open']);
    expect(availableWorkflows(on(1801, { rscType: ResourceType.MenuShop }), [WorkflowType.Harvest], idx, view)).toEqual([]);
  });

  it('a Chest with cap > 0 offers pseudo Open; cap 0 does not', () => {
    expect(types(availableWorkflows(on(1601, { rscType: ResourceType.Chest }), [WorkflowType.Open], idx, view))).toEqual(['~Open']);
    expect(availableWorkflows(on(1701, { rscType: ResourceType.Chest }), [WorkflowType.Open], idx, view)).toEqual([]);
  });

  it('an item at an unknown level offers only what the caller can pseudo-generate', () => {
    expect(availableWorkflows(on(999999), [WorkflowType.Harvest], idx, view)).toEqual([]);
  });
});

describe('clampQuantity', () => {
  it.each([
    [3, undefined, 1],
    [3, -1, 1], // unlimited stock
    [3, 2, 2],
    [2, 3, 2],
    [1, 1, 1],
    [0, 5, 1], // never send a zero-quantity start
    [2.7, 5, 2],
    [Number.NaN, 5, 1],
  ] as const)('qty %s with stock %s -> %s', (qty, stock, expected) => {
    const item = stock === undefined ? undefined : inv({ resourceLevelId: 1, quantity: stock });
    expect(clampQuantity(qty, item)).toBe(expected);
  });
});

describe('requiredCapability and capableGear', () => {
  it('579 Harvest requires tag 837; with no gear there is none to pick', () => {
    const w = start579();
    const harvest = findWorkflow(w.config, L579.tree, WorkflowType.Harvest);
    expect(requiredCapability(harvest)).toEqual({ tagId: 837, tagName: 'Wood Cutting' });
    expect(capableGear(harvest, w.idx, w.view)).toBeUndefined();
  });

  it('picks the Axe in the player bag (first match), not the shop Axe nor a location one', () => {
    const w = start579();
    const harvest = findWorkflow(w.config, L579.tree, WorkflowType.Harvest);
    const bagAxe = inv({ resourceLevelId: L579.axe1, rscType: ResourceType.Gear, parentInvGuid: PLAYER });
    const w2 = withItems(w, [inv({ resourceLevelId: L579.axe1, parentInvGuid: LOC }), bagAxe]);
    expect(capableGear(harvest, w2.idx, w2.view)).toBe(bagAxe);
  });

  it('a workflow without a capability requirement needs no gear', () => {
    const w = start579();
    const open = findWorkflow(w.config, L579.journal, WorkflowType.Open);
    expect(requiredCapability(open)).toBeUndefined();
    expect(capableGear(open, w.idx, w.view)).toBeUndefined();
  });
});

describe('activeProcessFor', () => {
  it('finds a Reactivated, Active or Completed process on the target', () => {
    const p = (guid: string, status: EntityStatus, target = 't') => proc({ processGuid: guid, targetInvGuid: target, status });
    expect(activeProcessFor('t', [p('a', EntityStatus.Awarded), p('b', EntityStatus.Active)])?.processGuid).toBe('b');
    expect(activeProcessFor('t', [p('a', EntityStatus.Completed)])?.processGuid).toBe('a');
    expect(activeProcessFor('t', [p('a', EntityStatus.Reactivated)])?.processGuid).toBe('a');
    expect(activeProcessFor('t', [p('a', EntityStatus.Awarded), p('b', EntityStatus.Failed), p('c', EntityStatus.Active, 'other')])).toBeUndefined();
  });
});
