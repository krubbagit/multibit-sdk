// Shared builders for rules, state and play tests: inventory rows, views, and the Designer FTUE
// (game 579) start state as the server hands it out.

import { game579Config, syntheticConfig } from '../../testing/config-fixtures';
import { EntityStatus, ProcessType, ResourceType } from '../../domain';
import type { GameConfig, Inventory, Process } from '../../domain';
import { buildConfigIndex, type ConfigIndex } from '../config-index';
import type { InventoryView } from '../view';

export const PLAYER = 'player-guid';
export const LOC = 'loc-guid';

let seq = 0;

export function inv(partial: Partial<Inventory> & { resourceLevelId: number }): Inventory {
  seq += 1;
  return {
    inventoryGuid: `inv-${seq}`,
    quantity: 1,
    rscType: ResourceType.Material,
    rscId: 0,
    lvl: 1,
    x: null,
    y: null,
    ord: seq,
    status: EntityStatus.Active,
    inShop: false,
    tags: [],
    ...partial,
  };
}

export function proc(partial: Partial<Process> & { processGuid: string }): Process {
  return {
    status: EntityStatus.Awarded,
    procType: ProcessType.IsWorkflow,
    targetInvGuid: '',
    playerInvGuid: PLAYER,
    locationInvGuid: LOC,
    quantity: 1,
    completedSeconds: 0,
    totalSeconds: 0,
    startTurn: 0,
    totalTurns: 0,
    requiresUnpack: false,
    changes: [],
    modifiedProcesses: [],
    buffedQuantity: 1,
    buffedChance: 100,
    ...partial,
  };
}

export function makeView(items: Inventory[], extra: Partial<InventoryView> = {}): InventoryView {
  return {
    playerCharInvGuid: PLAYER,
    locationInvGuid: LOC,
    items,
    processes: [],
    currentTurn: 0,
    isTurnBased: false,
    ...extra,
  };
}

export const L579 = {
  startLocation: 30741,
  frono: 30742,
  toOverlook: 30749,
  sawmill: 35417,
  lumber: 35416,
  journal: 36231,
  dream: 36230,
  gold: 43578,
  wood: 43579,
  stone: 43580,
  tree: 43581,
  axe1: 43582,
  axe2: 43583,
} as const;

export interface World579 {
  config: GameConfig;
  idx: ConfigIndex;
  items: Inventory[];
  view: InventoryView;
  byLevel(levelId: number, where?: (i: Inventory) => boolean): Inventory;
}

/** The fresh 579 state: Gold 30 in the bag; the location rows; the global shop Axe and Wood 20. */
export function start579(overrides: { gold?: number } = {}): World579 {
  const config = game579Config();
  const idx = buildConfigIndex(config);
  const items: Inventory[] = [
    inv({ inventoryGuid: LOC, resourceLevelId: L579.startLocation, rscType: ResourceType.Location, quantity: 1 }),
    inv({ inventoryGuid: PLAYER, resourceLevelId: L579.frono, rscType: ResourceType.Character, parentInvGuid: LOC }),
    inv({ resourceLevelId: L579.gold, rscType: ResourceType.Currency, quantity: overrides.gold ?? 30, parentInvGuid: PLAYER }),
    inv({ resourceLevelId: L579.toOverlook, rscType: ResourceType.Navigation, parentInvGuid: LOC }),
    inv({ resourceLevelId: L579.sawmill, rscType: ResourceType.Factory, quantity: 0, parentInvGuid: LOC }),
    inv({ resourceLevelId: L579.journal, rscType: ResourceType.Interactable, parentInvGuid: LOC }),
    inv({ resourceLevelId: L579.tree, rscType: ResourceType.Harvestable, parentInvGuid: LOC }),
    inv({ resourceLevelId: L579.wood, quantity: 1, parentInvGuid: LOC }),
    inv({ resourceLevelId: L579.stone, quantity: 1, parentInvGuid: LOC }),
    inv({ resourceLevelId: L579.axe1, rscType: ResourceType.Gear, quantity: 1, inShop: true }),
    inv({ resourceLevelId: L579.wood, quantity: 20, inShop: true }),
  ];
  const view = makeView(items);
  return {
    config,
    idx,
    items,
    view,
    byLevel: (levelId, where = () => true) => {
      const found = items.find(i => i.resourceLevelId === levelId && where(i));
      if (!found) throw new Error(`no inventory row for level ${levelId}`);
      return found;
    },
  };
}

export function withItems(world: World579, extra: Inventory[], drop: (i: Inventory) => boolean = () => false): World579 {
  const items = [...world.items.filter(i => !drop(i)), ...extra];
  return { ...world, items, view: { ...world.view, items } };
}

export function synthetic() {
  const config = syntheticConfig();
  return { config, idx: buildConfigIndex(config) };
}
