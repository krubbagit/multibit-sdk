// The inventory read model: a guid-indexed map of every row the client knows, updated by pure
// functions. The store holds one of these.

import { EntityStatus } from '../domain';
import type { GameState, Guid, Inventory, InventoryChange } from '../domain';

export interface InventoryModel {
  readonly byGuid: ReadonlyMap<Guid, Inventory>;
}

export function modelFromState(state: GameState): InventoryModel {
  return { byGuid: new Map(state.inventory.map(i => [i.inventoryGuid, i])) };
}

/** Walks up from a row, through what holds it, to the first of these. Something else, or undefined, when none of them holds it. */
function heldBy({ byGuid }: InventoryModel, row: Inventory, holders: readonly Guid[]): Guid | undefined {
  const seen = new Set<Guid>(); // a row can end up inside itself
  let at = row.parentInvGuid;
  while (at !== undefined && !holders.includes(at) && !seen.has(at)) {
    seen.add(at);
    at = byGuid.get(at)?.parentInvGuid;
  }
  return at;
}

/** What lies at a place, with what is in it. Not the player, who can be there, and nothing they carry. */
export const lyingAt = (model: InventoryModel, place: Guid, playerCharInvGuid: Guid): Inventory[] =>
  [...model.byGuid.values()].filter(row => row.inventoryGuid !== playerCharInvGuid && heldBy(model, row, [playerCharInvGuid, place]) === place);

/**
 * Replaces everything that lives at the location with a fresh `forLocation` read. The player
 * object (whose parent is the location), every global row and all the player carries are kept, also what
 * is in a carried chest: only the save itself brings those rows, a place read does not.
 */
export function replaceLocation(
  model: InventoryModel,
  _locationInvGuid: Guid,
  rows: readonly Inventory[],
  playerCharInvGuid: Guid,
): InventoryModel {
  const next = new Map<Guid, Inventory>();
  for (const [guid, row] of model.byGuid) {
    if (guid === playerCharInvGuid || row.parentInvGuid === undefined || heldBy(model, row, [playerCharInvGuid]) === playerCharInvGuid) next.set(guid, row);
  }
  for (const row of rows) next.set(row.inventoryGuid, row);
  return { byGuid: next };
}

/** A change row without its response-only fields. */
export function stored(change: InventoryChange, previous: Inventory | undefined): Inventory {
  const { qtyChg: _qtyChg, leveledUpTo: _leveledUpTo, ...row } = change;
  const result: Inventory = { ...row };
  if (result.assignedToProcessGuid === undefined && previous?.assignedToProcessGuid !== undefined) {
    result.assignedToProcessGuid = previous.assignedToProcessGuid; // the built-in client preserves it
  }
  return result;
}

/**
 * Merges response deltas. Quantities are ABSOLUTE (a change replaces the stored quantity; `qtyChg`
 * is for toasts), which makes re-applying a delta idempotent. A row is removed at quantity 0 or when
 * Deleted; a negative quantity (unlimited stock) is kept, and so is the current place, whose quantity is its visits.
 * Rows belonging to another location are ignored. The input model and change objects are never mutated.
 */
export function applyChanges(
  model: InventoryModel,
  changes: readonly InventoryChange[],
  playerCharInvGuid: Guid,
  locationInvGuid: Guid | undefined,
): InventoryModel {
  const byGuid = new Map(model.byGuid);
  const acceptsParent = (parent: Guid | undefined): boolean =>
    parent === undefined || parent === playerCharInvGuid || parent === locationInvGuid || byGuid.has(parent);

  for (const change of changes) {
    const guid = change.inventoryGuid;
    if (change.status === EntityStatus.Deleted || (change.quantity === 0 && guid !== locationInvGuid)) byGuid.delete(guid);
    else if (acceptsParent(change.parentInvGuid)) byGuid.set(guid, stored(change, byGuid.get(guid))); // else another place's item
  }
  return { byGuid };
}

const hasOrd = (i: Inventory): boolean => Number.isFinite(i.ord) && i.ord > 0;

/**
 * One deterministic list order: the server's spawn `ord` ascending (Inventories.ord is
 * AUTO_INCREMENT), then name, then inventoryGuid. A row without a usable ord (a process response
 * may not carry one) sorts after every row that has one, so a merge lists rows the way a reload does.
 */
export function compareInventory(a: Inventory, b: Inventory): number {
  const aOrd = hasOrd(a);
  const bOrd = hasOrd(b);
  if (aOrd !== bOrd) return aOrd ? -1 : 1;
  if (aOrd && a.ord !== b.ord) return a.ord - b.ord;
  const byName = (a.name ?? '').localeCompare(b.name ?? '');
  if (byName !== 0) return byName;
  return a.inventoryGuid < b.inventoryGuid ? -1 : a.inventoryGuid > b.inventoryGuid ? 1 : 0;
}
