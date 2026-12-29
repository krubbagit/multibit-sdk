// What a call is expected to do, to show before the server has answered. Pure functions on a snapshot; what they make is
// marked `pending` and never becomes part of what is confirmed.

import { EntityStatus } from './domain';
import type { ConfigIndex } from './rules/config-index';
import type { Snapshot } from './state/store';
import type { ReadyTransfer } from './transfers';

/**
 * A move, as the engine does it (its TransferInventoryAsync): a unique thing changes its holder, a stack goes onto the one
 * that is there. When there is none, the new stack has the guid of the process for an id until the server gives it one.
 */
export function predictTransfer(at: Snapshot, { row, request }: ReadyTransfer, index: ConfigIndex): Snapshot {
  const { destParentInvGuid: parentInvGuid, processGuid: inventoryGuid, quantity } = request;
  const byGuid = new Map(at.byGuid);
  const pending = true;
  if (index.resource(index.level(row.resourceLevelId)?.resourceId ?? -1)?.isUnique) {
    byGuid.set(row.inventoryGuid, { ...row, parentInvGuid, pending });
  } else {
    const onto = at.items.find(
      i =>
        i.parentInvGuid === parentInvGuid &&
        i.resourceLevelId === row.resourceLevelId &&
        i.status === EntityStatus.Active &&
        i.quantity > 0 &&
        !i.inShop,
    ) ?? { ...row, inventoryGuid, parentInvGuid, quantity: 0 };
    byGuid.set(onto.inventoryGuid, { ...onto, quantity: onto.quantity + quantity, pending });
    if (row.quantity > quantity) byGuid.set(row.inventoryGuid, { ...row, quantity: row.quantity - quantity, pending });
    else byGuid.delete(row.inventoryGuid);
  }
  return at.with({ byGuid });
}
