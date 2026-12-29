// The inventory snapshot every rule reads. The store produces one from
// its read model. Rules never hold state of their own.

import { EntityStatus } from '../domain';
import type { Guid, Inventory, Process } from '../domain';

/** Where an inventory row lives, from its parent. */
export type Scope = 'player' | 'location' | 'global';

export interface InventoryView {
  readonly playerCharInvGuid: Guid;
  /** The location the player is in (the player object's parent), when known. */
  readonly locationInvGuid: Guid | undefined;
  /** Player bag + global rows + the current location's rows (+ chest children). */
  readonly items: readonly Inventory[];
  readonly processes: readonly Process[];
  readonly currentTurn: number;
  readonly isTurnBased: boolean;
}

export function scopeOf(parentInvGuid: Guid | undefined, playerCharInvGuid: Guid): Scope {
  if (parentInvGuid === undefined) return 'global';
  return parentInvGuid === playerCharInvGuid ? 'player' : 'location';
}

/** Not used up, and not (Draft) a building still under construction. */
export const isLive = (i: Inventory): boolean =>
  i.quantity !== 0 && i.status !== EntityStatus.Deleted && i.status !== EntityStatus.Draft;
