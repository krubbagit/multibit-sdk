// How much a bag or a chest holds, as the engine counts it (its InventoryCapCalculator.cs): the size of each thing
// times its quantity, against the `cap` of the holder's level.

import { EntityStatus, ResourceType } from '../domain';
import type { Guid, Inventory } from '../domain';
import type { ConfigIndex } from './config-index';

/** What something is put in. A recipe takes space in a chest and none in the bag. */
export type Holder = 'bag' | 'chest';

const TAKES_SPACE: readonly ResourceType[] = [
  ResourceType.Material,
  ResourceType.Gear,
  ResourceType.Powerup,
  ResourceType.LootBox,
  ResourceType.Chest,
];

const CONTAINER_CONTENT: readonly ResourceType[] = [
  ResourceType.Currency,
  ResourceType.Material,
  ResourceType.Gear,
  ResourceType.Recipe,
  ResourceType.Powerup,
  ResourceType.Token,
];

/** Types that make a chest count as not empty, which keeps it from being picked up. */
export const isContainerContent = (type: ResourceType): boolean => CONTAINER_CONTENT.includes(type);

/** Units of space `quantity` of something takes. */
export function spaceNeeded(row: Inventory, quantity: number, holder: Holder, idx: ConfigIndex): number {
  if (quantity <= 0) return 0;
  const level = idx.level(row.resourceLevelId);
  if (!level) return quantity;
  if (level.rscType === ResourceType.Recipe) return holder === 'chest' ? quantity : 0;
  return TAKES_SPACE.includes(level.rscType) ? (idx.resource(level.resourceId)?.invSpace ?? 1) * quantity : 0;
}

/** Units of space taken in a bag or chest. Things still being built count too. */
export function spaceUsed(holderGuid: Guid, holder: Holder, items: readonly Inventory[], idx: ConfigIndex): number {
  return items
    .filter(i => i.parentInvGuid === holderGuid && !i.inShop && i.status !== EntityStatus.Deleted)
    .reduce((sum, i) => sum + spaceNeeded(i, i.quantity, holder, idx), 0);
}

/** A `cap` of 0 or less is no limit. */
export const hasSpace = (cap: number, used: number, needed: number): boolean => cap <= 0 || used + needed <= cap;
