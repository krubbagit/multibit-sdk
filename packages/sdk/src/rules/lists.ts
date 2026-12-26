// Shop lists.

import { EntityStatus, WorkflowType } from '../domain';
import type { Inventory, ResourceLevelDef } from '../domain';
import type { ConfigIndex } from './config-index';
import type { InventoryView } from './view';

const hasWorkflow = (level: ResourceLevelDef | undefined, type: WorkflowType): boolean =>
  !!level?.workflows.some(w => w.workflowType === type && w.status !== EntityStatus.Draft);

/**
 * Rows for sale: location and global rows (never the player's bag) with a Buy workflow on their
 * own level that are shop stacks or parentless. Unlike the built-in client (quantity > 0) an unlimited stack
 * (quantity < 0, the server's convention) stays offered; an empty stack does not.
 */
export function buyList(view: InventoryView, idx: ConfigIndex): Inventory[] {
  return view.items.filter(
    i =>
      i.parentInvGuid !== view.playerCharInvGuid &&
      i.quantity !== 0 &&
      i.status !== EntityStatus.Deleted &&
      (i.inShop || i.parentInvGuid === undefined) &&
      hasWorkflow(idx.level(i.resourceLevelId), WorkflowType.Buy),
  );
}

/** Rows the player holds with a Sell workflow on their own level. */
export function sellList(view: InventoryView, idx: ConfigIndex): Inventory[] {
  return view.items.filter(
    i =>
      i.parentInvGuid === view.playerCharInvGuid &&
      i.quantity > 0 &&
      i.status !== EntityStatus.Deleted &&
      hasWorkflow(idx.level(i.resourceLevelId), WorkflowType.Sell),
  );
}

/** Every config level with a Build workflow. No inventory row is needed (the live component reads config). */
export function buildList(idx: ConfigIndex): ResourceLevelDef[] {
  return idx.config.resources.flatMap(r => r.levels).filter(l => hasWorkflow(l, WorkflowType.Build));
}
