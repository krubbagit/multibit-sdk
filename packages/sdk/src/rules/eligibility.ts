// Which workflows an inventory row offers and the small
// helpers that run beside them. Pure.

import { EntityStatus, NULL_GUID, ResourceType, SpecType, SysTriggerType, WorkflowType } from '../domain';
import type { Guid, Inventory, Process, WorkflowDef } from '../domain';
import type { ConfigIndex } from './config-index';
import { effectiveTags } from './requirements';
import type { InventoryView } from './view';

/** A real workflow, or a pseudo one (`workflowGuid` is the null GUID and it has no specs). */
export interface WorkflowOption {
  workflow: WorkflowDef;
  pseudo: boolean;
}

/** The types a scene icon / list card offers (process-lifecycle.md SCENE_ICON_WORKFLOW_TYPES + transfers). */
export const SCENE_TYPES: readonly WorkflowType[] = [
  WorkflowType.Harvest,
  WorkflowType.Open,
  WorkflowType.Produce,
  WorkflowType.Upgrade,
  WorkflowType.Destroy,
  WorkflowType.PlayStory,
  WorkflowType.Travel,
  WorkflowType.Pickup,
  WorkflowType.Drop,
];

const MENU_TYPES: readonly ResourceType[] = [
  ResourceType.MenuTravel,
  ResourceType.MenuJournal,
  ResourceType.MenuPlayerIcon,
  ResourceType.MenuPlayerInventory,
  ResourceType.MenuShop,
  ResourceType.MenuCrafting,
];

export function pseudoWorkflow(type: WorkflowType): WorkflowDef {
  return {
    workflowGuid: NULL_GUID,
    resourceLevelId: 0,
    name: '',
    workflowType: type,
    status: EntityStatus.Active,
    durationSecs: 0,
    durationTurns: 0,
    cooldown: 0,
    sysTrigger: SysTriggerType.None,
    autoExec: false,
    autoAward: true,
    quickAction: false,
    specs: [],
  };
}

/**
 * Real workflows of the requested types (not Draft; not system-triggered except Complete), then
 * pseudo ones from the row's state. A Buy/Sell request never gets pseudo workflows (they are not
 * valid from a shop row). Unlike the built-in client, a pseudo Pickup/Drop/Travel is added only when the
 * caller asked for that type, so a list can request exactly what it draws.
 */
export function availableWorkflows(
  inv: Inventory,
  types: readonly WorkflowType[],
  idx: ConfigIndex,
  view: InventoryView,
): WorkflowOption[] {
  const level = idx.level(inv.resourceLevelId);
  const real = (level?.workflows ?? []).filter(
    w =>
      types.includes(w.workflowType) &&
      (w.sysTrigger === SysTriggerType.None || w.workflowType === WorkflowType.Complete) &&
      w.status !== EntityStatus.Draft,
  );
  const options: WorkflowOption[] = real.map(workflow => ({ workflow, pseudo: false }));
  if (types.includes(WorkflowType.Buy) || types.includes(WorkflowType.Sell)) return options;

  const add = (type: WorkflowType): void => {
    options.push({ workflow: pseudoWorkflow(type), pseudo: true });
  };
  const meta = idx.resource(inv.rscId)?.meta ?? idx.resource(level?.resourceId ?? -1)?.meta;

  if (types.includes(WorkflowType.Pickup) && view.locationInvGuid !== undefined && inv.parentInvGuid === view.locationInvGuid && meta?.canTx === 1) {
    add(WorkflowType.Pickup);
  }
  if (types.includes(WorkflowType.Drop) && inv.parentInvGuid === view.playerCharInvGuid && meta?.canTx === 1 && meta?.noDrop !== 1) {
    add(WorkflowType.Drop);
  }
  if (types.includes(WorkflowType.Travel) && inv.parentInvGuid === undefined && inv.rscType === ResourceType.Location) {
    add(WorkflowType.Travel);
  }

  if (types.includes(WorkflowType.Open) && !options.some(o => o.workflow.workflowType === WorkflowType.Open)) {
    const rscType = level?.rscType ?? inv.rscType;
    if (MENU_TYPES.includes(rscType) || (rscType === ResourceType.Chest && (level?.cap ?? 0) > 0)) {
      add(WorkflowType.Open);
    }
  }
  return options;
}

/**
 * Infinite stock (negative quantity) or no item runs once; otherwise never more than the item has.
 * A request is never smaller than 1.
 */
export function clampQuantity(qty: number, item: Inventory | undefined): number {
  if (item === undefined || item.quantity < 0) return 1;
  const wanted = Number.isFinite(qty) ? Math.floor(qty) : 1;
  return Math.max(1, Math.min(wanted, item.quantity));
}

/** The capability a Harvest-style workflow requires of the player's gear, if any. */
export function requiredCapability(wf: WorkflowDef): { tagId: number; tagName: string } | undefined {
  const spec = wf.specs.find(s => s.specType === SpecType.ReqGearAttr && s.tagId !== undefined);
  return spec && spec.tagId !== undefined ? { tagId: spec.tagId, tagName: spec.tagName ?? 'capability' } : undefined;
}

/**
 * First player-held gear carrying the required capability. When
 * several qualify the first wins.
 */
export function capableGear(wf: WorkflowDef, idx: ConfigIndex, view: InventoryView): Inventory | undefined {
  const needed = requiredCapability(wf);
  if (!needed) return undefined;
  return view.items.find(
    i =>
      i.parentInvGuid === view.playerCharInvGuid &&
      i.quantity > 0 &&
      i.status !== EntityStatus.Deleted &&
      !i.inShop &&
      effectiveTags(i, idx).some(t => t.tagId === needed.tagId),
  );
}

/** a Reactivated, Active or Completed process on the target. */
export function activeProcessFor(targetInvGuid: Guid, processes: readonly Process[]): Process | undefined {
  return processes.find(
    p =>
      p.targetInvGuid === targetInvGuid &&
      (p.status === EntityStatus.Reactivated || p.status === EntityStatus.Active || p.status === EntityStatus.Completed),
  );
}
