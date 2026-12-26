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
  /** Seconds in a real-time game, turns in a turn-based one. 0 finishes at once. */
  readonly duration: number;
  readonly cooldown: number;
  /** True when the finished action waits until the player collects it. */
  readonly needsCollect?: true;
}

export interface GameContract {
  readonly contractVersion: 1;
  readonly gameId: number;
  readonly name: string;
  readonly mode: 'realTime' | 'turnBased';
  readonly contractHash: string;
  readonly resources: { readonly [key: string]: ContractResource };
  /** Numbers on the player's character, such as health. */
  readonly stats: { readonly [key: string]: { readonly tagId: number; readonly max: number } };
  readonly actions: { readonly [key: string]: ContractAction };
  readonly places: { readonly [key: string]: { readonly resourceId: number } };
  readonly stories: { readonly [key: string]: { readonly resourceId: number } };
}

export type ResourceKey<C extends GameContract> = keyof C['resources'] & string;
export type ActionKey<C extends GameContract> = keyof C['actions'] & string;
export type StatKey<C extends GameContract> = keyof C['stats'] & string;
