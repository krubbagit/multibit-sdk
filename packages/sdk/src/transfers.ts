// Moving something without a workflow: the row changes its parent. Everything that is decided about a move is here,
// as pure functions; `Save` only sends the request and applies the answer.

import { EntityStatus, FAILED_PROCESS_FALLBACK_MESSAGE, ProcessType, ResourceType, WorkflowType, newGuid } from './domain';
import type { Guid, Inventory, Process, StartProcessRequest } from './domain';
import { hasSpace, isContainerContent, spaceNeeded, spaceUsed } from './rules/capacity';
import type { ConfigIndex } from './rules/config-index';
import { isLive, type InventoryView } from './rules/view';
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

/** Why the holder does not take it, by the engine's rules. */
function refusedBy(holder: Inventory, row: Inventory, quantity: number, items: readonly Inventory[], index: ConfigIndex): Reason | undefined {
  const typeOf = (i: Inventory): ResourceType | undefined => index.level(i.resourceLevelId)?.rscType;
  const holds = (i: Inventory): boolean => {
    const type = typeOf(i);
    return i.parentInvGuid === row.inventoryGuid && i.quantity > 0 && i.status !== EntityStatus.Deleted && type !== undefined && isContainerContent(type);
  };
  if (typeOf(row) === ResourceType.Chest && items.some(holds)) {
    return { code: 'container_not_empty', message: 'Empty it before picking it up.' };
  }
  const cap = index.level(holder.resourceLevelId)?.cap ?? 0;
  const used = spaceUsed(holder.inventoryGuid, 'bag', items, index);
  const needed = spaceNeeded(row, quantity, 'bag', index);
  if (hasSpace(cap, used, needed)) return undefined;
  return { code: 'no_space', message: `Not enough space: this needs ${needed}, and ${Math.max(0, cap - used)} is free.` };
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
  if (!row || !isLive(row) || !from || !to || !locationInvGuid || row.parentInvGuid !== from || row.inShop || row.inventoryGuid === playerCharInvGuid) {
    return { code: 'target_missing', message: NOT_THERE[kind] };
  }
  if (!isMovable(kind, row, index)) return { code: 'not_movable', message: `${nameOf(row)} ${NOT_MOVABLE[kind]}.` };
  // A negative quantity is unlimited stock, which the server never moves.
  if (row.quantity < 0) return { code: 'none_left', message: 'There is none of this item left.' };
  const quantity = order.quantity ?? row.quantity;
  if (quantity > row.quantity) return { code: 'quantity_out_of_range', message: `There are only ${row.quantity}.` };
  const holder = kind === 'pickUp' ? view.items.find(i => i.inventoryGuid === to) : undefined; // a place has no limit
  const refused = holder && refusedBy(holder, row, quantity, view.items, index);
  if (refused) return refused;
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

/**
 * The server's codes that come with a sentence for the player. `transfer_failed` is left out on purpose: its text can
 * be a raw error, as can that of a code which is newer than this version.
 */
const CODES_WITH_TEXT: readonly string[] = [
  'item_not_found',
  'destination_not_found',
  'container_not_empty',
  'no_space',
  'none_left',
  'quantity_out_of_range',
];

/**
 * Why the server refused a transfer; undefined when it moved. A refusal is an HTTP 200: with a code and status Failed,
 * or, from an older server, only with a text. Use it on the answer to a transfer only.
 */
export function transferRefusal(answer: Pick<Process, 'status' | 'errMsg' | 'errCode'>): Reason | undefined {
  const text = answer.errMsg?.trim();
  const code = answer.errCode?.trim();
  if (answer.status !== EntityStatus.Failed && !text && !code) return undefined;
  const message = text && (!code || CODES_WITH_TEXT.includes(code)) ? text : FAILED_PROCESS_FALLBACK_MESSAGE;
  return { code: code === 'item_not_found' ? 'target_missing' : code || 'rejected', message };
}

/**
 * What an answer to a transfer means: refused, or how many the bag gained or lost. That is the quantity asked for, since
 * the server moves all of it or nothing. Counting the bag before and after would mix up two moves on their way at once.
 */
export function transferOutcome(answer: Process, { request }: ReadyTransfer): { bagDelta: number } | Reason {
  const intoBag = request.destParentInvGuid === request.playerInvGuid;
  return transferRefusal(answer) ?? { bagDelta: intoBag ? request.quantity : -request.quantity };
}
