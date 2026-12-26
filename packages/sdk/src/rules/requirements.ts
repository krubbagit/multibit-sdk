// "Can this workflow start?" - the client-side hint that mirrors the server's checks. The server
// is authoritative; where the built-in client disagrees with the server (attribute requirements are
// SUMMED by the built-in client but checked PER ITEM by the server) the server wins.
//
// Pure: time and state are parameters; nothing here imports the port or the network.

import { EntityStatus, ResourceType, SpecType, WhichInventory } from '../domain';
import type { Guid, Inventory, ResourceTagDef, WorkflowDef, WorkflowSpecDef } from '../domain';
import type { ConfigIndex } from './config-index';
import type { InventoryView } from './view';

/** Blank or unknown operators mean `>=`; `y` means "at least 1". */
export function evaluateOperator(available: number, op: string | undefined, required: number): boolean {
  switch ((op ?? '').trim() || '>=') {
    case 'y':
      return available >= 1;
    case '=':
      return available === required;
    case '<':
      return available < required;
    case '<=':
      return available <= required;
    case '>':
      return available > required;
    default:
      return available >= required;
  }
}

/** Matches the server's DetermineParentInventoryGuid. */
export function specParentInvGuid(spec: WorkflowSpecDef, idx: ConfigIndex, view: InventoryView): Guid | undefined {
  const level = spec.resourceLevelId === undefined ? undefined : idx.level(spec.resourceLevelId);
  // Skills and research always belong to the player (server ResourceTypeTraits.IsPlayerScoped).
  if (level && (level.rscType === ResourceType.Skill || level.rscType === ResourceType.Research)) {
    return view.playerCharInvGuid;
  }
  if (level && level.rscType === ResourceType.Harvestable) return view.locationInvGuid;
  if (spec.whichInv === WhichInventory.Location || spec.whichInv === WhichInventory.Default) return view.locationInvGuid;
  return view.playerCharInvGuid;
}

/** A level plus every higher level of the same resource (a non-consumed requirement is met by those). */
function qualifyingLevelIds(requiredLevelId: number, idx: ConfigIndex): number[] {
  const required = idx.level(requiredLevelId);
  const resource = required ? idx.resource(required.resourceId) : undefined;
  if (!required || !resource) return [requiredLevelId];
  const ids = resource.levels.filter(l => l.level >= required.level).map(l => l.resourceLevelId);
  return ids.length > 0 ? ids : [requiredLevelId];
}

/** Total quantity that can satisfy a quantity-style spec. */
export function availableQuantity(spec: WorkflowSpecDef, idx: ConfigIndex, view: InventoryView): number {
  if (
    spec.specType !== SpecType.InputResource &&
    spec.specType !== SpecType.ReqSkill &&
    spec.specType !== SpecType.ReqResearch
  ) {
    return 0;
  }
  if (spec.resourceLevelId === undefined || !idx.level(spec.resourceLevelId)) return 0;
  const parent = specParentInvGuid(spec, idx, view);
  if (parent === undefined) return 0;
  const qualifying = spec.isConsumed ? [spec.resourceLevelId] : qualifyingLevelIds(spec.resourceLevelId, idx);
  let total = 0;
  for (const item of view.items) {
    if (
      item.parentInvGuid === parent &&
      !item.inShop &&
      item.quantity > 0 &&
      item.status !== EntityStatus.Deleted &&
      qualifying.includes(item.resourceLevelId)
    ) {
      total += item.quantity;
    }
  }
  return total;
}

/** The row's own tags when it has any, else its level's tags. */
export function effectiveTags(inv: Inventory, idx: ConfigIndex): readonly ResourceTagDef[] {
  if (inv.tags.length > 0) return inv.tags;
  return idx.level(inv.resourceLevelId)?.tags ?? [];
}

function tagMeets(value: number, op: string | undefined, quantity: number): boolean {
  switch (op) {
    case 'y':
      return true; // the attribute just needs to exist
    case '=':
      return value === quantity;
    case '<=':
      return value <= quantity;
    case '>=':
      return value >= quantity;
    case '<':
      return value < quantity;
    case '>':
      return value > quantity;
    default:
      return false; // blank or unknown: the server fails it
  }
}

/**
 * Server semantics: ReqGearAttr looks at every child of the
 * player, ReqCharAttr at the player object only, and ANY ONE row satisfying the operator is enough.
 * Values are never summed across rows.
 */
export function attributeRequirementMet(spec: WorkflowSpecDef, idx: ConfigIndex, view: InventoryView): boolean {
  if (spec.tagId === undefined) return false;
  const candidates =
    spec.specType === SpecType.ReqCharAttr
      ? view.items.filter(i => i.inventoryGuid === view.playerCharInvGuid)
      : view.items.filter(
          i => i.parentInvGuid === view.playerCharInvGuid && i.quantity !== 0 && i.status !== EntityStatus.Deleted,
        );
  for (const item of candidates) {
    const tag = effectiveTags(item, idx).find(t => t.tagId === spec.tagId);
    if (tag && tagMeets(tag.value, spec.tagOperator, spec.quantity)) return true;
  }
  return false;
}

export interface MissingRequirement {
  spec: WorkflowSpecDef;
  /** The quantity found (quantity-style specs); 0 for attribute requirements. */
  available: number;
}

/** Every requirement the player does not meet, in spec order. */
export function missingRequirements(wf: WorkflowDef, idx: ConfigIndex, view: InventoryView): MissingRequirement[] {
  const missing: MissingRequirement[] = [];
  for (const spec of wf.specs) {
    if (spec.specType === SpecType.OptionalInputResource) continue; // never blocks
    if (
      spec.specType === SpecType.InputResource ||
      spec.specType === SpecType.ReqSkill ||
      spec.specType === SpecType.ReqResearch
    ) {
      if (spec.resourceLevelId === undefined || !idx.level(spec.resourceLevelId)) continue; // the built-in client skips
      const available = availableQuantity(spec, idx, view);
      if (!evaluateOperator(available, spec.tagOperator, spec.quantity)) missing.push({ spec, available });
    } else if (spec.specType === SpecType.ReqCharAttr || spec.specType === SpecType.ReqGearAttr) {
      if (!attributeRequirementMet(spec, idx, view)) missing.push({ spec, available: 0 });
    }
  }
  return missing;
}
