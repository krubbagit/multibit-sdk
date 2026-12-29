// Moving something without a workflow: the row changes its parent. Everything that is decided about a move is here,
// as pure functions; `Save` only sends the request and applies the answer.

import { ProcessType, WorkflowType, newGuid } from './domain';
import type { Guid, Inventory, StartProcessRequest } from './domain';
import type { ConfigIndex } from './rules/config-index';
import type { InventoryView } from './rules/view';
import type { Reason } from './save';

export type TransferKind = 'pickUp' | 'drop';

export interface TransferOrder {
  readonly kind: TransferKind;
  readonly item: Guid;
  /** The whole stack when left out. */
  readonly quantity?: number;
}

export interface ReadyTransfer {
  readonly row: Inventory;
  readonly request: StartProcessRequest;
}

const WORKFLOW = { pickUp: WorkflowType.Pickup, drop: WorkflowType.Drop } as const;
const NOT_THERE = { pickUp: 'That is not here.', drop: 'You do not carry that.' } as const;
const NOT_MOVABLE = { pickUp: 'cannot be picked up', drop: 'cannot be dropped' } as const;

/** The game marks what the player may carry (`canTx`) and what must stay in the bag (`noDrop`). */
export function isMovable(kind: TransferKind, row: Inventory, index: ConfigIndex): boolean {
  const meta = index.resource(row.rscId)?.meta ?? index.resource(index.level(row.resourceLevelId)?.resourceId ?? -1)?.meta;
  return meta?.canTx === 1 && (kind === 'pickUp' || meta.noDrop !== 1);
}

/** Why the move cannot happen, or the request to send. */
export function planTransfer(
  order: TransferOrder,
  view: InventoryView,
  index: ConfigIndex,
  nameOf: (row: Inventory) => string,
  processGuid: Guid = newGuid(),
): ReadyTransfer | Reason {
  const { kind } = order;
  const { playerCharInvGuid, locationInvGuid } = view;
  const [from, to] = kind === 'pickUp' ? [locationInvGuid, playerCharInvGuid] : [playerCharInvGuid, locationInvGuid];
  const row = view.items.find(i => i.inventoryGuid === order.item);
  if (!row || !from || !to || !locationInvGuid || row.parentInvGuid !== from || row.inShop || row.inventoryGuid === playerCharInvGuid) {
    return { code: 'target_missing', message: NOT_THERE[kind] };
  }
  if (!isMovable(kind, row, index)) return { code: 'not_movable', message: `${nameOf(row)} ${NOT_MOVABLE[kind]}.` };
  const quantity = order.quantity ?? Math.max(1, row.quantity);
  if (quantity > row.quantity) return { code: 'quantity_out_of_range', message: `There are only ${row.quantity}.` };
  return {
    row,
    request: {
      processGuid,
      procType: ProcessType.IsTransfer,
      workflowType: WORKFLOW[kind],
      targetInvGuid: row.inventoryGuid,
      destParentInvGuid: to,
      playerInvGuid: playerCharInvGuid,
      locationInvGuid,
      quantity,
    },
  };
}
