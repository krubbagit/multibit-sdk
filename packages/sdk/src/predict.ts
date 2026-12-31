// What a call is expected to do, to show before the server has answered. Pure functions on a snapshot; what they make is
// marked `pending` and never becomes part of what is confirmed.

import { EntityStatus, ResourceType, SpecType, WhichInventory, WorkflowType } from './domain';
import type { Guid, Inventory, Process, StartProcessRequest, WorkflowDef } from './domain';
import { isPlaced } from './placement';
import type { ConfigIndex } from './rules/config-index';
import { lyingAt } from './state/inventory-model';
import { specParentInvGuid } from './rules/requirements';
import type { Snapshot } from './state/store';
import type { ReadyTransfer } from './transfers';

function take(from: Map<Guid, Inventory>, row: Inventory, quantity: number): void {
  if (row.quantity > quantity) from.set(row.inventoryGuid, { ...row, quantity: row.quantity - quantity, pending: true });
  else from.delete(row.inventoryGuid);
}

/**
 * A move, as the engine does it (its TransferInventoryAsync): a unique thing changes its holder, a stack goes onto the one
 * that is there. When there is none, the new stack has the guid of the process for an id until the server gives it one.
 * What moved is not worn any more; what is left of a stack still is.
 * In a 3D game it stands at the point of the request, or nowhere in particular, and a stack that stands somewhere takes
 * nothing in. A move to where it is already only changes that. In a 2D game a unique thing keeps its position.
 * There a new stack can also come back with the position of a used-up one, which only the answer tells.
 */
export function predictTransfer(at: Snapshot, { row, request }: ReadyTransfer, index: ConfigIndex): Snapshot {
  const { destParentInvGuid: parentInvGuid, processGuid: inventoryGuid, quantity, locX: x = null, locY: y = null, locZ: z, locRot: rot } = request;
  const point = { x, y, z, rot };
  const is3d = !!index.config.is3d;
  const byGuid = new Map(at.byGuid);
  const pending = true;
  if (row.parentInvGuid === parentInvGuid) {
    byGuid.set(row.inventoryGuid, { ...row, ...point, rot: rot ?? row.rot, pending });
  } else if (index.resource(index.level(row.resourceLevelId)?.resourceId ?? -1)?.isUnique) {
    byGuid.set(row.inventoryGuid, { ...row, parentInvGuid, slotTagId: undefined, ...(is3d && point), pending });
  } else {
    const onto = at.items.find(
      i =>
        (!is3d || (x === null && !isPlaced(i, is3d))) &&
        i.parentInvGuid === parentInvGuid &&
        i.resourceLevelId === row.resourceLevelId &&
        i.status === EntityStatus.Active &&
        i.quantity > 0 &&
        !i.inShop,
    ) ?? { ...row, inventoryGuid, parentInvGuid, slotTagId: undefined, startRscId: undefined, ...point, sc: undefined, fx: undefined, quantity: 0 };
    byGuid.set(onto.inventoryGuid, { ...onto, quantity: onto.quantity + quantity, pending });
    take(byGuid, row, quantity);
  }
  return at.with({ byGuid });
}

/**
 * The player walks into a place. What they carry comes along, and so do foes in a fight. `known` is what lies there as far
 * as that was read. Something in it that the player carries by now stays with them.
 */
export function predictEnter(at: Snapshot, place: Inventory, known: readonly Inventory[] = []): Snapshot {
  const { playerCharInvGuid: me, locationInvGuid: from = '' } = at;
  const to = place.inventoryGuid;
  const left = new Map(at.left).set(from, lyingAt(at, from, me));
  const items = left.get(to) ?? known;
  left.delete(to);
  const byGuid = new Map(at.byGuid).set(to, at.row(to) ?? place).set(me, { ...(at.row(me) as Inventory), parentInvGuid: to });
  const carried = at.with({ byGuid, locationInvGuid: to, left }).withPlace([]);
  return carried.with({ byGuid: new Map([...items.map(i => [i.inventoryGuid, i] as const), ...carried.byGuid]) });
}

/**
 * The inputs of a craft, as the engine takes them (its WorkflowSpecHandler.ProcessInputs): of each, the smallest stack
 * first. Undefined when that is nothing, or not certain: the server may look elsewhere for it than this SDK does.
 */
function withoutInputs(at: Snapshot, { specs }: WorkflowDef, runs: number, index: ConfigIndex): Map<Guid, Inventory> | undefined {
  const byGuid = new Map(at.byGuid);
  let isAny = false;
  for (const spec of specs) {
    if (spec.specType !== SpecType.InputResource || !spec.isConsumed || ['<', '<='].includes((spec.tagOperator ?? '').trim())) continue;
    const { quantity, whichInv, resourceLevelId } = spec;
    let left = quantity * runs;
    if (whichInv > WhichInventory.Location || !(left > 0) || index.level(resourceLevelId ?? -1)?.rscType === ResourceType.Harvestable) return undefined;
    const parent = specParentInvGuid(spec, index, at);
    const stacks = [...byGuid.values()]
      .filter(i => i.parentInvGuid === parent && i.resourceLevelId === resourceLevelId && !i.inShop && i.quantity > 0)
      .sort((a, b) => a.quantity - b.quantity);
    for (const row of stacks) {
      if (left > 0) take(byGuid, row, left);
      left -= row.quantity;
    }
    if (left > 0) return undefined;
    isAny = true;
  }
  return isAny ? byGuid : undefined;
}

/**
 * A start: its timer in a real-time game, and what a craft uses up. Never what it gives or changes: that depends on
 * chance, buffs and what else it sets off. Gives `at` itself when there is nothing to show.
 */
export function predictRun(at: Snapshot, workflow: WorkflowDef, request: StartProcessRequest, index: ConfigIndex, startMs: number): Snapshot {
  const byGuid = workflow.workflowType === WorkflowType.Craft ? withoutInputs(at, workflow, request.quantity, index) : undefined;
  const isTimed = workflow.durationSecs > 0 && !workflow.autoExec && !at.isTurnBased;
  if (!byGuid && !isTimed) return at;
  const timer = { ...request, status: EntityStatus.Active, completedSeconds: 0, createdOnMs: startMs, changes: [], modifiedProcesses: [], pending: true };
  return at.with({ ...(byGuid && { byGuid }), ...(isTimed && { processes: [...at.processes, timer as unknown as Process] }) });
}
