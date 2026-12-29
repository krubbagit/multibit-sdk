// The shape of a generated contract file: what one game offers, under names a front end can use.
// Ids are what the server understands; keys (`forge.craftSword`) are aliases made from the names in the
// editor. Renaming something there changes its key, so an outdated front end fails to compile.

export interface ContractResource {
  readonly id: number;
  /** Resource type by name, e.g. `Currency`, `Material`, `Gear`, `Factory`. */
  readonly type: string;
  readonly levels: readonly { readonly level: number; readonly id: number; readonly name: string }[];
}

export interface ContractInput {
  readonly resource: string;
  /** Present when the level is not 1. */
  readonly level?: number;
  readonly quantity: number;
  /** Set when it must lie at the current place; what the player carries does not count. */
  readonly at?: 'place';
  /** True for an input the action can use but does not need. */
  readonly optional?: true;
}

export interface ContractOutput {
  readonly resource: string;
  readonly level?: number;
  readonly quantity: number;
  /** Percent, present when it is not 100. */
  readonly chance?: number;
  /** `weighted`: one of the weighted outputs is picked. `conditional`: given only when its condition holds. */
  readonly kind?: 'weighted' | 'conditional';
}

export interface ContractRequirement {
  readonly kind: 'item' | 'skill' | 'research' | 'gear' | 'character';
  readonly resource?: string;
  readonly level?: number;
  /** Set when the item must lie at the current place; what the player carries does not count. */
  readonly at?: 'place';
  /** The tag a gear item or the player's character must carry. */
  readonly tag?: string;
  /** `>=` unless the author chose another comparison; `y` means "has it". */
  readonly op: string;
  readonly quantity: number;
}

export interface ContractAction {
  readonly workflowGuid: string;
  /** Action type by name, e.g. `Buy`, `Craft`, `Harvest`. */
  readonly type: string;
  readonly name: string;
  /** Key of the resource the action belongs to. */
  readonly on: string;
  readonly level?: number;
  readonly inputs: readonly ContractInput[];
  readonly outputs: readonly ContractOutput[];
  readonly requires: readonly ContractRequirement[];
  /** Left out when the action changes no stat. */
  readonly effects?: readonly ContractEffect[];
  /** Seconds in a real-time game, turns in a turn-based one. 0 finishes at once. */
  readonly duration: number;
  readonly cooldown: number;
  /** True when the finished action waits until the player collects it. */
  readonly needsCollect?: true;
}

/** A stat the action changes by a fixed amount, such as the damage of a combat move. */
export interface ContractEffect {
  /** Key in `stats`. */
  readonly stat: string;
  /** Below 0 takes away. */
  readonly change: number;
  /** `user`: who does it (the foe, for a foe's move). `target`: what it is done to. */
  readonly on: 'user' | 'target';
}

/**
 * Travel with a navigation item: a signpost, a door, "To the docks". The server knows the destination, so a
 * front end only names the action. Which ones the player can use is in `save.navs()`.
 */
export interface ContractNav {
  /** Key of the navigation item. */
  readonly resource: string;
  readonly name: string;
  /** Key of the place it leads to. Left out when it could not be read, or when the game picks the place. */
  readonly to?: string;
  readonly toName?: string;
}

export interface ContractPlace {
  readonly resourceId: number;
  /**
   * Keys in `navs` of the navigation items that stand here when a game starts. Left out when unknown: without a
   * token only a place that some navigation item leads to can be read, which often excludes the first one.
   */
  readonly navs?: readonly string[];
}

/** `max` is where the limit starts: a level or an item can change it, see `save.player.stats`. */
export interface ContractStat {
  readonly tagId: number;
  readonly max: number;
  /** Set when the player's character cannot have it, at any level: only items or foes do, such as the durability of a tool. */
  readonly itemOnly?: true;
}

export interface GameContract {
  readonly contractVersion: 1;
  readonly gameId: number;
  readonly name: string;
  readonly mode: 'realTime' | 'turnBased';
  /** Set for a 3D game: positions are in metres, z up. Where its places are is not in here; `save.layout()` reads it. */
  readonly is3d?: true;
  readonly contractHash: string;
  readonly resources: { readonly [key: string]: ContractResource };
  /** Numbers on the player's character, such as health, and, marked `itemOnly`, those that only items and foes have. */
  readonly stats: { readonly [key: string]: ContractStat };
  /** Where a character can wear things. Absent in a contract made before slots. */
  readonly slots?: { readonly [key: string]: { readonly tagId: number; readonly name: string } };
  readonly actions: { readonly [key: string]: ContractAction };
  /** By action key. Each is also in `actions`, with its cost and duration. */
  readonly navs: { readonly [key: string]: ContractNav };
  readonly places: { readonly [key: string]: ContractPlace };
  readonly stories: { readonly [key: string]: { readonly resourceId: number } };
}

export type ResourceKey<C extends GameContract> = keyof C['resources'] & string;
export type ActionKey<C extends GameContract> = keyof C['actions'] & string;
export type NavKey<C extends GameContract> = keyof C['navs'] & string;
export type PlaceKey<C extends GameContract> = keyof C['places'] & string;
export type StoryKey<C extends GameContract> = keyof C['stories'] & string;
export type StatKey<C extends GameContract> = keyof C['stats'] & string;
export type SlotKey<C extends GameContract> = keyof NonNullable<C['slots']> & string;
