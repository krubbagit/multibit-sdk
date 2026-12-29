import { describe, expect, it } from 'vitest';
import { EntityStatus, ProcessType, ResourceType, SpecType, WhichInventory, WorkflowType } from '../domain';
import type { Inventory, StartProcessRequest, WorkflowDef, WorkflowSpecDef } from '../domain';
import { predictRun, predictTransfer } from '../predict';
import { buildConfigIndex } from '../rules/config-index';
import { LOC, PLAYER, inv, start579, L579 } from '../rules/__tests__/helpers';
import { buildStartRequest } from '../start-request';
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

describe('predictTransfer of something worn', () => {
  const TANK = 9001;
  const slots = (view: Snapshot, row: Inventory, quantity = row.quantity) => {
    const request = { processGuid: 'guid', procType: ProcessType.IsTransfer, targetInvGuid: row.inventoryGuid, destParentInvGuid: LOC, playerInvGuid: PLAYER, locationInvGuid: LOC, quantity };
    return predictTransfer(view, { row, request }, store.index).items.map(i => [i.inventoryGuid, i.parentInvGuid, i.quantity, i.slotTagId]);
  };
  const worn = (inventoryGuid: string, resourceLevelId: number, quantity = 1) => inv({ inventoryGuid, resourceLevelId, parentInvGuid: PLAYER, quantity, slotTagId: TANK });

  it('a unique thing is taken off', () => {
    const axe = worn('axe', L579.axe1);
    expect(slots(at(axe), axe)).toEqual([['axe', LOC, 1, undefined]]);
  });

  it('a whole stack is taken off; what is left of one stays on', () => {
    const stack = worn('stack', L579.lumber, 3);
    expect(slots(at(stack), stack)).toEqual([['guid', LOC, 3, undefined]]);
    expect(slots(at(stack), stack, 1)).toEqual([['stack', PLAYER, 2, TANK], ['guid', LOC, 1, undefined]]);
  });
});

describe('predictTransfer: where it stands then', () => {
  const [in2d, in3d] = [false, true].map(is3d => buildConfigIndex({ ...config, ...(is3d && { is3d }) }));
  const old = { x: 5, y: 6, z: 0.9, rot: 45, sc: 2, fx: true };
  const nowhere = { x: null, y: null, z: undefined, rot: undefined };
  const point = { locX: 0, locY: -1.5, locZ: 0 };
  const lumber = (inventoryGuid: string, parentInvGuid: string, more: Partial<Inventory> = {}): Inventory =>
    inv({ inventoryGuid, resourceLevelId: L579.lumber, parentInvGuid, quantity: 3, ...more });
  const axe = (parentInvGuid: string, more: Partial<Inventory> = {}): Inventory => inv({ inventoryGuid: 'axe', resourceLevelId: L579.axe1, parentInvGuid, ...more });
  /** Every row but the one that moves, and that one by its id, with position and look. */
  const move = (index: typeof in2d, row: Inventory, to: string, more: Partial<StartProcessRequest> = {}, ...others: Inventory[]) => {
    const request = { processGuid: 'guid', procType: ProcessType.IsTransfer, targetInvGuid: row.inventoryGuid, destParentInvGuid: to, playerInvGuid: PLAYER, locationInvGuid: LOC, quantity: row.quantity, ...more };
    const { items } = predictTransfer(at(row, ...others), { row, request }, index);
    return Object.fromEntries(items.map(({ inventoryGuid, quantity, x, y, z, rot, sc, fx }) => [inventoryGuid, { quantity, x, y, z, rot, sc, fx }]));
  };

  it('inside its place: the new position, and the turn it had unless one is given', () => {
    expect(move(in3d, axe(LOC, old), LOC, point)).toEqual({ axe: { quantity: 1, ...old, x: 0, y: -1.5, z: 0 } });
    expect(move(in3d, axe(LOC, old), LOC, { ...point, locRot: 0 })).toEqual({ axe: { quantity: 1, ...old, x: 0, y: -1.5, z: 0, rot: 0 } });
    // A stack too: the same row, whole, although others of its kind are there.
    const others = [lumber('placed', LOC, { x: 0, y: -1.5 }), lumber('loose', LOC)];
    const moved = move(in3d, lumber('stack', LOC, old), LOC, point, ...others);
    expect(moved).toMatchObject({ stack: { quantity: 3, ...old, x: 0, y: -1.5, z: 0 }, placed: { quantity: 3 }, loose: { quantity: 3 } });
  });

  it('inside its place without a position: it stays there, and has none', () => {
    expect(move(in3d, axe(LOC, old), LOC, { unplace: true })).toEqual({ axe: { ...old, quantity: 1, x: null, y: null, z: undefined } });
    expect(move(in3d, lumber('stack', LOC, old), LOC, { unplace: true }, lumber('loose', LOC))).toMatchObject({ stack: { quantity: 3, x: null }, loose: { quantity: 3 } });
  });

  it('a unique thing that is moved elsewhere in 3D keeps its size and mirror, not its position or turn', () => {
    const look = { sc: 2, fx: true };
    expect(move(in3d, axe(PLAYER, old), LOC)).toEqual({ axe: { quantity: 1, ...nowhere, ...look } });
    expect(move(in3d, axe(LOC, old), PLAYER)).toEqual({ axe: { quantity: 1, ...nowhere, ...look } });
    expect(move(in3d, axe(PLAYER, old), LOC, point)).toEqual({ axe: { quantity: 1, x: 0, y: -1.5, z: 0, rot: undefined, ...look } });
    expect(move(in3d, axe(PLAYER, old), LOC, { ...point, locRot: 30 })).toEqual({ axe: { quantity: 1, x: 0, y: -1.5, z: 0, rot: 30, ...look } });
  });

  it('a stack with a point is always one of its own, and looks plain', () => {
    const others = [lumber('placed', LOC, { ...old, x: 0, y: -1.5, z: 0 }), lumber('loose', LOC)];
    const after = move(in3d, lumber('bag', PLAYER, old), LOC, { ...point, locRot: 30, quantity: 1 }, ...others);
    expect(after).toMatchObject({ bag: { quantity: 2, ...old }, placed: { quantity: 3 }, loose: { quantity: 3 } });
    expect(after.guid).toEqual({ quantity: 1, x: 0, y: -1.5, z: 0, rot: 30, sc: undefined, fx: undefined });
  });

  it('a stack without a point goes onto one without a position only', () => {
    const placed = lumber('placed', LOC, { ...old, x: 0, y: 0 });
    expect(move(in3d, lumber('bag', PLAYER), LOC, {}, placed, lumber('loose', LOC))).toMatchObject({ placed: { quantity: 3 }, loose: { quantity: 6 } });
    expect(move(in3d, lumber('bag', PLAYER, old), LOC, {}, placed)).toMatchObject({ placed: { quantity: 3 }, guid: { quantity: 3, ...nowhere, sc: undefined, fx: undefined } });
  });

  it('in 2D a stack goes onto whatever is there; a new one has no position, a unique thing keeps its own', () => {
    expect(move(in2d, lumber('bag', PLAYER), LOC, {}, lumber('placed', LOC, old))).toEqual({ placed: { quantity: 6, ...old } });
    expect(move(in2d, lumber('bag', PLAYER, old), LOC)).toEqual({ guid: { quantity: 3, ...nowhere, sc: undefined, fx: undefined } });
    expect(move(in2d, axe(PLAYER, old), LOC)).toEqual({ axe: { quantity: 1, ...old } });
  });
});

describe('predictRun', () => {
  const input = (more: Partial<WorkflowSpecDef> = {}): WorkflowSpecDef => ({
    workflowSpecId: 1,
    specType: SpecType.InputResource,
    resourceLevelId: L579.wood,
    quantity: 2,
    isConsumed: true,
    whichInv: WhichInventory.Player,
    chance: 100,
    ...more,
  });
  const craft = (more: Partial<WorkflowDef> = {}, ...specs: WorkflowSpecDef[]): WorkflowDef => ({
    ...config.resources.flatMap(r => r.levels).flatMap(l => l.workflows)[0],
    workflowType: WorkflowType.Craft,
    durationSecs: 0,
    autoExec: false,
    specs,
    ...more,
  });
  const wood = (inventoryGuid: string, quantity: number, more: Partial<Inventory> = {}): Inventory =>
    inv({ inventoryGuid, resourceLevelId: L579.wood, parentInvGuid: PLAYER, quantity, ...more });
  const run = (view: Snapshot, workflow: WorkflowDef, quantity = 1): Snapshot => {
    const request = buildStartRequest({ workflow, target: undefined, quantity, playerInvGuid: PLAYER, locationInvGuid: LOC }, 'guid');
    const before = JSON.stringify([view.items, view.processes]);
    const after = predictRun(view, workflow, { ...request, quantity }, store.index, 5000);
    expect(JSON.stringify([view.items, view.processes])).toBe(before);
    return after;
  };
  const left = (...args: Parameters<typeof run>) => run(...args).items.map(i => [i.inventoryGuid, i.quantity, i.pending]);

  it('takes the inputs of a craft from the smallest stack first', () => {
    const view = at(wood('big', 5), wood('small', 1), wood('here', 9, { parentInvGuid: LOC }), wood('shop', 1, { inShop: true }));
    expect(left(view, craft({}, input()))).toEqual([['big', 4, true], ['here', 9, undefined], ['shop', 1, undefined]]);
    expect(left(view, craft({}, input()), 3)).toEqual([['here', 9, undefined], ['shop', 1, undefined]]);
    for (const whichInv of [WhichInventory.Location, WhichInventory.Default]) {
      expect(left(view, craft({}, input({ whichInv })))[2]).toEqual(['here', 7, true]);
    }
  });

  it('adds up two inputs of one thing', () => {
    expect(left(at(wood('bag', 5)), craft({}, input(), input({ quantity: 1 })))).toEqual([['bag', 2, true]]);
    const view = at(wood('bag', 5));
    expect(run(view, craft({}, input({ quantity: 3 }), input({ quantity: 3 })))).toBe(view);
  });

  it.each<[string, WorkflowDef]>([
    ['another type than a craft', craft({ workflowType: WorkflowType.Produce }, input())],
    ['an optional input', craft({}, input({ specType: SpecType.OptionalInputResource }))],
    ['one that is only needed', craft({}, input({ isConsumed: false }))],
    ['an upper limit', craft({}, input({ tagOperator: '<=' }), input({ tagOperator: ' < ' }))],
    ['a place the server may see otherwise', craft({}, input(), input({ whichInv: WhichInventory.BothPlayerFirst }))],
    ['too little for all', craft({}, input(), input({ resourceLevelId: L579.stone }))],
    ['a strange amount', craft({}, input({ quantity: 0 }))],
  ])('predicts nothing for %s', (_, workflow) => {
    const view = at(wood('bag', 5));
    expect(run(view, workflow)).toBe(view);
  });

  it('predicts nothing when an input stands in the scene and is harvested', () => {
    const tree = store.index.level(L579.tree)!;
    expect(tree.rscType).toBe(ResourceType.Harvestable);
    const view = at(wood('bag', 5), inv({ resourceLevelId: L579.tree, parentInvGuid: LOC, quantity: 5 }));
    expect(run(view, craft({}, input(), input({ resourceLevelId: L579.tree })))).toBe(view);
  });

  it('starts the timer of whatever takes time, at the time of the call', () => {
    const workflow = craft({ workflowType: WorkflowType.Produce, durationSecs: 10 });
    expect(run(at(), workflow).processes).toMatchObject([
      { processGuid: 'guid', workflowGuid: workflow.workflowGuid, status: EntityStatus.Active, createdOnMs: 5000, pending: true },
    ]);
  });

  it('starts none in a turn-based game, and none that runs by itself', () => {
    for (const [view, more] of [[at().with({ isTurnBased: true }), {}], [at(), { autoExec: true }]] as const) {
      expect(run(view, craft({ durationSecs: 10, ...more }))).toBe(view);
    }
  });
});
