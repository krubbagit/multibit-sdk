// What the player's character wears: which slots it has, what fits, and why something cannot be put on or taken off. The
// rules are those of the engine (its InventoryHandler.TryEquip and SlotRules), as pure functions; `Save` sends the request.

import { ResourceType } from './domain';
import type { Guid, Inventory, ResourceLevelDef } from './domain';
import type { ConfigIndex } from './rules/config-index';
import { isLive } from './rules/view';
import type { Reason } from './save';
import type { Snapshot } from './state/store';

export interface SlotPlaces {
  readonly tagId: number;
  readonly count: number;
  readonly worn: readonly Inventory[];
}

export interface ReadySlot {
  readonly row: Inventory;
  /** Undefined takes it off. */
  readonly slotTagId: number | undefined;
}

export const NOT_CARRIED: Reason = { code: 'target_missing', message: 'You do not carry that.' };
const NO_SUCH_SLOT: Reason = { code: 'no_such_slot', message: 'There is no slot for this item.' };
const DOES_NOT_FIT: Reason = { code: 'item_does_not_fit', message: "This item doesn't fit in that slot." };
const FULL: Reason = { code: 'slot_full', message: 'That slot is full. Take something off first.' };
const ALREADY: Reason = { code: 'already_equipped', message: 'That is on already.' };
const NOT_WORN: Reason = { code: 'not_equipped', message: 'That is not on.' };

/** "Party Member", an old use of slots, is a tag of the system. */
const isSlot = (tagId: number, index: ConfigIndex): boolean => index.tag(tagId)?.group !== 'system';

const isHeld = (i: Inventory, { playerCharInvGuid }: Snapshot): boolean => i.parentInvGuid === playerCharInvGuid && !i.inShop && isLive(i);

/** The player also holds the foes of a fight and the characters that go along. */
const isWearable = (i: Inventory, at: Snapshot): boolean =>
  isHeld(i, at) && i.rscType !== ResourceType.Enemy && i.rscType !== ResourceType.Character;

/** The level a row has, and those below it. */
function levelsOf({ resourceLevelId }: Inventory, index: ConfigIndex): ResourceLevelDef[] {
  const own = index.level(resourceLevelId);
  return own ? (index.resource(own.resourceId)?.levels ?? []).filter(l => l.level <= own.level) : [];
}

/** The slots something fits, whether the character has them or not. */
function slotTagsOf(row: Inventory, index: ConfigIndex): Set<number> {
  const component = index.resource(index.level(row.resourceLevelId)?.resourceId ?? -1);
  const tags = [...(component?.tags ?? []), ...levelsOf(row, index).flatMap(l => l.tags)];
  return new Set(tags.flatMap(t => (t.group === 'slot' && t.tagId !== undefined ? [t.tagId] : [])));
}

/** A snapshot never changes, and a list asks for its slots once for each thing. */
const known = new WeakMap<Snapshot, readonly SlotPlaces[]>();

/** The slots of the player's character at its level, by tag. This order decides which one is the first free one. */
export function slotsOf(at: Snapshot, index: ConfigIndex): readonly SlotPlaces[] {
  let slots = known.get(at);
  if (!slots) known.set(at, (slots = findSlots(at, index)));
  return slots;
}

function findSlots(at: Snapshot, index: ConfigIndex): SlotPlaces[] {
  const player = at.row(at.playerCharInvGuid);
  const counts = new Map<number, number>();
  for (const { tagId, count } of player ? levelsOf(player, index).flatMap(l => l.slots ?? []) : []) {
    if (isSlot(tagId, index)) counts.set(tagId, (counts.get(tagId) ?? 0) + count);
  }
  return [...counts]
    .filter(([, count]) => count > 0)
    .sort(([a], [b]) => a - b)
    .map(([tagId, count]) => ({ tagId, count, worn: at.rows(i => i.slotTagId === tagId && isHeld(i, at)) }));
}

/** The slot the player wears it in, also one that the character or the game does not have any more. */
export const wornIn = (row: Inventory, at: Snapshot, index: ConfigIndex): number | undefined =>
  row.slotTagId !== undefined && isHeld(row, at) && isSlot(row.slotTagId, index) ? row.slotTagId : undefined;

/** Whether it could be put on: in any slot, or in the one given. A slot that is full counts. */
export function canEquip(row: Inventory, at: Snapshot, index: ConfigIndex, slots?: readonly SlotPlaces[]): boolean {
  if (!isWearable(row, at) || wornIn(row, at, index) !== undefined) return false;
  const fits = slotTagsOf(row, index);
  return fits.size > 0 && (slots ?? slotsOf(at, index)).some(s => fits.has(s.tagId));
}

/** Where to put it, or why it cannot be put on. Without a slot it is the first free one that it fits. */
export function planEquip(item: Guid, slotTagId: number | undefined, at: Snapshot, index: ConfigIndex): ReadySlot | Reason {
  const row = at.row(item);
  if (!row || !isWearable(row, at)) return NOT_CARRIED;
  const now = wornIn(row, at, index);
  if (now !== undefined && now === (slotTagId ?? now)) return ALREADY;
  const fits = slotTagsOf(row, index);
  const wanted = slotTagId === undefined ? fits : new Set([slotTagId]);
  const slots = slotsOf(at, index).filter(s => wanted.has(s.tagId));
  if (wanted.size > 0 && slots.length === 0) return NO_SUCH_SLOT;
  const fitting = slots.filter(s => fits.has(s.tagId));
  if (fitting.length === 0) return DOES_NOT_FIT;
  const free = fitting.find(s => s.worn.length < s.count);
  return free ? { row, slotTagId: free.tagId } : FULL;
}

/** Taking off is always allowed. */
export function planUnequip(item: Guid, at: Snapshot, index: ConfigIndex): ReadySlot | Reason {
  const row = at.row(item);
  if (!row || !isHeld(row, at)) return NOT_CARRIED;
  return wornIn(row, at, index) === undefined ? NOT_WORN : { row, slotTagId: undefined };
}

/** Only the slot. What it does to the limit of a stat comes with the answer: that takes all the rules of the engine. */
export const predictSlot = (at: Snapshot, { row, slotTagId }: ReadySlot): Snapshot =>
  at.with({ byGuid: new Map(at.byGuid).set(row.inventoryGuid, { ...row, slotTagId, pending: true }) });
