// Moving something without a workflow: the row changes its parent. Everything that is decided about a move is here,
// as pure functions; `Save` only sends the request and applies the answer.

import { EntityStatus, FAILED_PROCESS_FALLBACK_MESSAGE, ProcessType, ResourceType, WorkflowType, newGuid } from './domain';
import type { Guid, Inventory, InventoryChange, Process, StartProcessRequest } from './domain';
import { hasSpace, isContainerContent, spaceNeeded, spaceUsed, type Holder } from './rules/capacity';
import type { ConfigIndex } from './rules/config-index';
import { isLive, type InventoryView } from './rules/view';
import type { Reason } from './save';

export type TransferKind = 'pickUp' | 'drop' | 'put' | 'take';

export interface TransferOrder {
  readonly kind: TransferKind;
  readonly item: Guid;
  /** Where to `put` it. */
  readonly chest?: Guid;
  /** The whole stack when left out, and always for a unique thing. */
  readonly quantity?: number;
}

export interface ReadyTransfer {
  readonly row: Inventory;
  readonly request: StartProcessRequest;
}

const WORKFLOW = { pickUp: WorkflowType.Pickup, drop: WorkflowType.Drop, put: WorkflowType.Manage, take: WorkflowType.Manage } as const;
const NOT_THERE = {
  pickUp: 'That is not here.',
  drop: 'You do not carry that.',
  put: 'You do not carry that.',
  take: 'That is not in a chest here.',
} as const;
const NOT_MOVABLE = {
  pickUp: 'cannot be picked up',
  drop: 'cannot be dropped',
  put: 'cannot be put in a chest',
  take: 'cannot be taken out',
} as const;

/**
 * Whether the game lets the player move this kind of thing. It marks what can be picked up (`canTx`) and what must stay
 * in the bag (`noDrop`). For a chest only the type counts, as in the built-in client. A token goes one way: games
 * use tokens to remember things, so they are not put away, but one that lies in a chest must be able to leave it.
 */
export function isMovable(kind: TransferKind, row: Inventory, index: ConfigIndex): boolean {
  const level = index.level(row.resourceLevelId);
  if (kind === 'put' || kind === 'take') {
    return !!level && isContainerContent(level.rscType) && (kind === 'take' || level.rscType !== ResourceType.Token);
  }
  const meta = index.resource(row.rscId)?.meta ?? index.resource(level?.resourceId ?? -1)?.meta;
  return meta?.canTx === 1 && (kind === 'pickUp' || meta.noDrop !== 1);
}

/** A chest the player can use: at the place or in the bag, finished, and with a `cap`. One without is only for show. */
export function isUsableChest(
  row: Inventory,
  { playerCharInvGuid, locationInvGuid }: Pick<InventoryView, 'playerCharInvGuid' | 'locationInvGuid'>,
  index: ConfigIndex,
): boolean {
  const level = index.level(row.resourceLevelId);
  const inReach = row.parentInvGuid !== undefined && [playerCharInvGuid, locationInvGuid].includes(row.parentInvGuid);
  return inReach && level?.rscType === ResourceType.Chest && level.cap > 0 && !row.inShop && isLive(row);
}

/** Why the bag or chest does not take it, by the engine's rules. */
function refusedBy(to: Inventory, holder: Holder, row: Inventory, quantity: number, items: readonly Inventory[], index: ConfigIndex): Reason | undefined {
  const typeOf = (i: Inventory): ResourceType | undefined => index.level(i.resourceLevelId)?.rscType;
  const holds = (i: Inventory): boolean => {
    const type = typeOf(i);
    return i.parentInvGuid === row.inventoryGuid && i.quantity > 0 && i.status !== EntityStatus.Deleted && type !== undefined && isContainerContent(type);
  };
  if (typeOf(row) === ResourceType.Chest && items.some(holds)) {
    return { code: 'container_not_empty', message: 'Empty it before picking it up.' };
  }
  const cap = index.level(to.resourceLevelId)?.cap ?? 0;
  const used = spaceUsed(to.inventoryGuid, holder, items, index);
  const needed = spaceNeeded(row, quantity, holder, index);
  if (hasSpace(cap, used, needed)) return undefined;
  return { code: 'no_space', message: `Not enough space: this needs ${needed} and there is room for ${Math.max(0, cap - used)}.` };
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
  const find = (guid: Guid | undefined): Inventory | undefined => view.items.find(i => i.inventoryGuid === guid);
  const chestAt = (guid: Guid | undefined): Inventory | undefined => {
    const chest = find(guid);
    return chest && isUsableChest(chest, view, index) ? chest : undefined;
  };

  const row = find(order.item);
  const from = kind === 'pickUp' ? locationInvGuid : kind === 'take' ? chestAt(row?.parentInvGuid)?.inventoryGuid : playerCharInvGuid;
  if (!row || !isLive(row) || !from || !playerCharInvGuid || !locationInvGuid || row.parentInvGuid !== from || row.inShop || row.inventoryGuid === playerCharInvGuid) {
    return { code: 'target_missing', message: NOT_THERE[kind] };
  }
  const chest = kind === 'put' ? chestAt(order.chest) : undefined;
  if (kind === 'put' && !chest) return { code: 'destination_not_found', message: 'That is not a chest you can use here.' };

  if (!isMovable(kind, row, index)) return { code: 'not_movable', message: `${nameOf(row)} ${NOT_MOVABLE[kind]}.` };
  // A negative quantity is unlimited stock, which the server never moves.
  if (row.quantity < 0) return { code: 'none_left', message: 'There is none of this item left.' };
  // The server moves a unique row whole, whatever the count.
  const unique = index.resource(index.level(row.resourceLevelId)?.resourceId ?? -1)?.isUnique;
  const quantity = (unique ? undefined : order.quantity) ?? row.quantity;
  if (quantity > row.quantity) return { code: 'quantity_out_of_range', message: `There are only ${row.quantity}.` };
  const to = kind === 'drop' ? undefined : (chest ?? find(playerCharInvGuid)); // a place has no limit
  const refused = to && refusedBy(to, chest ? 'chest' : 'bag', row, quantity, view.items, index);
  if (refused) return refused;
  return {
    row,
    request: {
      processGuid,
      procType: ProcessType.IsTransfer,
      workflowType: WORKFLOW[kind],
      targetInvGuid: row.inventoryGuid,
      destParentInvGuid: kind === 'drop' ? locationInvGuid : (chest?.inventoryGuid ?? playerCharInvGuid),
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
 * The rows of an answer that tell what a move did to the bag. The server names the moved thing on both sides, so its other
 * side is left out. A move into the bag can set off workflows, whose rows count wherever they are; other moves set off nothing.
 * A thing that was in the bag already (another tab moved it) is both sides on one row, with the amounts added up: it
 * counts as what was asked for. A reward never lands on that row.
 */
export function withoutOtherSide(rows: readonly InventoryChange[], { row, request }: ReadyTransfer): InventoryChange[] {
  const { destParentInvGuid: to, playerInvGuid: bag, quantity } = request;
  if (to !== bag) return rows.filter(r => r.parentInvGuid !== to);
  return rows.flatMap(r => {
    if (r.inventoryGuid !== row.inventoryGuid) return r;
    return r.parentInvGuid === bag ? { ...r, qtyChg: Math.min(r.qtyChg ?? 0, quantity) } : [];
  });
}
