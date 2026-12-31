// One open save, in the terms a front end uses: actions, items and processes by contract key.

import type { ActionKey, GameContract, NavKey, PlaceKey, ResourceKey, SlotKey, StatKey, StoryKey } from './contract/types';
import { EntityStatus, NULL_GUID, ProcessType, ResourceType, SpecType, WorkflowType, classifyProcess, newGuid } from './domain';
import type { GameConfig, GameState, Guid, Inventory, InventoryChange, PlaceNode, PlaceScene, Process, ResourceTagDef, SavedPosition, StoryChoiceAnswer, StoryChoiceRequest, StoryDoc, WorkflowDef } from './domain';
import { NOT_CARRIED, canEquip, planEquip, planUnequip, predictSlot, slotsOf, wornIn, type ReadySlot } from './equipment';
import { BackendError, type BackendErrorKind } from './errors';
import { createItemKeeper } from './item-keeper';
import { clientText, createKeeper, type Keeper } from './keeper';
import { placementOf, pointOf, standsAt, type Frame, type Placement, type Spot } from './placement';
import { Places, type PlaceChoice, type PlaceLoading } from './places';
import type { GameBackend } from './port';
import { predictEnter, predictRun, predictTransfer } from './predict';
import { CommandQueue, type Command, type Step } from './queue';
import { affordableExecutions } from './rules/affordability';
import { spaceUsed } from './rules/capacity';
import { cooldownRemaining } from './rules/cooldown';
import { capableGear, clampQuantity, requiredCapability } from './rules/eligibility';
import { buyList, sellList } from './rules/lists';
import { completionRequest, effectiveTotals, processProgress, requiresUnpack, workflowOf } from './rules/process-timing';
import { requirementLines } from './rules/requirement-message';
import { effectiveTags, missingRequirements, specParentInvGuid } from './rules/requirements';
import { isLive } from './rules/view';
import { buildStartRequest } from './start-request';
import { compareInventory } from './state/inventory-model';
import { storyHasChoices, storyHasContent, storyLoops } from './story-doc';
import { SaveStore, collectChanges, looksSame, placeAfter, type Snapshot } from './state/store';
import { isMovable, isUsableChest, isWithin, planTransfer, transferRefusal, withoutOtherSide, type ReadyTransfer, type TransferKind, type TransferOrder } from './transfers';
import { compact } from './wire-util';

/** Where an item is: carried by the player, lying at the current place, or on sale. */
export type Where = 'player' | 'place' | 'shop';

/** One number of the player, an item or a foe. */
export interface Stat<C extends GameContract> {
  readonly value: number;
  /** The limit now, with what every item adds. */
  readonly max: number;
  /** The limit without items. Only set when something changes it. */
  readonly base?: number;
  /** What changes the limit, and by how much. Only set when something does. */
  readonly sources?: readonly { readonly id: string; readonly key: ResourceKey<C> | undefined; readonly name: string; readonly value: number }[];
}

export interface Item<C extends GameContract> {
  /** Id of this stack. Pass it as `target` when an action could apply to more than one. */
  readonly id: string;
  /** Contract key, or undefined for something newer than the contract. */
  readonly key: ResourceKey<C> | undefined;
  readonly name: string;
  readonly level: number;
  /** `Infinity` for unlimited stock. */
  readonly quantity: number;
  readonly where: Where | 'chest';
  /** Set on something at the place that `save.pickUp` would take. A full bag, or a chest with something in it, is still refused. */
  readonly canPickUp?: true;
  /** Set on something in the bag that `save.drop` would leave at the place. */
  readonly canDrop?: true;
  /** Set on a chest at the place or in the bag that can hold things: see `inventory.contents`. `cap` is in units of space. */
  readonly chest?: { readonly used: number; readonly cap: number };
  /** Set on something in the bag that `save.put` would store in a chest. */
  readonly canPut?: true;
  /** Set on something in a chest that `save.take` would move to the bag. */
  readonly canTake?: true;
  /** Set while the player wears it. */
  readonly slot?: Pick<Slot<C>, 'key' | 'name'>;
  /** Set on something in the bag that fits a slot of the player and is not worn. A full slot is still refused. */
  readonly canEquip?: true;
  /**
   * Where it stands at the current place. Not set when it has no position there, as with a reward that the game put down
   * without one, and never for what is carried, worn or in a chest.
   */
  readonly placement?: Placement;
  /**
   * Set on something at the place that `save.move` would put somewhere else, in a 3D game only. It is about the kind of
   * thing and not a sign to draw it: a quest or a token that has no position has it too.
   */
  readonly canMove?: true;
  /** For an `<img>`. The image host sends no CORS headers, so a canvas that draws it cannot be read back. */
  readonly imageUrl?: string;
  /** Finished: a quest stage that was turned in, or a foe that was beaten. */
  readonly done?: true;
  /** Its own numbers, by stat key, such as a foe's health. Not set when it has none. */
  readonly stats?: { readonly [S in StatKey<C>]?: Stat<C> };
  /**
   * What the page keeps with this one item: see `save.saveItemClientData`. Not set when there is nothing. It is frozen, and can
   * come from an older version of the page, so check it.
   */
  readonly clientData?: unknown;
  /** Only with `optimistic`: shown ahead of the server's answer. A new stack gets another `id` with the answer. */
  readonly pending?: true;
}

/** Where the player's character can wear things. */
export interface Slot<C extends GameContract> {
  /** Contract key, or undefined for a slot newer than the contract. */
  readonly key: SlotKey<C> | undefined;
  readonly name: string;
  /** How many things it holds at once. */
  readonly count: number;
  readonly worn: readonly Item<C>[];
  /** What is in the bag, fits here and is not worn. Listed also when the slot is full. */
  readonly fits: readonly Item<C>[];
}

export interface SaveInventory<C extends GameContract> {
  /** How many the player carries, over all levels and stacks. */
  count(resource: ResourceKey<C>): number;
  /** Everything known at a place; the player's bag by default. */
  list(where?: Where): Item<C>[];
  /** What is in a chest at the place or in the bag. Makes no request. Empty when it is not such a chest. */
  contents(chest: Item<C> | string): Item<C>[];
  /** A number on the player's character, such as health. 0 when the character does not have it, as with an `itemOnly` one. */
  stat(stat: StatKey<C>): number;
}

export interface Change<C extends GameContract> {
  readonly key: ResourceKey<C> | undefined;
  readonly name: string;
  readonly delta: number;
  /**
   * Set when it came to or left a place, not the bag: the current one, or one that the player has left, where an action ended.
   * What lies in a place can be picked up only there: with `save.pickUp`, if it can be.
   */
  readonly at?: 'place';
  /** Set when the item reached a new level. */
  readonly leveledUpTo?: number;
}

/** A stat that went up or down, on the player or on something else, such as a foe that was hit. */
export interface StatChange<C extends GameContract> {
  readonly stat: StatKey<C>;
  readonly delta: number;
  /** Item id of who or what has the stat; `save.player.id` for the player. */
  readonly of: string;
  readonly name: string;
  /** Set after a defeat: the stat ran out and was set back to `delta`. The entry before it tells what the blow took. */
  readonly restored?: true;
}

/**
 * Why an action did not happen. SDK checks give `in_progress`, `target_missing`, `cooldown`,
 * `missing_requirement`, `missing_gear`, `no_foe`, `in_fight`, `already_done` and `automatic`; a refusal by the server gives its own code (`SaveBusy`,
 * `SlotFull`, `quantity_out_of_range`, ...) or `rejected`. Moving something (`pickUp`, `drop`, `put`, `take`, `move`, `unplace`) can also give
 * `not_movable`, `no_space`, `container_not_empty`, `none_left`, `destination_not_found` and `transfer_failed`. `equip` and
 * `unequip` can give `no_such_slot`, `item_does_not_fit`, `slot_full`, `already_equipped`, `not_equipped` and `equip_refused`.
 * `chooseStory` can give `story_changed` (it was edited since it was read: end it, and read it again after a reload), and
 * `markStorySeen` can give `story_not_finished`.
 * With `optimistic` there are `not_sent` (a call before it did not get through) and `queue_full` (50 calls wait). A newer
 * server can send codes that are not listed here.
 */
export interface Reason {
  readonly code: string;
  /** For the player. */
  readonly message: string;
}

/** A spot to put something on. A `Vector3` of Three.js, whose y is the height, is refused: convert it with `fromThree`. */
type LocalSpot = Spot & { readonly isVector3?: never };

export interface Place<C extends GameContract> {
  /** Which place it is, also when two are the same location. Set for each place of `layout()`; elsewhere when the server told. */
  readonly id?: string;
  /** Contract key, or undefined for a place newer than the contract. */
  readonly key: PlaceKey<C> | undefined;
  readonly name: string;
}

/**
 * Where a place is in the world of a 3D game: `origin` in metres, `yaw` in degrees. Both are 0 when the designer did not
 * set them. The positions in a place are relative to this; `@multibit/sdk/coords` works them out.
 */
export interface PlaceLayout<C extends GameContract> extends Place<C>, Frame {
  readonly id: string;
  /** Places with the same `map` are on one map of the game, and only their positions can be compared. */
  readonly map: string;
  /** Undefined also for a place that the game picks at random, until the save has it. */
  readonly key: PlaceKey<C> | undefined;
  /** A box around the origin in x and y, from the height of the origin up. Not set when the game gives none. */
  readonly size?: { readonly x: number; readonly y: number; readonly z: number };
}

export interface Story<C extends GameContract> {
  readonly key: StoryKey<C> | undefined;
  readonly name: string;
  /** Id of the component that the story belongs to. Set also for a story newer than the contract. */
  readonly resourceId: number;
  /** The story as the editor saved it, when it was read already: see `save.storyDocument`. `playStory` of `@multibit/sdk/story` shows it. */
  readonly doc?: unknown;
  /**
   * It repeats, a few times or without end, so do not wait for it: see `playStory`. Not set when the story was not read yet,
   * as can be with one that an action gave: `storyDocument` reads it, and the next `openStories()` has this.
   */
  readonly loops?: boolean;
}

/** A story that plays when the player arrives at a place. */
export interface PlaceStory<C extends GameContract> extends Story<C> {
  /** Meant to play on the first visit only. */
  readonly once: boolean;
  /** Repeats in the background instead of playing once through. */
  readonly loops: boolean;
  /**
   * The player has played it to the end. One that was begun and not finished is not seen: see `save.openStories`. The game
   * keeps this only for a story that is `once`, or that was given to the player: for any other it is false for ever.
   */
  readonly seen: boolean;
}

/** A place the player need not be at, as it was last read, or as the player left it. */
export interface PlacePreview<C extends GameContract> extends Place<C> {
  /** `save`: what stood there in this save. `scene`: what stands there when a game starts, without any id. */
  readonly from: 'save' | 'scene';
  /** The background, for an `<img>`. */
  readonly imageUrl?: string;
  /** `id` is that of the item, and only set with `save`. In a 2D game a scene has no `placement`. */
  readonly items: readonly (Pick<Item<C>, 'key' | 'name' | 'quantity' | 'imageUrl' | 'placement' | 'clientData'> & { readonly id?: string })[];
}

export interface ActionResult<C extends GameContract> {
  /** `awarded`: finished, `changes` are in the inventory. `active`: running, see `save.processes`. `failed`: see `reason`. */
  readonly status: 'awarded' | 'active' | 'failed';
  readonly changes: readonly Change<C>[];
  /** Stats this changed: damage, healing, experience. */
  readonly stats: readonly StatChange<C>[];
  /** What this finished: quest stages and achievements, also those the game completes by itself, and beaten foes. */
  readonly finished: readonly Pick<Item<C>, 'key' | 'name' | 'level'>[];
  /** How many times it ran. Can be lower than asked: never more than the target stack holds. */
  readonly quantity: number;
  /** Set when this took the player somewhere else, or woke them where they are: see `enterPlace`. */
  readonly place?: Place<C>;
  /** Stories the player got, such as one that starts on arrival. They are in `changes` too. */
  readonly stories: readonly Story<C>[];
  readonly processId?: string;
  readonly reason?: Reason;
  /** A note from the game for the player, on success. */
  readonly message?: string;
  /** It happened, but an answer was lost and the server does not know any more what it brought. Draw from `save`. */
  readonly changesUnknown?: true;
}

/** A choice in a story: which one of its document, and what the page saw there. The server checks that it is still the same. */
export interface StoryPick {
  /** Position in the document's `layers`. */
  readonly layerIndex: number;
  /** Position in the `actions` of that layer. */
  readonly actionIndex: number;
  /** What the choice does: gives something, goes on to another story, or leads to another place. */
  readonly kind: 'award' | 'nextStory' | 'travel';
  /** The action's `resourceLvlId`; for `travel` its `locationNodeId`. */
  readonly targetId: number;
}

/** The story that a choice goes on to. */
export interface NextStory<C extends GameContract> extends Story<C> {
  /**
   * There is nothing in it to show: finish it with `markStorySeen`. One with only sound counts as empty until its document was
   * read, as those that the choices of a place's stories lead to are. `storyDocument` tells for sure.
   */
  readonly empty: boolean;
  /**
   * The player got it, so what it gives counts. Not so on a repeat, and when they have seen it as often as the game allows.
   * After a lost answer it can be false although they did. So call `markStorySeen` at its end in any case: it makes no request
   * when there is nothing to finish.
   */
  readonly granted: boolean;
}

export interface StoryChoiceResult<C extends GameContract> extends ActionResult<C> {
  /** This choice finished the story, and gave what it gives. False when the story was not open: then `replay` is set. */
  readonly awarded: boolean;
  /** The story was not open: it was finished before, or never given. Nothing was given now; `next` and `travelTo` are set. */
  readonly replay: boolean;
  /**
   * Set with `replay` when an answer was lost and the choice did count, the first time: the SDK sent it again, or the page did
   * after `unconfirmed`, with the same `save`. Treat it as one that was not made before. `changes` are not known then.
   */
  readonly resent?: true;
  /** Also in `stories` when the player got it: do not play it twice. */
  readonly next?: NextStory<C>;
  /**
   * Where the choice leads. The player has not moved: `save.travelTo` takes them there. Always has its `id`; `key` is
   * undefined and `name` can be empty when the save has read nothing about that place.
   */
  readonly travelTo?: Place<C>;
}

/** @internal A name and a picture for a choice of a story. */
export interface StoryCard {
  readonly name: string;
  readonly imgPath?: string;
}

/** @internal What `@multibit/sdk/story` needs from a save, in plain values: it is a bundle of its own. */
export interface StoryHost {
  /** The API root, without a slash at the end. */
  readonly apiBase: string;
  /** The size of the screen that the game was made for: the shape of a story that has none of its own. */
  readonly screen?: { readonly width: number; readonly height: number };
  /** What a choice can give, by the id of its level: every level of the game, also those that are newer than the contract. */
  actionCatalog(): Readonly<Record<number, StoryCard & { readonly rscType: number; readonly description?: string }>>;
  /** Places by node id, as far as something that was read names them. */
  nodeCatalog(): Readonly<Record<number, StoryCard>>;
}

/** One foe's move in `save.foeTurn()`. */
export interface FoeMove<C extends GameContract> {
  readonly foe: Item<C>;
  readonly action: ActionKey<C> | undefined;
  /** What the move is called, such as "Bite". */
  readonly name: string;
  readonly result: ActionResult<C>;
}

export interface RunningProcess<C extends GameContract> {
  readonly id: string;
  /** Undefined for something the contract does not list, such as an automatic action. */
  readonly action: ActionKey<C> | undefined;
  readonly name: string;
  /** 0 to 1. */
  readonly progress: number;
  /** Seconds left, or turns left in a turn-based game. */
  readonly remaining: number;
  /** Time is up: call `save.collect(id)`. */
  readonly due: boolean;
  /** The game wants the player to tap to collect. When false, collect it as soon as it is due. */
  readonly needsCollect: boolean;
  /** Only with `optimistic`: the server has not answered the start yet. The timer can jump a little when it does. */
  readonly pending?: true;
}

export interface AvailableAction<C extends GameContract> {
  readonly action: ActionKey<C>;
  /** The most that `run` accepts as `quantity` right now. */
  readonly max: number;
}

/** A way out of the current place: a navigation item that stands here. */
export interface Nav<C extends GameContract> {
  readonly action: NavKey<C>;
  /** Id of the item. */
  readonly target: string;
  /** What the item is called, such as "Path to the mine". */
  readonly name: string;
  /** Contract key of the place it leads to, when known. */
  readonly to: PlaceKey<C> | undefined;
  /** What that place is called, when known. */
  readonly toName: string | undefined;
  /** Why the player cannot use it now. Not set when it would work. */
  readonly reason?: Reason;
}

/** What a `change` listener is given. Read what is new from `save`. */
export interface SaveChange {
  /** Only with `optimistic`: stacks that were shown with an id of their own and now have the server's, old id to new. */
  readonly renamed?: ReadonlyMap<string, string>;
}

/** Only with `optimistic`: a call that was accepted and then did not happen. */
export interface Rollback {
  readonly call: 'run' | 'enterPlace' | 'travelTo' | TransferKind | 'equip' | 'unequip';
  /** The action key or the item id the call was given, or the `id` of the place. */
  readonly subject: string;
  /**
   * As in the result; for a call that threw, `code` is that of the error, or its `kind`. With `unconfirmed` an answer was
   * lost and it is not known whether the call happened, so do not repeat it without asking the player. Only `enterPlace`,
   * `travelTo`, `equip`, `unequip`, `move` and `unplace` are safe to repeat.
   */
  readonly reason: Reason;
}

export interface RunOptions {
  /** Default 1. */
  quantity?: number;
  /** Item id to act on, when more than one qualifies. The first one is used otherwise. For a combat move: the foe. */
  target?: string;
}

interface Ready {
  workflow: WorkflowDef;
  target: Inventory | undefined;
  inputs: Inventory[] | undefined;
}

/** A call that is checked before it is sent, and answers with a result either way. */
type Checked<C extends GameContract> = Command<Snapshot, ActionResult<C>, Reason>;
type Sending<C extends GameContract> = Step<ActionResult<C>>;
/** Is told whether an earlier attempt may have happened. */
type Applying<C extends GameContract, A> = (answer: A, again?: boolean) => ActionResult<C> | Promise<ActionResult<C>>;
/**
 * Looks in what is confirmed for a call whose answer was lost, and gives its result when it happened. `isProof` goes with
 * it: finding nothing then means that it did not.
 */
type Finding<C extends GameContract> = () => ActionResult<C> | undefined;

/** Types that can start with no item to act on: what they make, or teach, is not there yet. */
const TARGETLESS: readonly WorkflowType[] = [
  WorkflowType.Build,
  WorkflowType.Learn,
  WorkflowType.Research,
];

/** The experience tag; the game levels a row up by itself when it is full. */
const XP_TAG = 23;

const RETRY_MS = 1000;
const MAX_RETRY_MS = 30_000;
/** How often a call that does not get through is sent again, with `optimistic`: after 1, 2, 4, 8 and 16 seconds. */
const MAX_REPEATS = 5;
/** How many calls may wait with `optimistic`, where nothing else slows the player down. */
const MAX_WAITING = 50;

const PLACE_CHANGED: Reason = { code: 'place_changed', message: 'You are somewhere else now.' };
/** What the SDK says itself for a code of the server, whose text for these is not one for players. */
const REASONS = new Map<string, Reason>([
  ['not_at_place', PLACE_CHANGED],
  ['place_not_connected', { code: 'place_not_connected', message: 'There is no way there from here.' }],
  ['place_not_found', { code: 'place_not_found', message: 'That place is not there any more.' }],
  ['process_failed', { code: 'process_failed', message: 'This was started and went wrong. See what you have now.' }],
]);
const UNCONFIRMED: Reason = { code: 'unconfirmed', message: 'The connection was lost, so it is not known whether this happened.' };
const NOT_FINISHED: Reason = { code: 'story_not_finished', message: 'The game did not take this story as finished.' };
const PICK_KINDS: readonly unknown[] = ['award', 'nextStory', 'travel'] satisfies StoryPick['kind'][]; // in the server's order
/** Reasons that tell how a call ended, also when it was a repeat that got the answer. */
const SETTLED: readonly unknown[] = ['nothing_done', 'cancelled', 'process_failed'];

export const own = (o: object, key: string): boolean => Object.prototype.hasOwnProperty.call(o, key);

export class Save<C extends GameContract> {
  readonly id: number;
  readonly inventory: SaveInventory<C>;

  private readonly store: SaveStore;
  private readonly places: Places;
  /** @internal closed by `client.saves` */
  readonly keeper: Keeper;
  private readonly itemKeeper = createItemKeeper({
    send: (body, isLast) => this.backend.saveItems(this.id, body, isLast),
    dropped: () => this.tell('change', {}),
  });
  private prefetching: Promise<void> = Promise.resolve();
  private arrivals = 0;
  /** The last arrival could not be read, so nothing was read ahead from there. In a 2D game that waits for the next one. */
  private isBlind = false;
  /** What was confirmed when it was last shown. When `confirmed` is another one, an answer is being taken in. */
  private base: Snapshot;
  private readonly keyOfResource = new Map<number, ResourceKey<C>>();
  private readonly keyOfLevel = new Map<number, ResourceKey<C>>();
  private readonly keyOfWorkflow = new Map<Guid, ActionKey<C>>();
  private readonly collecting = new Map<Guid, Promise<ActionResult<C>>>();
  /** Places whose arrival markers the console was told about. */
  private readonly warned = new Set<string>();
  private actionCards: ReturnType<StoryHost['actionCatalog']> | undefined;
  /** Rows of stories whose own action was started. */
  private readonly begun = new Set<Guid>();
  /**
   * Choices that were sent and never answered, so they may have counted: by story and by what was sent, the rows of the story
   * that were open then.
   */
  private readonly unanswered = new Map<number, Map<string, readonly Inventory[]>>();
  /** Processes the server said are not done yet: when to ask again. */
  private readonly retries = new Map<Guid, { attempts: number; atMs: number }>();
  /** An answer was lost, so what we know may be behind the server. */
  private stale = false;
  /** Everything that writes goes through here, in the order of the calls. */
  private readonly queue = new CommandQueue<Snapshot>({
    assertOpen: () => this.assertOpen(),
    refresh: () => (this.stale ? this.ready() : undefined),
    confirmed: () => this.store.confirmed,
    publish: () => this.publish(),
  });

  private readonly listeners = new Set<{ readonly event: string; readonly tell: (news: any) => void }>();
  private isTelling = false;
  /** Ids that stacks were shown with before the server gave them one, for as long as the save is open. */
  private readonly ids = new Map<Guid, Guid>();
  /** Those among them that the listeners have not heard of. */
  private renamed = new Map<Guid, Guid>();
  /** Calls that did not happen, to be told when `save` does not show them any more. */
  private undone: Rollback[] = [];

  /** @internal use `client.saves` */
  constructor(
    private readonly backend: GameBackend,
    private readonly contract: C,
    config: GameConfig,
    state: GameState,
    private readonly isOpen: (save: Save<C>) => boolean,
    places: PlaceLoading,
    private readonly optimistic: boolean,
    private readonly arrivalMarker?: ResourceKey<C>,
  ) {
    this.id = state.gameStateId;
    this.store = new SaveStore(config, state, backend.clock.now(), changes => {
      this.places.change(changes);
      this.itemKeeper.look(changes);
    });
    this.base = this.store.confirmed;
    this.places = new Places(backend, contract.gameId, places, node => this.readAhead(node));
    this.keeper = createKeeper(
      {
        send: (body, isLast) => backend.saveState(this.id, body, isLast),
        place: () => Number(this.placeOf(this.store.confirmed.locationInvGuid, this.store.confirmed)?.id),
        isIdle: () => this.pending === 0,
        moved: () => void (this.stale = true),
      },
      { position: JSON.stringify(state.position), clientData: JSON.stringify(state.clientData) },
    );
    for (const [key, resource] of Object.entries(contract.resources)) {
      this.keyOfResource.set(resource.id, key as ResourceKey<C>);
      for (const level of resource.levels) this.keyOfLevel.set(level.id, key as ResourceKey<C>);
    }
    for (const [key, action] of Object.entries(contract.actions)) {
      this.keyOfWorkflow.set(action.workflowGuid, key as ActionKey<C>);
    }
    for (const { destNodeId, destNodeName } of config.resources.flatMap(r => r.levels.flatMap(l => l.workflows))) {
      if (destNodeName) this.places.names.set(destNodeId as number, destNodeName);
    }
    this.inventory = {
      count: resource => this.count(resource),
      list: (where = 'player') => this.list(where),
      contents: chest => this.contents(idOf(chest)),
      stat: stat => this.stat(stat),
    };
  }

  /** Calls the server has not answered yet, the one on its way included. */
  get pending(): number {
    return this.queue.size;
  }

  /**
   * Calls the listener after anything `save` shows has changed: once per answer, and once when the save was read again.
   * Not for timers, which run by the clock, and not for `pending` alone. Returns the function that stops it.
   */
  on(event: 'change', listener: (change: SaveChange) => void): () => void;
  /**
   * Calls the listener once for each call that was accepted and then did not happen, or may not have: `unconfirmed`. `save`
   * has been read again, if it could be, and does not show it any more. When that changes what it shows, a `change` listener
   * is told right after. Only with `optimistic`.
   */
  on(event: 'rollback', listener: (undone: Rollback) => void): () => void;
  /** Calls the listener for each place that was read ahead: `peek` has it from then on. */
  on(event: 'placeRead', listener: (place: Place<C>) => void): () => void;
  on(event: string, listener: (news: any) => void): () => void {
    const entry = { event, tell: listener };
    this.listeners.add(entry);
    return () => void this.listeners.delete(entry);
  }

  /** Whether places and what stands in them are in metres, with a height. Otherwise a place is a picture, in pixels. */
  get is3d(): boolean {
    return !!this.store.index.config.is3d;
  }

  /** The current turn of a turn-based game; 0 in a real-time one. */
  get turn(): number {
    return this.store.shown.currentTurn;
  }

  /** The place the player is at. */
  get place(): Place<C> | undefined {
    const { shown } = this.store;
    return this.placeOf(shown.locationInvGuid, shown);
  }

  /** The player's character: its level and all its stats with their maximum. */
  get player(): Item<C> | undefined {
    return this.playerIn(this.store.shown);
  }

  /**
   * All places of a 3D game, with where they are. The current one has the `id` of `save.place`. Empty for a 2D game. Read
   * at the first call and kept while the save is open. Throws a `BackendError` when it cannot be read; the next call tries again.
   */
  async layout(): Promise<readonly PlaceLayout<C>[]> {
    this.assertOpen();
    if (!this.is3d) return [];
    return this.layoutOf(await this.places.all(() => this.assertOpen()));
  }

  private layoutOf(nodes: readonly PlaceNode[]): PlaceLayout<C>[] {
    const { index, shown } = this.store;
    return nodes.map(({ nodeId, resourceId = -1, name, inventory, origin, yaw, size }) => {
      const row = shown.items.find(i => i.nodeId === nodeId) ?? inventory;
      return {
        id: String(nodeId),
        map: String(this.places.mapOf.get(nodeId)),
        key: (row ? this.keyOfLevel.get(row.resourceLevelId) : this.keyOfResource.get(resourceId)) as string as PlaceKey<C> | undefined,
        name: name || (row ? this.nameOf(row) : index.resource(resourceId)?.name) || '',
        origin,
        yaw,
        ...compact({ size }),
      };
    });
  }

  /**
   * The foes the player is fighting now; empty when there is no fight. A fight starts with an `Attack` action, or by
   * itself on arrival. Then `run` one of the player's `CombatMove` actions and call `foeTurn()`, in turns.
   */
  foes(): Item<C>[] {
    const { shown } = this.store;
    return this.fighting(shown).map(i => this.item(i, 'player', shown));
  }

  /** The stories that play on arrival at the current place, in order. Empty when they could not be read. */
  stories(): PlaceStory<C>[] {
    const { index, shown } = this.store;
    const { locationInvGuid, playerCharInvGuid } = shown;
    return (this.places.arrivalStories.get(locationInvGuid ?? '') ?? []).map(s => ({
      ...this.story(s.resourceId, s.name || index.resource(s.resourceId)?.name || ''),
      once: s.once,
      loops: s.loops,
      seen: shown.rows(
        i => i.parentInvGuid === playerCharInvGuid && i.status === EntityStatus.Completed && this.resourceOf(i) === s.resourceId,
      ).length > 0,
    }));
  }

  /**
   * The stories the player was given or has begun, and has not finished, the oldest first. They are there after a reload too,
   * so play these after opening a save. A story is listed once, however many of it the player has. Makes no request.
   */
  openStories(): Story<C>[] {
    const open = this.openIn(this.store.shown);
    const ids = open.map(i => this.resourceOf(i));
    return open.filter((_, n) => ids.indexOf(ids[n]) === n).map(i => this.story(this.resourceOf(i), this.nameOf(i)));
  }

  private openIn(at: Snapshot, resourceId?: number): Inventory[] {
    return at.rows(
      i =>
        i.rscType === ResourceType.Lore && i.parentInvGuid === at.playerCharInvGuid && i.status === EntityStatus.Active && i.quantity > 0 &&
        (resourceId === undefined || this.resourceOf(i) === resourceId),
    );
  }

  /**
   * Tells the game that a story begins. Call it before the story is shown: one that plays on the first visit is recorded with
   * it, and without that its choices give nothing. Then it is in `openStories` until it is finished. A story can have an
   * action of its own, which runs once when it begins: the result has what that did. When the result is `failed` the story can
   * be shown all the same.
   * Makes one request for a `once` story of the current place that the player does not have, and one for the action, when the
   * story is open. Else none, as for a story that is played again. Safe to call twice.
   * A story of the place that is not `once` is never open, so its choices give nothing: a rule of the game. What the
   * recording sets off in the game by itself is not in the answer, and shows when the save is read again.
   */
  beginStory(story: Pick<Story<C>, 'resourceId'>): Promise<ActionResult<C>> {
    const { resourceId } = story;
    const guid = newGuid();
    const { index, shown } = this.store;
    const isOnce = !!this.places.arrivalStories.get(shown.locationInvGuid ?? '')?.some(s => s.resourceId === resourceId && s.once);
    const levelId = index.resource(resourceId)?.levels[0]?.resourceLevelId;
    return this.submit(() => ({
      send: async () => {
        const { confirmed } = this.store;
        const has = confirmed.rows(i => i.parentInvGuid === confirmed.playerCharInvGuid && this.resourceOf(i) === resourceId).length > 0;
        if (isOnce && !has && levelId !== undefined) {
          const added = await this.deliver(
            () => this.backend.addOnceStory(confirmed.playerCharInvGuid, levelId),
            async row => (this.store.applyRows([row]), done),
          );
          if (added.status === 'failed') return added;
        }
        return this.runOwn(resourceId, guid);
      },
      apply: (result: ActionResult<C>) => result,
    }));
  }

  /** Runs the action of an open story, if it has one: once for its row, for as long as the save is open. */
  private async runOwn(resourceId: number, guid: Guid): Promise<ActionResult<C>> {
    const { index, confirmed } = this.store;
    const row = this.openIn(confirmed, resourceId)[0];
    const workflow = index.level(row?.resourceLevelId ?? -1)?.workflows.find(
      w => w.workflowType === WorkflowType.PlayStory && w.status !== EntityStatus.Deleted,
    );
    if (!row || !workflow || this.begun.has(row.inventoryGuid)) return done;
    const step = this.planRun(workflow, row.inventoryGuid, 1, confirmed, guid, this.backend.clock.now());
    if ('code' in step) return failed(step);
    this.assertOpen();
    this.begun.add(row.inventoryGuid);
    // One that may have happened must not happen again, also when that is not known.
    const over = (code: string | undefined): unknown => code !== UNCONFIRMED.code && this.begun.delete(row.inventoryGuid);
    try {
      const result = await step.send().then(
        answer => step.apply(answer),
        (e: unknown) => step.failed?.(e) ?? Promise.reject(e),
      );
      if (result.status === 'failed') over(result.reason?.code);
      return result;
    } catch (e) {
      over((e as BackendError).code);
      throw e;
    }
  }

  /**
   * Settles a choice that the player made in a story, which finishes the story. The result has what the choice gave, the story
   * it goes on to, or the place it leads to; the player is not moved. A refusal is a result with `status: 'failed'`.
   * One request. It is sent again when it does not get through, also without `optimistic`, for up to half a minute and the
   * time the attempts take: a choice counts once however often it is sent. Only when the repeat finds that the first one
   * counted, the save is read again. It is never shown ahead of the answer.
   * When it throws `unconfirmed`, make the same choice again: if the first one did count, the result has `resent`, and what it
   * leads to. This save object remembers that; after a reload of the page it is a plain `replay`.
   */
  chooseStory(story: Pick<Story<C>, 'resourceId'>, pick: StoryPick): Promise<StoryChoiceResult<C>> {
    return attempt(() => {
      const { layerIndex, actionIndex, targetId } = pick;
      const kind = PICK_KINDS.indexOf(pick.kind) as 0 | 1 | 2 | -1;
      if (kind < 0 || ![layerIndex, actionIndex, targetId].every(n => Number.isInteger(n) && n >= 0)) {
        throw new BackendError('precondition', 'This is not a choice of a story.');
      }
      const request = { storyResourceId: story.resourceId, layerIndex, actionIndex, kind: kind as 0 | 1 | 2, targetId };
      return this.submit(() => ({
        send: () => this.deliver(() => this.sendChoice(request), answer => this.settled(request, answer), true),
        apply: (result: ActionResult<C>) => result,
      })).then(result => ({ awarded: false, replay: false, ...result }));
    });
  }

  /** Notes a choice whose answer was lost, for the next time that it is sent: by this call or by a later one. */
  private async sendChoice(request: StoryChoiceRequest): Promise<StoryChoiceAnswer> {
    try {
      return await this.backend.chooseStory(request);
    } catch (e) {
      if (isLost(e)) {
        const { storyResourceId: id } = request;
        const picks = this.unanswered.get(id) ?? new Map<string, readonly Inventory[]>();
        const key = JSON.stringify(request);
        this.unanswered.set(id, picks.set(key, [...(picks.get(key) ?? []), ...this.openIn(this.store.confirmed, id)]));
      }
      throw e;
    }
  }

  private async settled(request: StoryChoiceRequest, answer: StoryChoiceAnswer): Promise<StoryChoiceResult<C>> {
    const { storyResourceId: resourceId } = request;
    const { replay, next, travelNodeId } = answer;
    const before = this.store.confirmed;
    const place = before.locationInvGuid;
    const picks = this.unanswered.get(resourceId);
    const sent = picks?.get(JSON.stringify(request)) ?? [];
    if (answer.awarded) this.unanswered.delete(resourceId); // this one finished the story, so none before it did
    else picks?.delete(JSON.stringify(request));
    const isOpen = ({ inventoryGuid }: Inventory): boolean => this.store.confirmed.row(inventoryGuid)?.status === EntityStatus.Active;
    const rows = withAmounts(answer.changes, before);
    this.store.applyRows(rows);
    await this.followPlayer(place);
    // A repeat is told the same as somebody who makes the choice anew. Only a story that was open can have been finished.
    let resent = replay && sent.length > 0;
    if (resent) {
      if (this.stale || sent.some(isOpen)) await this.readAgain(); // else it was read since, and is finished
      resent = this.stale || !sent.some(isOpen);
    } else if (replay && this.openIn(before, resourceId).length > 0) {
      this.stale = true; // it was finished somewhere else
    }
    const arrived = this.placeOf(this.movedFrom(place), this.store.confirmed);
    return {
      status: 'awarded',
      quantity: 1,
      ...this.gains(rows, place ?? ''),
      ...(arrived ? { place: arrived } : {}),
      awarded: answer.awarded || resent,
      replay,
      ...(resent ? { resent: true, changesUnknown: true } : {}),
      ...(next && {
        next: {
          ...this.story(next.resourceId, this.store.index.resource(next.resourceId)?.name ?? ''),
          empty: !next.layerCount && !storyHasContent(this.places.docs.get(next.resourceId)?.doc),
          granted: !!next.inventoryGuid || (resent && this.openIn(this.store.confirmed, next.resourceId).length > 0),
        },
      }),
      ...(travelNodeId === undefined ? {} : { travelTo: this.placeAt(travelNodeId) }),
    };
  }

  /** A place by its node, with what is known of it. */
  private placeAt(nodeId: number): Place<C> {
    const { index, confirmed } = this.store;
    const { places } = this;
    const node = places.node(nodeId);
    const row = confirmed.items.find(i => i.nodeId === nodeId) ?? node?.inventory;
    const resourceId = node?.resourceId ?? places.scenes.get(nodeId)?.resourceId ?? -1;
    return {
      id: String(nodeId),
      key: (row ? this.keyOfLevel.get(row.resourceLevelId) : this.keyOfResource.get(resourceId)) as string as PlaceKey<C> | undefined,
      name: places.names.get(nodeId) || (row ? this.nameOf(row) : index.resource(resourceId)?.name) || '',
    };
  }

  /**
   * Finishes a story that was played to its end: it is `seen` then, and not in `openStories` any more. One request for each
   * open one the player has, which is mostly one, and none when there is none. Safe to call twice.
   * Not for a story with choices, or one that goes on to another by itself: the server finishes those through `chooseStory`,
   * and finishing one here would lose what its choices give. When the save has read the document, such a call is refused with
   * an error; it does not read it for that, so check with `storyHasChoices` when in doubt.
   */
  markStorySeen(story: Pick<Story<C>, 'resourceId'>): Promise<ActionResult<C>> {
    return attempt(() => {
      const { resourceId } = story;
      if (storyHasChoices(this.places.docs.get(resourceId)?.doc)) {
        throw new BackendError('precondition', 'This story has choices, so only `chooseStory` finishes it.');
      }
      return this.submit(() => ({
        send: async () => {
          let result: ActionResult<C> = done;
          for (const { inventoryGuid } of this.openIn(this.store.confirmed, resourceId)) {
            const row = this.store.confirmed.row(inventoryGuid);
            if (row?.status !== EntityStatus.Active) continue; // the save was read again meanwhile
            this.assertOpen();
            const one = await this.deliver(
              () => this.backend.setSlot({ ...row, status: EntityStatus.Completed }, row.slotTagId),
              async rows => {
                this.store.applyRows(rows);
                // The server answers with the row as it is, also when it did not take the change.
                return rows.some(r => r.inventoryGuid === inventoryGuid && r.status === EntityStatus.Completed) ? done : failed(NOT_FINISHED);
              },
            );
            if (one.status === 'failed') result = one;
          }
          return result;
        },
        apply: (result: ActionResult<C>) => result,
      }));
    });
  }

  /**
   * What it takes to show a story: the document and how it is shown. Undefined when nobody wrote it yet. Makes no request for
   * one that was read with a place, as those that play on arrival and the ones their choices lead to are, and else one, the
   * first time. Throws a `BackendError` when it cannot be read; the next call tries again.
   */
  async storyDocument(story: Pick<Story<C>, 'resourceId'>): Promise<StoryDoc | undefined> {
    this.assertOpen();
    return this.places.story(story.resourceId);
  }

  /**
   * Another place: one visited since the save was opened, as the player left it, or one read ahead (see `places` in
   * `createClient`). The current place is as `save` shows it. Undefined when it was not read. Makes no request.
   * Pass an entry of `layout()` where there is one. By its key, of two places that are the same location it gives the one read
   * first, which need not be the current one: see its `id`.
   */
  peek(place: PlaceKey<C> | Place<C>): PlacePreview<C> | undefined {
    const found = this.lookAt(place);
    if (!found) return undefined;
    const { id, key, name, row, scene } = found;
    if (row) {
      return {
        ...compact({ id, name }),
        key,
        from: 'save',
        ...(row.fullImgPath ? { imageUrl: row.fullImgPath } : {}),
        items: this.lying(row.inventoryGuid).map(i => ({ id: i.inventoryGuid, ...this.look(i), ...this.standing(i) })),
      };
    }
    return {
      id,
      key,
      name,
      from: 'scene',
      ...(scene.imgPath ? { imageUrl: scene.imgPath } : {}),
      items: scene.items.map(i => ({
        key: this.keyOfResource.get(i.resourceId),
        name: i.name ?? this.store.index.resource(i.resourceId)?.name ?? '',
        quantity: amount(i),
        ...(i.imgPath ? { imageUrl: i.imgPath } : {}),
        ...(this.is3d ? this.standing(i) : {}), // in 2D it can be a slot worked out for the drawing
      })),
    };
  }

  /** A place that was read, or the current one: by its row in the save, or else as it is drawn in the editor. */
  private lookAt(place: PlaceKey<C> | Place<C>): (Place<C> & ({ row: Inventory; scene?: undefined } | { row?: undefined; scene: PlaceScene })) | undefined {
    const { shown } = this.store;
    const isWanted = matching(place);
    const { known, scenes } = this.places;
    for (const guid of new Set([...known.keys(), ...shown.left.keys(), shown.locationInvGuid ?? ''])) {
      const row = known.get(guid)?.row ?? shown.row(guid);
      if (!row) continue;
      const key = this.keyOfLevel.get(row.resourceLevelId) as string as PlaceKey<C> | undefined;
      const its = this.idAndName(row);
      if (isWanted(its.id, key)) return { ...its, key, row };
    }
    for (const [id, scene] of scenes) {
      const key = this.keyOfResource.get(scene.resourceId) as string as PlaceKey<C> | undefined;
      if (isWanted(String(id), key)) return { id: String(id), key, name: scene.name, scene };
    }
    return undefined;
  }

  /** What lies in a place, as `save` shows it. */
  private lying(guid: Guid): Inventory[] {
    const { shown } = this.store;
    const items = guid === shown.locationInvGuid ? shown.items : (shown.left.get(guid) ?? this.places.known.get(guid)?.items ?? []);
    return items.filter(i => i.parentInvGuid === guid && i.inventoryGuid !== shown.playerCharInvGuid && !i.inShop && isLive(i));
  }

  /**
   * Where the player arrives in a place, the current one by default: the `placement` of the `arrivalMarker` of `createClient`
   * that stands there. Of several the one that the designer placed first counts, and the console tells it once per place.
   * Undefined without such an option, or when none stands there; also when the place was not read: `placeRead` tells the two
   * apart. Makes no request.
   * The marker is in `inventory` and `peek` like any other item. Do not draw it there, nor offer it to the player.
   */
  arrivalSpot(place?: PlaceKey<C> | Place<C>): Placement | undefined {
    const { arrivalMarker, is3d } = this;
    const { shown } = this.store;
    const found = place === undefined ? undefined : this.lookAt(place);
    if (arrivalMarker === undefined || (place !== undefined && !found)) return undefined;
    const { id: resourceId } = this.contract.resources[arrivalMarker];
    const guid = found ? found.row?.inventoryGuid : shown.locationInvGuid;
    const markers = found?.scene
      ? found.scene.items.filter(i => is3d && i.resourceId === resourceId) // for 2D see `peek`
      : this.lying(guid ?? '').filter(i => this.resourceOf(i) === resourceId).sort(compareInventory);
    const spots = markers
      .flatMap(i => ({ placement: placementOf(i, is3d) ?? [], order: i.startRscId ?? Number.MAX_SAFE_INTEGER }))
      .sort((a, b) => a.order - b.order)
      .flatMap(i => i.placement);
    const { id = guid ?? '', name = '' } = found ?? this.place ?? {};
    if (spots.length > 1 && !this.warned.has(id)) {
      this.warned.add(id);
      console.warn(`MultiBit: "${arrivalMarker}" stands ${spots.length} times in "${name}". The player arrives at the one that was placed first.`);
    }
    return spots[0];
  }

  /**
   * Whether it is known what stands in a place, the current one by default. False for a place that was never read, and after an
   * arrival whose read failed: the player is there, and `inventory` has nothing of it. The next call to the game reads it
   * again; `catchUp()` is one that changes nothing else. Makes no request.
   */
  placeRead(place?: PlaceKey<C> | Place<C>): boolean {
    const found = place === undefined ? undefined : this.lookAt(place);
    return !!found?.scene || this.places.known.has((place === undefined ? this.store.shown.locationInvGuid : found?.row?.inventoryGuid) ?? '');
  }

  /** Resolves when reading ahead is done, for a loading screen. Never fails. */
  whenPrefetched(): Promise<void> {
    return this.prefetching;
  }

  /** The navigation items at the current place, also those the player cannot use yet. */
  navs(): Nav<C>[] {
    return this.navsIn(this.store.shown);
  }

  private navsIn(at: Snapshot): Nav<C>[] {
    const { index } = this.store;
    const { locationInvGuid } = at;
    const found: Nav<C>[] = [];
    for (const row of at.rows(i => !!locationInvGuid && i.parentInvGuid === locationInvGuid && !i.inShop)) {
      for (const workflow of index.level(row.resourceLevelId)?.workflows ?? []) {
        const action = this.keyOfWorkflow.get(workflow.workflowGuid);
        if (!action || !own(this.contract.navs, action)) continue;
        const { to, toName } = this.contract.navs[action];
        const check = this.check(workflow, row.inventoryGuid, at);
        found.push({
          action: action as string as NavKey<C>,
          target: row.inventoryGuid,
          name: this.nameOf(row),
          to: to as PlaceKey<C> | undefined,
          toName,
          ...('code' in check ? { reason: check } : {}),
        });
      }
    }
    return found;
  }

  /**
   * Travels with a navigation item: one from `navs()`, or its action key. The game decides where it leads.
   * On arrival the result has `place`, and `save` shows the new place. A trip that takes time is `active`, and
   * the player arrives when it is collected.
   */
  travel(nav: NavKey<C> | Nav<C>): Promise<ActionResult<C>> {
    return attempt(() => {
      const { action, target } = typeof nav === 'string' ? { action: nav, target: undefined } : nav;
      if (!own(this.contract.navs, action)) {
        throw new BackendError('precondition', `"${action}" is not a navigation item of this contract.`);
      }
      return this.run(action as string as ActionKey<C>, { target });
    });
  }

  /**
   * Remembers where the player stands, for `position` after a reload: a spot in `save.place`, as for `drop`. `null` forgets it.
   * Call it about once a second. The newest is sent at most every 5 seconds, sooner after walking into another place, and
   * once more when the page is hidden or closed. It never fails, but for a mistake in the call: this throws at once.
   */
  savePosition(at: LocalSpot | null): void {
    if (at === null) return this.keeper.set('position', 'null');
    const { locX: x, locY: y, locZ: z, locRot: yaw = 0 } = pointOf(at);
    const nodeId = Number(this.place?.id);
    if (nodeId) this.keeper.set('position', JSON.stringify({ nodeId, x, y, z, yaw }), nodeId);
  }

  /**
   * Remembers data of the page with the save, such as the air that is left: any JSON of up to 16 KB. `null` forgets it. It is
   * kept as it is at the call, and sent as with `savePosition`. The game does not read it, and a player can change it.
   */
  saveClientData(data: unknown): void {
    this.keeper.set('clientData', clientText(data));
  }

  /**
   * Remembers data of the page with one item, such as the colour of a lamp: any JSON of up to 2 KB and 8 levels, whole each
   * time. `null` forgets it. It stays with the item when that is moved, carried or worn, and goes when it is used up. Only for
   * what does not stack: this throws for anything else, as for a mistake in the data. Sent as with `savePosition`; when the
   * game refuses it after all, `item.clientData` is what it was before. The game does not read it, and a player can change it.
   */
  saveItemClientData(item: Pick<Item<C>, 'id'> | string, data: unknown): void {
    const text = clientText(data, 2, 8);
    const { index, shown } = this.store;
    const id = this.real(idOf(item));
    const row = shown.row(id) ?? [...shown.left.values(), ...[...this.places.known.values()].map(k => k.items ?? [])].flat().find(i => i.inventoryGuid === id);
    if (!row || !isLive(row)) return; // it is gone
    if (index.resource(index.level(row.resourceLevelId)?.resourceId ?? -1)?.isUnique === false) {
      throw new BackendError('precondition', `"${this.nameOf(row)}" stacks, so it has no data of its own.`);
    }
    this.itemKeeper.set(id, text);
  }

  /** @internal what is still sent, if there is anything */
  close(): Promise<unknown> | undefined {
    const ends = [this.keeper.close(), this.itemKeeper.close()].filter(end => end);
    return ends.length > 0 ? Promise.all(ends) : undefined;
  }

  /** Where the player stood in `save.place`: what the page saved last, or what the save had when it was opened. Undefined when that is not known. */
  get position(): Required<Spot> | undefined {
    const { nodeId, x, y, z = 0, yaw = 0 } = (this.keeper.get('position') ?? {}) as SavedPosition;
    return String(nodeId) === this.place?.id ? { x, y, z, yaw } : undefined;
  }

  /**
   * What `saveClientData` was given last, or what the save had when it was opened; undefined when there is none. A copy at each
   * read. It can come from an older version of the page, so check it.
   */
  get clientData(): unknown {
    return this.keeper.get('clientData') ?? undefined;
  }

  /**
   * Tells the game that the player has walked into another place, in a 3D game: an entry of `layout()`, or its key when no
   * other place has that. `layout()` must have been read. With `optimistic` the place is shown at once when it is known. Being
   * there already is a success. The game refuses a place that is not connected. Safe to call again after an error.
   * A beaten player wakes with the next place they enter, which can be the one they are in: that is an arrival too.
   */
  enterPlace(place: PlaceKey<C> | Place<C>): Promise<ActionResult<C>> {
    return attempt(() => {
      if (!this.is3d) throw new BackendError('precondition', 'This is not a 3D game.');
      const { list } = this.places;
      if (!list) throw new BackendError('precondition', 'Read `layout()` before the player walks.');
      const isWanted = matching(place);
      const [found, other] = this.layoutOf(list).filter(p => isWanted(p.id, p.key));
      if (!found) throw new BackendError('precondition', 'That place is not in `layout()`.');
      if (other) throw new BackendError('precondition', `More than one place is "${found.key}". Pass an entry of \`layout()\`.`);
      return this.enter('enterPlace', found.id);
    });
  }

  private enter(call: 'enterPlace' | 'travelTo', id: string): Promise<ActionResult<C>> {
    const guid = newGuid();
    // A step goes on from the one before it, which need not be shown.
    const before = this.queue.walks[this.queue.walks.length - 1];
    const from = before ? before.to : this.place?.id;
    return this.submit(at => this.planEnter(id, from, before, at, guid), undefined, [call, id], id);
  }

  /**
   * Takes the player to another place, in a 2D and in a 3D game: to the `travelTo` of a story's choice, or any other `Place`
   * with an `id`, also one of which nothing was read. For a player who walks there is `enterPlace`. On arrival the result has
   * `place`, and `save` shows it with what stands there. One request, and those that read the place; it never needs
   * `layout()`. Being there already is a success without a request. The game refuses a place that is not connected: that is a
   * `failed` result, and the player stays. Safe to call again after an error. A beaten player wakes with it, as with
   * `enterPlace`, and with `optimistic` it is shown at once under the same conditions.
   * A key works for a place that a navigation item leads to, or that something read tells about; else this throws, as it does
   * when more than one such place has the key.
   * Afterwards put the player at `arrivalSpot()`, tell that to `savePosition`, and call `reset(save.place)` of `trackPlaces`.
   */
  travelTo(place: PlaceKey<C> | Place<C>): Promise<ActionResult<C>> {
    return attempt(() => {
      const { id, key } = typeof place === 'string' ? { id: undefined, key: place } : place;
      if (id) {
        if (!(Number.isInteger(Number(id)) && Number(id) > 0)) throw new BackendError('precondition', `"${id}" is not the \`id\` of a place.`);
        return this.enter('travelTo', id);
      }
      if (key === undefined || !own(this.contract.places, key)) throw new BackendError('precondition', `"${key}" is not a place of this contract.`);
      const [found, other] = this.nodesOf(key);
      if (found === undefined) throw new BackendError('precondition', `Nothing that was read tells where "${key}" is. Pass a place with an \`id\`.`);
      if (other !== undefined) throw new BackendError('precondition', `More than one place is "${key}". Pass one with an \`id\`.`);
      return this.enter('travelTo', String(found));
    });
  }

  /** The places with this key, by node, as far as it is known without a request. */
  private nodesOf(key: PlaceKey<C>): number[] {
    const { navs, actions } = this.contract;
    const led = Object.keys(navs).flatMap(nav => (navs[nav].to === key ? (this.store.index.workflow(actions[nav].workflowGuid)?.destNodeId ?? []) : []));
    return [...new Set([...led, ...this.nodesKnown().filter(id => this.placeAt(id).key === key)])];
  }

  /** The nodes of which something was read. */
  private nodesKnown(): number[] {
    const { names, mapOf, scenes } = this.places;
    const rows = this.store.confirmed.items.map(i => i.nodeId ?? 0);
    return [...new Set([...names.keys(), ...mapOf.keys(), ...scenes.keys(), ...rows])].filter(id => id > 0);
  }

  /** @internal for `@multibit/sdk/story`. Makes no request; each part is made when it is asked for. */
  storyHost(): StoryHost {
    const { screenWidth: width, screenHeight: height } = this.store.index.config;
    return {
      apiBase: this.backend.baseUrl,
      ...(width > 0 && height > 0 ? { screen: { width, height } } : {}),
      actionCatalog: () => (this.actionCards ??= this.cardsOfLevels()),
      nodeCatalog: () =>
        Object.fromEntries(
          this.nodesKnown().flatMap(id => {
            const { name } = this.placeAt(id);
            return name ? [[id, compact({ name, imgPath: this.places.node(id)?.imgPath })]] : [];
          }),
        ),
    };
  }

  private cardsOfLevels(): ReturnType<StoryHost['actionCatalog']> {
    return Object.fromEntries(
      this.store.index.config.resources.flatMap(({ rscType, imgPath, levels }) =>
        levels.map(level => [
          level.resourceLevelId,
          compact({ name: this.nameOf(level), imgPath: level.imgPath ?? imgPath, rscType, description: level.description }),
        ]),
      ),
    );
  }

  private planEnter(id: string, from: string | undefined, before: unknown, at: Snapshot, guid: Guid): Sending<C> | Reason {
    const here = this.placeOf(at.locationInvGuid, at)?.id;
    // A trip wakes a player who was beaten, so theirs is sent also when it leads nowhere else.
    if (here === id && !isBeaten(at)) return { send: async () => undefined, apply: () => ({ status: 'awarded', quantity: 1, ...nothing }) };
    // Something else took the player away, such as a trip or a defeat: they did not walk from there.
    const isNext = here === from || here === id;
    if (!isNext && !this.queue.walks.some(walk => walk === before)) return PLACE_CHANGED;
    const nodeId = Number(id);
    const row = at.items.find(i => i.nodeId === nodeId) ?? this.places.rowOf(nodeId);
    const request = {
      processGuid: guid,
      procType: ProcessType.IsWorkflow,
      workflowType: WorkflowType.Travel,
      workflowGuid: NULL_GUID,
      targetNodeId: nodeId,
      targetInvGuid: NULL_GUID,
      playerInvGuid: at.playerCharInvGuid,
      locationInvGuid: at.locationInvGuid ?? NULL_GUID,
      quantity: 1,
    };
    return this.sending(
      () => this.backend.startProcess(request),
      true,
      (answer, again) => this.accept(answer, 1, undefined, again, here === id ? at.locationInvGuid : undefined),
      () => {
        const { confirmed } = this.store;
        const place = this.placeOf(confirmed.locationInvGuid, confirmed);
        return place?.id === id && !isBeaten(confirmed) ? { status: 'awarded', quantity: 1, processId: guid, ...nothing, place, changesUnknown: true } : undefined;
      },
      true,
      shown => (isNext && row ? predictEnter(shown, row, this.places.known.get(row.inventoryGuid)?.items) : shown),
    );
  }

  /** What is running. Computed from the server's clock at each read, so read it again to redraw a timer. */
  get processes(): RunningProcess<C>[] {
    const { shown } = this.store;
    return shown.processes
      .filter(p => p.status === EntityStatus.Active || p.status === EntityStatus.Completed)
      .map(p => this.describe(p, shown));
  }

  /** Every action that would start now, by the same rules `run` checks. The server has the last word. */
  available(): AvailableAction<C>[] {
    const { index, shown } = this.store;
    const found: AvailableAction<C>[] = [];
    for (const action of Object.keys(this.contract.actions) as ActionKey<C>[]) {
      const workflow = index.workflow(this.contract.actions[action].workflowGuid);
      if (!workflow) continue;
      const check = this.check(workflow, undefined, shown);
      if ('code' in check) continue;
      const stock = check.target && check.target.quantity > 0 ? check.target.quantity : 1;
      found.push({ action, max: Math.min(stock, affordableExecutions(workflow, index, shown)) });
    }
    return found;
  }

  /**
   * Runs an action. A refusal is a result with `status: 'failed'`; it throws a `BackendError` only when
   * the call itself went wrong (offline, signed out, server error) or the action is not in the contract.
   */
  run(action: ActionKey<C>, options: RunOptions = {}): Promise<ActionResult<C>> {
    return attempt(() => {
      const workflow = this.workflow(action);
      const quantity = options.quantity ?? 1;
      assertQuantity(quantity);
      const { shown } = this.store;
      const here = this.real(options.target) ?? this.targets(workflow, shown)[0]?.inventoryGuid;
      // What the player saw is what is meant, also when it is gone by the turn of the call. When what is shown is known
      // to be out of date, the choice waits for the re-read.
      const target = this.stale && !this.isAhead ? options.target : here;
      const guid = newGuid();
      const now = this.backend.clock.now();
      return this.submit(
        this.fromHere(at => this.planRun(workflow, this.real(target), quantity, at, guid, now), (here === undefined || this.isAhead) && this.isForPlace(workflow)),
        // Ahead of the answers the moves check themselves against each other, so only the same action is refused.
        () => (this.optimistic ? `${workflow.workflowGuid} ${this.real(here)}` : (here ?? workflow.workflowGuid)),
        ['run', action],
      );
    });
  }

  /**
   * Each foe in the fight makes one of its moves, picked at random, against the player. The server does not do this by
   * itself. A move that beats the player has `place` in its result, and the fight is over.
   */
  async foeTurn(): Promise<FoeMove<C>[]> {
    this.assertOpen();
    const lock = 'foeTurn';
    return this.queue.holds(lock) ? [] : this.enqueue(() => this.moveFoes(), lock);
  }

  /** Finishes a process whose time is up. Before that it changes nothing and answers `active`. */
  collect(processId: string): Promise<ActionResult<C>> {
    const running = this.collecting.get(processId);
    if (running) return running;
    const wasPending = this.store.shown.processes.some(p => p.pending && p.processGuid === processId);
    const call = this.submit(() => ({ send: () => this.collectOnce(processId, wasPending), apply: (result: ActionResult<C>) => result })).finally(() => this.collecting.delete(processId));
    this.collecting.set(processId, call);
    return call;
  }

  /** Ends the turn of a turn-based game. One result per process the turn moved. */
  async endTurn(): Promise<ActionResult<C>[]> {
    if (!this.store.shown.isTurnBased) throw new BackendError('precondition', 'This game has no turns.');
    return this.enqueue(async () => {
      const place = this.store.confirmed.locationInvGuid;
      const result = await this.backend.endTurn().catch(e => this.lost(e));
      this.store.applyEndTurn(result, this.backend.clock.now());
      await this.followPlayer(place);
      return this.results(result.processes, place);
    });
  }

  /** Settles everything that finished while nobody was looking. Loading a save does this already. */
  async catchUp(): Promise<ActionResult<C>[]> {
    return this.settle(e => this.lost(e));
  }

  /** @internal as `catchUp`; for the opening of a save, which throws the error as it is */
  settle(failed?: (e: unknown) => Promise<never>): Promise<ActionResult<C>[]> {
    return this.enqueue(async () => {
      const place = this.store.confirmed.locationInvGuid;
      const processes = await this.backend.catchUp().catch(failed);
      const now = this.backend.clock.now();
      for (const p of processes) this.store.apply(p, now);
      await this.followPlayer(place);
      return this.results(processes, place);
    });
  }

  /** @internal reads what lies at the current place, which the save itself does not carry */
  async loadPlace(): Promise<void> {
    this.store.confirmed = await this.withPlace(this.store.confirmed);
    this.publish();
  }

  /** @internal starts reading ahead from the current place; nothing waits for it */
  prefetch(): void {
    const arrival = ++this.arrivals;
    this.prefetching = this.prefetching.then(async () => {
      const { confirmed } = this.store;
      const here = confirmed.locationInvGuid;
      if (!here) return;
      const { mode } = this.places;
      const targets = this.navsIn(confirmed).map(n => this.store.index.workflow(this.contract.actions[n.action].workflowGuid)?.destNodeId);
      const node = this.is3d ? confirmed.row(here)?.nodeId : undefined;
      await this.places.prefetch(
        here,
        typeof mode === 'function' ? () => this.chosen(mode, here) : targets.filter(id => id !== undefined),
        // A walking player is soon somewhere else, where other places are near.
        () => this.isOpen(this) && (!this.is3d || arrival === this.arrivals),
        node,
      );
    });
  }

  private async chosen(choose: PlaceChoice, guid: Guid): Promise<number[]> {
    const layout = await this.layout();
    const here = layout.find(p => p.id === this.placeOf(guid, this.store.confirmed)?.id);
    return here ? choose(here, layout).map(p => Number(p.id)).filter(id => this.places.mapOf.has(id)) : [];
  }

  private readAhead(node: number): void {
    if (!this.isOpen(this)) return;
    // They may be shown in it, or as having passed through. Half an answer must not be shown: that comes when it is complete.
    // What lies there can make a call impossible, which is told first.
    if (this.isAhead && this.base === this.store.confirmed) this.publish();
    const place = this.peek({ id: String(node), key: undefined, name: '' });
    if (place) this.tell('placeRead', { id: place.id, key: place.key, name: place.name });
  }

  // ---- internals ------------------------------------------------------------------------------

  /** Shows what is confirmed, and what the calls that wait are expected to do to it. */
  private publish(): void {
    const { confirmed } = this.store;
    this.base = confirmed;
    const next = this.optimistic ? this.queue.fold(confirmed) : confirmed;
    for (const undone of this.undone.splice(0)) this.tell('rollback', undone);
    this.show(next);
    this.keeper.look();
  }

  private show(next: Snapshot): void {
    const { shown } = this.store;
    for (const [old, real] of this.ids) if (shown.row(old) && !next.row(old)) this.renamed.set(old, real);
    this.store.shown = next;
    if (this.isTelling || next === shown || (this.optimistic && looksSame(next, shown))) return;
    this.isTelling = true;
    queueMicrotask(() => {
      this.isTelling = false;
      const { renamed } = this;
      this.renamed = new Map();
      this.tell('change', renamed.size > 0 ? { renamed } : {});
    });
  }

  /** Each listener runs by itself, after the step that is under way. */
  private tell(event: string, news: unknown): void {
    for (const entry of this.listeners) {
      if (entry.event === event) queueMicrotask(() => this.listeners.has(entry) && entry.tell(news));
    }
  }

  /** The id the server knows a thing by. */
  private real<T extends Guid | undefined>(id: T): T {
    return (this.ids.get(id ?? '') as T) ?? id;
  }

  /** Whether the player is shown in a place that the server has not confirmed. */
  private get isAhead(): boolean {
    return this.store.shown.left.size > 0;
  }

  /** The player is shown in a place, and what lies there is not known: only at its turn can a call be checked. */
  private get isUnread(): boolean {
    return this.isAhead && !this.places.known.has(this.store.shown.locationInvGuid ?? '');
  }

  /**
   * With `isForPlace`, refuses the call when the player is somewhere else by its turn. When what is shown is known to be
   * out of date, it takes the place it has then, unless the call has a point (`hasPoint`): that is one in the place shown.
   * So is every call in a place that the player may not get to.
   */
  private fromHere(plan: Checked<C>['plan'], isForPlace: boolean, hasPoint?: boolean): Checked<C>['plan'] {
    const { locationInvGuid } = this.store.shown;
    const isBound = this.isUnread || (isForPlace && (!this.stale || hasPoint || this.isAhead));
    return !isBound ? plan : at => (at.locationInvGuid === locationInvGuid ? plan(at) : PLACE_CHANGED);
  }

  /**
   * Whether it matters where an action without a target starts. The server uses the place of the request for what is built,
   * and for each input and output that is `at: 'place'`. What is learned goes with the player.
   */
  private isForPlace({ workflowType, specs }: WorkflowDef): boolean {
    const { index, shown } = this.store;
    return (
      workflowType === WorkflowType.Build ||
      specs.some(s => s.resourceLevelId !== undefined && specParentInvGuid(s, index, shown) === shown.locationInvGuid)
    );
  }

  /**
   * Refuses at once what cannot be done as things are shown now; the rest is checked again at its turn.
   * `undone` is for a call that is shown early, and tells the front end about it when it did not happen.
   */
  private submit(
    plan: Checked<C>['plan'],
    lock: () => string | undefined = () => undefined,
    undone?: readonly [call: Rollback['call'], subject: string],
    to?: string,
  ): Promise<ActionResult<C>> {
    return attempt(() => {
      this.assertOpen();
      const refuse = (reason: Reason): Promise<ActionResult<C>> => Promise.resolve(failed(reason));
      const step = plan(this.store.shown);
      const isChecked = !('code' in step);
      if (!isChecked && !this.stale && !this.isUnread) return refuse(step);
      const locked = lock();
      if (locked !== undefined && this.queue.holds(locked)) return refuse({ code: 'in_progress', message: 'Already in progress.' });
      const early = this.optimistic ? undone : undefined;
      if (early && this.queue.size >= MAX_WAITING) return refuse({ code: 'queue_full', message: 'Too much at once. Wait a moment.' });
      const call = this.queue
        .add<ActionResult<C>, Reason>({
          plan,
          to,
          get lock() {
            return lock();
          },
          over: (result, isShown, e) => {
            const reason = result ? ('code' in result ? result : result.reason) : reasonOf(e as BackendError);
            // One that had to wait for a re-read to be checked, and was not shown after that either, only has its result.
            if (early && reason && (isChecked || isShown)) this.undone.push({ call: early[0], subject: early[1], reason });
          },
        })
        .then(result => ('code' in result ? failed<C>(result) : result));
      if (early) {
        call.catch(() => undefined); // it is told by `rollback`, so the caller may forget the promise
        this.show(this.queue.fold(this.store.shown, -1));
      }
      return call;
    });
  }

  /** For a call that needs no check, or can only be checked at its turn. */
  private async enqueue<R extends object>(work: () => Promise<R>, lock?: string): Promise<R> {
    this.assertOpen();
    const result = await this.queue.add<R, Reason>({ lock, plan: () => ({ send: work, apply: (answer: R) => answer }) });
    if ('code' in result) throw new BackendError('unreachable', result.message, result);
    return result;
  }

  /**
   * The step that sends a start, a move or a change of slot: once, or as `insist` does when it is shown early. `send` sends the same request
   * each time, and one that the server can get twice. `isMove` (or a change of slot): see `isUnclear`.
   */
  private sending<A>(
    send: () => Promise<A>,
    isMove: boolean,
    apply: Applying<C, A>,
    happened: Finding<C>,
    isProof: boolean,
    predict: (at: Snapshot) => Snapshot,
  ): Sending<C> {
    return this.optimistic
      ? { predict, send: () => this.insist(send, isMove, apply, happened, isProof), apply: (result: ActionResult<C>) => result }
      : { send, apply, failed: e => this.refusedOrThrow(e, isUnclear(isMove, e) ? happened : undefined) };
  }

  /**
   * Sends what is shown already, and again when it does not get through. The guid makes that safe: the server answers a
   * repeat after the first one, and with the same answer. Once it has forgotten that answer it refuses the repeat, or
   * fails. So only then does the save tell what happened; before, the first one could still be on its way.
   * When it did not happen, the save is read again before anybody is told.
   * After a lost answer, or one that leaves it open (`isUnclear`), only that read can settle it. When it cannot be made,
   * does not settle it (`isProof`), or there was no answer to any attempt, the outcome is not known: `unconfirmed`.
   */
  private async insist<A>(send: () => Promise<A>, isMove: boolean, apply: Applying<C, A>, happened: Finding<C>, isProof: boolean): Promise<ActionResult<C>> {
    for (let n = 0, unsure = false; ; n++) {
      let result: ActionResult<C> | undefined;
      let error: unknown;
      try {
        result = await apply(await send(), unsure);
      } catch (e) {
        error = e;
        if (isRefusal(e) && !isPassing(e)) result = failed(reasonOf(e));
      }
      if (result && result.status !== 'failed') return result;
      const isSettled = SETTLED.includes(result?.reason?.code);
      const look = result || n === MAX_REPEATS || !isPassing(error) || (unsure && (error as BackendError).kind === 'server');
      unsure ||= isLost(error) || isUnclear(isMove, error);
      if (look) {
        await this.readAgain();
        const found = unsure && !isSettled && !this.stale && happened();
        if (found) return found;
      }
      if (result) {
        if (!unsure || isSettled) return result;
        if (this.stale) throw this.unread();
        return isProof ? result : failed(UNCONFIRMED);
      }
      await this.pause(error, n).catch((e: unknown) => {
        throw unsure && e instanceof BackendError ? unconfirmed(e.kind) : e;
      });
    }
  }

  /**
   * Sends what does no harm when it is sent twice, and again after a passing error when it `insists`. `apply` is told whether
   * an earlier attempt may have happened. A refusal is a result.
   */
  private async deliver<A>(send: () => Promise<A>, apply: (answer: A, again: boolean) => Promise<ActionResult<C>>, insists = this.optimistic): Promise<ActionResult<C>> {
    for (let n = 0, unsure = false; ; n++) {
      let answer: A;
      try {
        answer = await send();
      } catch (e) {
        unsure ||= isLost(e);
        try {
          await this.pause(e, n, insists);
        } catch (last) {
          if (!unsure || isLost(last)) return this.refusedOrThrow(last);
          await this.readAgain();
          if (isRefusal(last) && !isPassing(last)) return failed(reasonOf(last));
          throw last instanceof BackendError ? unconfirmed(last.kind, last.status) : last;
        }
        continue;
      }
      return apply(answer, unsure);
    }
  }

  /** Waits before the next attempt, or throws when there is none. Then what waits behind it will not get through either. */
  private async pause(e: unknown, n: number, insists = this.optimistic): Promise<void> {
    if (!insists) throw e;
    if (n === MAX_REPEATS || !isPassing(e)) {
      if (this.optimistic && (isPassing(e) || (e as BackendError).kind === 'auth')) this.queue.giveUp();
      throw e;
    }
    await new Promise(resolve => setTimeout(resolve, RETRY_MS * 2 ** n));
    this.assertOpen();
  }

  private planRun(workflow: WorkflowDef, target: Guid | undefined, quantity: number, at: Snapshot, guid: Guid, startMs: number): Sending<C> | Reason {
    const check = this.check(workflow, target, at);
    if ('code' in check) return check;
    // The request is clamped to what the target row holds. Say so instead of quietly running fewer.
    const most = clampQuantity(quantity, check.target);
    if (most < quantity) return { code: 'quantity_out_of_range', message: `Only ${most} at a time here.` };
    const request = buildStartRequest(
      {
        ...check,
        quantity,
        playerInvGuid: at.playerCharInvGuid,
        locationInvGuid: at.locationInvGuid,
        currentTurn: at.currentTurn,
      },
      guid,
    );
    return this.sending(
      () => this.backend.startProcess(request),
      false,
      (answer, again) => this.accept(answer, request.quantity, undefined, again),
      () => {
        const { processes } = this.store.confirmed;
        const process = processes.find(p => p.processGuid === guid);
        return process && { ...this.result(process, request.quantity, this.movedFrom(at.locationInvGuid)), changesUnknown: true };
      },
      // An instant one leaves nothing to look for.
      (workflow.durationSecs > 0 || workflow.durationTurns > 0) && !workflow.autoExec,
      shown => predictRun(shown, workflow, request, this.store.index, startMs),
    );
  }

  private async moveFoes(): Promise<FoeMove<C>[]> {
    const moves: FoeMove<C>[] = [];
    for (const { inventoryGuid } of this.fighting(this.store.confirmed)) {
      this.assertOpen();
      this.publish(); // each move is shown when it is answered
      const at = this.store.confirmed;
      const row = this.fighting(at).find(i => i.inventoryGuid === inventoryGuid); // gone when the player was beaten
      const known = row ? (this.store.index.level(row.resourceLevelId)?.workflows ?? []) : [];
      const options = known.filter(w => w.workflowType === WorkflowType.CombatMove && w.status === EntityStatus.Active);
      const workflow = options[Math.floor(Math.random() * options.length)];
      if (!row || !workflow) continue;
      const foe = this.item(row, 'player', at);
      const request = buildStartRequest({
        workflow,
        target: at.row(at.playerCharInvGuid),
        quantity: 1,
        playerInvGuid: inventoryGuid,
        locationInvGuid: at.locationInvGuid,
        currentTurn: at.currentTurn,
        isEnMv: true,
      });
      const before = this.playerIn(at)?.stats as { readonly [stat: string]: { readonly value: number } | undefined } | undefined;
      let result: ActionResult<C>;
      try {
        result = this.toldApart(await this.accept(await this.backend.startProcess(request), 1), before);
      } catch (e) {
        result = await this.refusedOrThrow(e);
      }
      moves.push({ foe, action: this.keyOfWorkflow.get(workflow.workflowGuid), name: workflow.name, result });
    }
    return moves;
  }

  private workflow(action: string): WorkflowDef {
    const guid = own(this.contract.actions, action) ? this.contract.actions[action].workflowGuid : undefined;
    const workflow = guid === undefined ? undefined : this.store.index.workflow(guid);
    if (workflow) return workflow;
    throw new BackendError(
      'precondition',
      guid === undefined
        ? `"${action}" is not an action of this contract.`
        : `"${action}" no longer exists in the game. Regenerate the contract.`,
    );
  }

  /** Every way an action can be refused before a request is worth sending. */
  private check(workflow: WorkflowDef, targetId: string | undefined, at: Snapshot): Ready | Reason {
    const { index } = this.store;
    const candidates = this.targets(workflow, at);
    const target = targetId === undefined ? candidates[0] : candidates.find(i => i.inventoryGuid === targetId);
    const blocked = this.blocked(workflow, target, at);
    if (blocked) return blocked;
    if (!target && (targetId !== undefined || !TARGETLESS.includes(workflow.workflowType))) {
      const name = index.level(workflow.resourceLevelId)?.name ?? 'The item';
      return { code: 'target_missing', message: `${name} is not here.` };
    }

    const busy = at.processes.some(
      p =>
        target !== undefined &&
        p.targetInvGuid === target.inventoryGuid &&
        p.workflowGuid === workflow.workflowGuid &&
        (p.status === EntityStatus.Active || p.status === EntityStatus.Completed),
    );
    if (busy) return { code: 'in_progress', message: 'Already in progress.' };

    const cooldown = cooldownRemaining(workflow, target?.inventoryGuid, at, this.backend.clock.now());
    if (cooldown.remaining > 0) {
      const unit = cooldown.unit === 'turns' ? 'turn' : 'second';
      return {
        code: 'cooldown',
        message: `You can use this again in ${cooldown.remaining} ${unit}${cooldown.remaining === 1 ? '' : 's'}.`,
      };
    }

    const missing = missingRequirements(workflow, index, at);
    if (missing.length > 0) {
      const [without, needed] = [true, false].map(not => requirementLines(missing, index).filter(l => l.startsWith('Must not') === not));
      const message = [...(needed.length > 0 ? [`You need: ${needed.join(', ')}.`] : []), ...without.map(l => `${l}.`)].join(' ');
      return { code: 'missing_requirement', message };
    }

    let inputs: Inventory[] | undefined;
    const capability = workflow.workflowType === WorkflowType.Harvest ? requiredCapability(workflow) : undefined;
    if (capability) {
      const gear = capableGear(workflow, index, at);
      if (!gear) return { code: 'missing_gear', message: `You need gear with ${capability.tagName}.` };
      inputs = [gear];
    }
    return { workflow, target, inputs };
  }

  private fighting(at: Snapshot): Inventory[] {
    return at.rows(
      i => i.parentInvGuid === at.playerCharInvGuid && i.rscType === ResourceType.Enemy && i.status !== EntityStatus.Completed,
    );
  }

  /** Starts the built-in client never offers. The server would take most of them. */
  private blocked(workflow: WorkflowDef, target: Inventory | undefined, at: Snapshot): Reason | undefined {
    const { index } = this.store;
    switch (workflow.workflowType) {
      case WorkflowType.CombatMove:
        return this.fighting(at).length > 0 ? undefined : { code: 'no_foe', message: 'There is nobody to fight.' };
      case WorkflowType.Attack:
        return this.fighting(at).length > 0 ? { code: 'in_fight', message: 'Finish the fight you are in first.' } : undefined;
      case WorkflowType.Learn:
      case WorkflowType.Research: {
        const wanted = index.level(workflow.resourceLevelId);
        const has = at.rows(i => {
          const level = index.level(i.resourceLevelId);
          return i.parentInvGuid === at.playerCharInvGuid && !!wanted && level?.resourceId === wanted.resourceId && level.level >= wanted.level;
        });
        return has.length > 0 ? { code: 'already_done', message: `You already have ${this.nameOf(has[0])}.` } : undefined;
      }
      case WorkflowType.Upgrade: {
        const xp = target && effectiveTags(target, index).find(t => t.tagId === XP_TAG);
        const paid = workflow.specs.some(s => s.specType === SpecType.InputResource && s.isConsumed);
        if (!target || !xp || paid || xp.max <= 0 || xp.value >= xp.max) return undefined;
        return { code: 'automatic', message: `${this.nameOf(target)} levels up by itself with enough experience.` };
      }
      default:
        return undefined;
    }
  }

  /** Rows the action can be used on: what is here first, then what the player carries, and last what someone else holds. */
  private targets(workflow: WorkflowDef, at: Snapshot): Inventory[] {
    const { index } = this.store;
    const ofLevel = (i: Inventory): boolean => i.resourceLevelId === workflow.resourceLevelId;
    // A build makes a new thing. The server takes no target for it, even when one already stands here.
    if (workflow.workflowType === WorkflowType.Build) return [];
    if (workflow.workflowType === WorkflowType.CombatMove) {
      // The move belongs to the player's character or to gear in the bag; what it is used on is a foe.
      const { playerCharInvGuid } = at;
      const mine = at.rows(
        i => ofLevel(i) && i.rscType !== ResourceType.Enemy && (i.inventoryGuid === playerCharInvGuid || i.parentInvGuid === playerCharInvGuid),
      );
      return mine.length > 0 ? this.fighting(at) : [];
    }
    if (workflow.workflowType === WorkflowType.Buy) return buyList(at, index).filter(ofLevel);
    if (workflow.workflowType === WorkflowType.Sell) return sellList(at, index).filter(ofLevel);
    const order = [at.locationInvGuid ?? '', at.playerCharInvGuid, undefined];
    const rank = ({ parentInvGuid: holder }: Inventory): number => (order.includes(holder) ? order.indexOf(holder) : order.length);
    // A turned-in quest and a beaten foe stay as rows. They are over.
    const once = workflow.workflowType === WorkflowType.Complete || workflow.workflowType === WorkflowType.Attack;
    const over = (i: Inventory): boolean => once && i.status === EntityStatus.Completed;
    // What is in a chest has to be taken out first. The server would use it up where it lies.
    const inChest = ({ parentInvGuid: holder }: Inventory): boolean =>
      holder !== undefined && index.level(at.row(holder)?.resourceLevelId ?? -1)?.rscType === ResourceType.Chest;
    return at.rows(i => ofLevel(i) && !inChest(i) && !i.inShop && !over(i)).sort((a, b) => rank(a) - rank(b));
  }

  private async collectOnce(processId: Guid, wasPending: boolean): Promise<ActionResult<C>> {
    const { index, confirmed } = this.store;
    const process = confirmed.processes.find(p => p.processGuid === processId);
    if (!process && wasPending) return failed({ code: 'target_missing', message: 'It did not start.' });
    if (!process) throw new BackendError('precondition', `Unknown process ${processId}.`);
    if (!this.describe(process, confirmed).due) return this.result({ ...process, changes: [] }, process.quantity);

    const now = this.backend.clock.now();
    const request = completionRequest(process, index, now, confirmed.observedAt.get(processId) ?? now, true);
    try {
      const answer = await this.backend.advanceProcess(processId, request);
      if (answer.status === EntityStatus.Active) this.retryLater(processId);
      else this.retries.delete(processId);
      return await this.accept(answer, answer.quantity);
    } catch (e) {
      if (e instanceof BackendError && e.kind === 'rejected') {
        // Busy means ask again; any other refusal is final and would only repeat.
        if (e.code === 'SaveBusy') this.retryLater(processId);
        else this.store.dropProcess(processId);
      }
      return await this.refusedOrThrow(e);
    }
  }

  private retryLater(processId: Guid): void {
    const attempts = (this.retries.get(processId)?.attempts ?? 0) + 1;
    const wait = Math.min(MAX_RETRY_MS, RETRY_MS * 2 ** (attempts - 1));
    this.retries.set(processId, { attempts, atMs: this.backend.clock.now() + wait });
  }

  /** Applies an answer to a start, a collect or a transfer. `wokeIn` is the place of a trip that wakes the player where they are. */
  private async accept(p: Process, quantity: number, moved?: ReadyTransfer, again?: boolean, wokeIn?: Guid): Promise<ActionResult<C>> {
    const { locationInvGuid: place, held } = this.store.confirmed;
    const rows = collectChanges(p, held);
    this.store.apply(p, this.backend.clock.now());
    // The server knows that it happened and nothing else, so the save has to tell.
    if (p.replayed) again = true;
    await this.followPlayer(place, again);
    if (p.replayed && this.stale) throw this.unread();
    // The engine answers a start it could not pay for with Awarded, quantity 0 and no changes (a Produce whose inputs
    // another tab spent). The local check let it through, so what this page knows is out of date: read it again.
    if (p.status === EntityStatus.Awarded && p.quantity === 0 && rows.length === 0) {
      this.stale = true;
      return failed({ code: 'nothing_done', message: p.infoMsg ?? p.warnMsg ?? 'Nothing happened.' });
    }
    const result = this.result(p, quantity, wokeIn ?? (again ? this.movedFrom(place) : this.arrival(p, place)), rows, moved);
    return p.replayed ? { ...result, changesUnknown: true } : result;
  }

  private results(processes: readonly Process[], before: Guid | undefined): ActionResult<C>[] {
    let at = before;
    return processes.map(p => {
      const arrived = this.arrival(p, at);
      at = arrived ?? at;
      return this.result(p, p.quantity, arrived);
    });
  }

  /** The place an answer took the player to, when that is not where they were. */
  private arrival(p: Process, before: Guid | undefined): Guid | undefined {
    const after = placeAfter(collectChanges(p), this.store.confirmed.playerCharInvGuid);
    return after === before ? undefined : after;
  }

  private movedFrom(before: Guid | undefined): Guid | undefined {
    const { locationInvGuid } = this.store.confirmed;
    return locationInvGuid === before ? undefined : locationInvGuid;
  }

  private placeOf(guid: Guid | undefined, at: Snapshot): Place<C> | undefined {
    const row = guid ? at.row(guid) : undefined;
    return row && { ...this.idAndName(row), key: this.keyOfLevel.get(row.resourceLevelId) as string as PlaceKey<C> | undefined };
  }

  /** Of a place. The name in its row can be that of the location: see `names`. */
  private idAndName(row: Inventory): Pick<Place<C>, 'id' | 'name'> {
    const { nodeId = this.places.nodeOf(row.inventoryGuid) } = row;
    return compact({ id: nodeId?.toString(), name: this.places.names.get(nodeId as number) ?? this.nameOf(row) });
  }

  /**
   * After travel, reads the new place. The move itself has happened, so a failed read is retried later.
   * The answer to a repeated start (`again`) can lack rows, so all is read.
   */
  private async followPlayer(before: Guid | undefined, again?: boolean): Promise<void> {
    const { confirmed } = this.store;
    const now = confirmed.locationInvGuid;
    if (now === before && !again) return;
    try {
      // The answer to a trip has the new place in it. The answer to a defeat does not, so read the save.
      if (again || (now && !confirmed.row(now))) await this.reload();
      else this.store.confirmed = await this.withPlace(confirmed);
      this.prefetch();
    } catch {
      this.stale = true;
      this.isBlind = this.is3d;
      if (!now) return;
      const row = this.places.rowAt(now);
      const at = row && !confirmed.row(now) ? confirmed.withPlaceRow(row) : confirmed;
      const items = this.places.arriveUnread(now, at);
      this.store.confirmed = items ? at.withPlace(items) : at;
    }
  }

  /** `happened` is given when the refusal does not tell whether the call happened, so that the save has to. */
  private async refusedOrThrow(e: unknown, happened?: Finding<C>): Promise<ActionResult<C>> {
    if (isRefusal(e)) {
      if (happened) {
        await this.reread();
        return happened() ?? failed(reasonOf(e));
      }
      return this.outOfDate(reasonOf(e));
    }
    return this.lost(e);
  }

  /**
   * The local check allowed this and the server did not, so what this page knows may be out of date: it is read again next
   * time, and at once when the player is somewhere else.
   */
  private async outOfDate(reason: Reason): Promise<ActionResult<C>> {
    const result = failed<C>(reason);
    this.stale = true;
    if (!this.optimistic && result.reason === PLACE_CHANGED) await this.readAgain(); // `insist` does so by itself
    return result;
  }

  /**
   * For a call that was sent and threw. The server may have acted although its answer never came, so the truth is read
   * again, and the error says that it is not known: the same call again has another guid, so it could happen twice.
   */
  private async lost(e: unknown): Promise<never> {
    if (!isLost(e)) throw e;
    await this.readAgain();
    throw unconfirmed(e.kind, e.status);
  }

  /** For a call that only the save could tell about, when it could not be read. */
  private unread(): BackendError {
    return unconfirmed(this.isOpen(this) ? 'unreachable' : 'precondition');
  }

  private async readAgain(): Promise<void> {
    this.stale = true;
    await this.reload().catch(() => undefined); // the next call tries again
  }

  /** For what only the save can tell now. */
  private async reread(): Promise<void> {
    await this.readAgain();
    if (this.stale) throw this.unread();
  }

  /** Checked before every request: the session is that of the save opened last. */
  private assertOpen(): void {
    if (!this.isOpen(this)) {
      throw new BackendError('precondition', 'Another save was opened after this one. Use that one, or load this one again.');
    }
  }

  private async ready(): Promise<void> {
    for (let n = 0; this.stale; n++) await this.reload().catch(e => this.pause(e, n));
    this.publish();
  }

  /** Reads the save and its place, and writes both at once: what is known never has a place with nothing in it. */
  private async reload(): Promise<void> {
    this.assertOpen();
    const state = await this.backend.loadGame(this.id);
    this.store.confirmed = await this.withPlace(this.store.snapshot(state, this.backend.clock.now()));
    this.stale = false;
    if (this.isBlind) this.prefetch();
    this.isBlind = false;
  }

  /** With what lies at the place, and always with its own row: all that asks where the player is looks for that. */
  private async withPlace(at: Snapshot): Promise<Snapshot> {
    this.assertOpen();
    const place = at.locationInvGuid;
    if (!place) return at;
    const known = at.row(place);
    const row = known ?? (await this.places.findRow(place, () => this.assertOpen()));
    const items = await this.places.arrive(place, row, this.store.confirmed);
    return (known || !row ? at : at.withPlaceRow(row)).withPlace(items);
  }

  private describe(p: Process, at: Snapshot): RunningProcess<C> {
    const { index } = this.store;
    const now = this.backend.clock.now();
    const workflow = workflowOf(p, index);
    const totals = effectiveTotals(p, workflow);
    let progress: number;
    let remaining: number;
    if (p.status === EntityStatus.Completed) {
      [progress, remaining] = [1, 0];
    } else if (index.config.isTurnBased || p.procType === ProcessType.IsTurnBased) {
      remaining = Math.max(0, p.startTurn + totals.totalTurns - at.currentTurn);
      progress = totals.totalTurns > 0 ? 1 - remaining / totals.totalTurns : 1;
    } else {
      const timing = processProgress(p, now, at.observedAt.get(p.processGuid) ?? now, workflow);
      progress = timing.fraction;
      remaining = Math.max(0, Math.ceil(totals.totalSeconds - timing.elapsedSeconds));
    }
    const retry = this.retries.get(p.processGuid);
    return {
      id: p.processGuid,
      action: p.workflowGuid ? this.keyOfWorkflow.get(p.workflowGuid) : undefined,
      name: workflow?.name ?? '',
      progress,
      remaining,
      due: progress >= 1 && (retry === undefined || now >= retry.atMs),
      needsCollect: p.status === EntityStatus.Completed || requiresUnpack(p, index),
      ...(p.pending ? { pending: true as const } : {}),
    };
  }

  private result(p: Process, quantity: number, arrived?: Guid, all = collectChanges(p), moved?: ReadyTransfer): ActionResult<C> {
    const outcome = classifyProcess(p);
    const base = { quantity, processId: p.processGuid };
    if (outcome.kind === 'failed') {
      return { ...base, status: 'failed', ...nothing, reason: { code: 'rejected', message: outcome.message } };
    }
    // The place counts its visits, which is nothing the player got.
    const others = all.filter(row => row.inventoryGuid !== arrived);
    const rows = moved ? withoutOtherSide(others, moved) : others;
    const got = this.gains(rows, p.locationInvGuid);
    const place = this.placeOf(arrived, this.store.confirmed);
    const message = p.warnMsg ?? p.infoMsg;
    if (p.status === EntityStatus.Cancelled) {
      return { ...base, status: 'failed', ...got, reason: { code: 'cancelled', message: message ?? 'The action was cancelled.' } };
    }
    // Reactivated and Paused both mean a round was paid; the first is already running again.
    const running = p.status === EntityStatus.Active || p.status === EntityStatus.Completed;
    return { ...base, status: running ? 'active' : 'awarded', ...got, ...(place ? { place } : {}), ...(message ? { message } : {}) };
  }

  private gains(rows: readonly InventoryChange[], startedIn: Guid): Pick<ActionResult<C>, 'changes' | 'stories' | 'stats' | 'finished'> {
    return { changes: this.changes(rows, startedIn), stories: this.storiesGot(rows), stats: this.statChanges(rows), finished: this.finished(rows) };
  }

  private storiesGot(rows: readonly InventoryChange[]): Story<C>[] {
    const got = rows.filter(
      r => r.rscType === ResourceType.Lore && r.parentInvGuid === this.store.confirmed.playerCharInvGuid && (r.qtyChg ?? 0) > 0,
    );
    return got.map(r => this.story(this.resourceOf(r), this.nameOf(r)));
  }

  private resourceOf(row: Inventory): number {
    return this.store.index.level(row.resourceLevelId)?.resourceId ?? row.rscId;
  }

  private story(resourceId: number, name: string): Story<C> {
    const read = this.places.docs.get(resourceId);
    return {
      key: this.keyOfResource.get(resourceId) as string as StoryKey<C> | undefined,
      name,
      resourceId,
      ...(read?.doc === undefined ? {} : { doc: read.doc }),
      ...(read && { loops: storyLoops(read.meta) }),
    };
  }

  /**
   * A defeat's answer nets the blow and the recovery into one gain (6 Health, beaten, woken with 50: "+44").
   * Tell them apart: the blow took what was left, then the stat was set back.
   */
  private toldApart(result: ActionResult<C>, before: { readonly [stat: string]: { readonly value: number } | undefined } | undefined): ActionResult<C> {
    if (!result.place || !before) return result;
    const me = this.store.confirmed.playerCharInvGuid;
    const stats = result.stats.flatMap((change): StatChange<C>[] => {
      const had = before[change.stat]?.value;
      if (change.of !== me || change.delta <= 0 || had === undefined) return [change];
      return [
        { ...change, delta: -had },
        { ...change, delta: had + change.delta, restored: true },
      ];
    });
    return { ...result, stats };
  }

  private statChanges(rows: readonly InventoryChange[]): StatChange<C>[] {
    return rows.flatMap(row =>
      row.tags.flatMap(tag => {
        const stat = this.statOf(tag);
        return stat && tag.qtyChg ? [{ stat, delta: tag.qtyChg, of: row.inventoryGuid, name: this.nameOf(row) }] : [];
      }),
    );
  }

  private finished(rows: readonly InventoryChange[]): Pick<Item<C>, 'key' | 'name' | 'level'>[] {
    const over = new Map(
      rows
        .filter(row => row.status === EntityStatus.Completed && FINISHABLE.includes(row.rscType))
        .map(row => [row.inventoryGuid, { key: this.keyOfLevel.get(row.resourceLevelId), name: this.nameOf(row), level: this.levelOf(row) }]),
    );
    return [...over.values()];
  }

  /**
   * One entry per resource, bag and places apart: an answer can touch several stacks of the same thing. What an action makes
   * lies where it was `startedIn`: after a reload nothing else tells that this is a place.
   */
  private changes(rows: readonly InventoryChange[], startedIn: Guid): Change<C>[] {
    const { confirmed } = this.store;
    const isPlace = (guid: Guid | undefined): boolean =>
      !!guid && (guid === confirmed.locationInvGuid || guid === startedIn || this.places.known.has(guid));
    const merged = new Map<string, { key: ResourceKey<C> | undefined; name: string; delta: number; at?: 'place'; leveledUpTo?: number }>();
    for (const row of rows) {
      if (row.inShop || (!row.qtyChg && !row.leveledUpTo)) continue; // a shop's stock is not the player's
      if (row.status === EntityStatus.Draft) continue; // a building site; the finished building is reported when it stands
      const here = isPlace(row.parentInvGuid) && row.inventoryGuid !== confirmed.playerCharInvGuid;
      const id = `${row.rscId || row.resourceLevelId}${here ? '@' : ''}`;
      const at = here ? { at: 'place' as const } : {};
      const entry = merged.get(id) ?? { key: this.keyOfLevel.get(row.resourceLevelId), name: this.nameOf(row), delta: 0, ...at };
      entry.delta += row.qtyChg ?? 0;
      if (row.leveledUpTo) entry.leveledUpTo = row.leveledUpTo;
      merged.set(id, entry);
    }
    return [...merged.values()];
  }

  private count(resource: ResourceKey<C>): number {
    const { shown } = this.store;
    return shown
      .rows(i => i.parentInvGuid === shown.playerCharInvGuid && this.keyOfLevel.get(i.resourceLevelId) === resource)
      .reduce((sum, i) => sum + amount(i), 0);
  }

  private list(where: Where): Item<C>[] {
    const { index, shown } = this.store;
    const { playerCharInvGuid, locationInvGuid } = shown;
    let rows: Inventory[];
    if (where === 'shop') rows = buyList(shown, index);
    else if (where === 'player') rows = shown.rows(i => i.parentInvGuid === playerCharInvGuid);
    else {
      rows = shown.rows(
        i => i.parentInvGuid === locationInvGuid && !!locationInvGuid && !i.inShop && i.inventoryGuid !== playerCharInvGuid,
      );
    }
    return rows.map(i => this.item(i, where, shown));
  }

  private contents(chest: Guid): Item<C>[] {
    const { index, shown } = this.store;
    const row = shown.row(this.real(chest));
    if (!row || !isUsableChest(row, shown, index)) return [];
    return shown.rows(i => i.parentInvGuid === row.inventoryGuid && !i.inShop).map(i => this.item(i, 'chest', shown));
  }

  private playerIn(at: Snapshot): Item<C> | undefined {
    const row = at.row(at.playerCharInvGuid);
    return row && this.item(row, 'player', at);
  }

  private item(i: Inventory, where: Where | 'chest', at: Snapshot): Item<C> {
    const { index } = this.store;
    const tags = i.tags.flatMap(t => {
      const stat = this.statOf(t);
      return stat ? [[stat, this.statIn(t)] as const] : [];
    });
    const worn = wornIn(i, at, index);
    const stands = !!i.parentInvGuid && i.parentInvGuid === at.locationInvGuid && i.inventoryGuid !== at.playerCharInvGuid;
    return {
      id: i.inventoryGuid,
      level: this.levelOf(i),
      where,
      ...this.look(i),
      ...(stands ? this.standing(i) : {}),
      ...(where === 'place' && isMovable('pickUp', i, index) ? { canPickUp: true as const } : {}),
      ...(where === 'place' && isMovable('move', i, index) ? { canMove: true as const } : {}),
      ...(where === 'player' && isMovable('drop', i, index) ? { canDrop: true as const } : {}),
      ...(where === 'player' && isMovable('put', i, index) ? { canPut: true as const } : {}),
      ...(where === 'chest' && isMovable('take', i, index) ? { canTake: true as const } : {}),
      ...(canEquip(i, at, index) ? { canEquip: true as const } : {}),
      ...(worn === undefined ? {} : { slot: this.slotNamed(worn) }),
      ...(isUsableChest(i, at, index)
        ? { chest: { used: spaceUsed(i.inventoryGuid, 'chest', at.items, index), cap: index.level(i.resourceLevelId)?.cap ?? 0 } }
        : {}),
      ...(i.status === EntityStatus.Completed && FINISHABLE.includes(i.rscType) ? { done: true as const } : {}),
      ...(tags.length > 0 ? { stats: Object.fromEntries(tags) as Item<C>['stats'] } : {}),
      ...(i.pending ? { pending: true as const } : {}),
    };
  }

  private statIn({ value, max, base, sources }: ResourceTagDef): Stat<C> {
    return {
      value,
      max,
      ...(base === undefined ? {} : { base }),
      ...(sources && {
        sources: sources.map(s => ({ id: s.inventoryGuid, key: this.keyOfLevel.get(s.resourceLevelId), name: this.nameOf(s), value: s.value })),
      }),
    };
  }

  private readonly levelOf = (i: Inventory): number => this.store.index.level(i.resourceLevelId)?.level ?? i.lvl;

  private statOf(tag: ResourceTagDef): StatKey<C> | undefined {
    return (Object.keys(this.contract.stats) as StatKey<C>[]).find(key => this.contract.stats[key].tagId === tag.tagId);
  }

  /** Takes something that lies at the current place into the bag: all of the stack, or `quantity` of it. */
  pickUp(item: Item<C> | string, options: { quantity?: number } = {}): Promise<ActionResult<C>> {
    return this.transfer({ kind: 'pickUp', item: idOf(item), quantity: options.quantity });
  }

  /**
   * Leaves something from the bag at the current place: all of the stack, or `quantity` of it. In a 3D game `at` says where,
   * relative to the place, as `placement` does; `fromThree` of `@multibit/sdk/coords` makes such a spot. Without it the thing
   * lies there without a position. What is dropped at a spot never joins another stack.
   */
  drop(item: Item<C> | string, { quantity, at }: { quantity?: number; at?: LocalSpot } = {}): Promise<ActionResult<C>> {
    return this.transfer({ kind: 'drop', item: idOf(item), quantity }, at);
  }

  /**
   * Puts something that stands at the current place on another spot there, the whole stack. Without a `yaw` it keeps its turn.
   * Only in a 3D game, and for what has `canMove`. The result has no `changes`. Safe to call again after an error: it
   * says how it should be, so it cannot happen twice.
   */
  move(item: Item<C> | string, at: LocalSpot): Promise<ActionResult<C>> {
    return this.transfer({ kind: 'move', item: idOf(item) }, at);
  }

  /**
   * Takes the position away from something at the current place. It stays there, without a `placement`. Only in a 3D game.
   * As with `move`, the result has no `changes`, and it is safe to call again after an error.
   */
  unplace(item: Item<C> | string): Promise<ActionResult<C>> {
    return this.transfer({ kind: 'unplace', item: idOf(item) });
  }

  /** Stores something from the bag in a chest at the place or in the bag: all of the stack, or `quantity` of it. */
  put(item: Item<C> | string, chest: Item<C> | string, options: { quantity?: number } = {}): Promise<ActionResult<C>> {
    return this.transfer({ kind: 'put', item: idOf(item), chest: idOf(chest), quantity: options.quantity });
  }

  /** Moves something from a chest at the place or in the bag into the bag: all of the stack, or `quantity` of it. */
  take(item: Item<C> | string, options: { quantity?: number } = {}): Promise<ActionResult<C>> {
    return this.transfer({ kind: 'take', item: idOf(item), quantity: options.quantity });
  }

  /** These are transfers, not workflows: the row changes its parent, as in the built-in client. */
  private transfer(order: TransferOrder, at?: Spot): Promise<ActionResult<C>> {
    return attempt(() => {
      const { kind, item, chest, quantity } = order;
      assertQuantity(quantity ?? 1);
      if (!this.is3d && (at || isWithin(kind))) throw new BackendError('precondition', 'This is not a 3D game.');
      const point = at || kind === 'move' ? pointOf(at) : undefined;
      const guid = newGuid();
      return this.submit(
        this.fromHere(view => this.planMove({ ...order, point, item: this.real(item), chest: this.real(chest) }, view, guid), kind === 'drop' || !!point, !!point),
        () => (this.optimistic ? undefined : item),
        [kind, item],
      );
    });
  }

  private planMove(order: TransferOrder, at: Snapshot, guid: Guid): Sending<C> | Reason {
    const { index } = this.store;
    const ready = planTransfer(order, at, index, row => this.nameOf(row), guid);
    if ('code' in ready) return ready;
    const { request } = ready;
    return this.sending(
      () => this.backend.startProcess(request),
      true,
      answer => {
        const refused = transferRefusal(answer);
        if (!refused) {
          if (answer.replayed) return this.reread().then(() => this.found(ready, at, true)!);
          this.landed(ready, answer.changes);
          return this.accept(answer, request.quantity, ready);
        }
        return this.outOfDate(refused); // nothing moved
      },
      () => this.found(ready, at),
      true,
      shown => predictTransfer(shown, ready, index),
    );
  }

  /**
   * The result of a move whose answer was lost, when the save tells that it happened: what was moved is gone, or less. When
   * it was to stay at the place: it stands where it should. `before` is what the move was checked against. With `isKnown` the
   * server has said that it happened.
   */
  private found(ready: ReadyTransfer, before: Snapshot, isKnown?: boolean): ActionResult<C> | undefined {
    const { confirmed } = this.store;
    const { row, request } = ready;
    const { quantity, destParentInvGuid: to } = request;
    const now = confirmed.row(row.inventoryGuid);
    const stays = to === row.parentInvGuid;
    const isMissing = !now || now.parentInvGuid !== row.parentInvGuid;
    if (!isKnown) {
      if (stays ? isMissing || !standsAt(now, request) : !isMissing && now.quantity > row.quantity - quantity) return undefined;
      if (!confirmed.row(row.parentInvGuid ?? '')) return undefined; // somewhere else by now, where it cannot be seen
    }
    // Others of its kind can be there, and only one of them is where the request says. At a point it is always a new one.
    this.landed(ready, confirmed.items.filter(i => !this.is3d || (standsAt(i, request) && !(request.locX !== undefined && before.held(i.inventoryGuid)))));
    const { playerCharInvGuid: parentInvGuid } = confirmed;
    const changes = stays ? [] : [{ ...row, parentInvGuid, qtyChg: to === parentInvGuid ? quantity : -quantity }];
    return this.result({ ...request, status: EntityStatus.Awarded, changes } as Process, quantity, undefined, changes, ready);
  }

  /** Remembers which stack a move ended up in, for whoever has the id it was shown with. */
  private landed({ row, request }: ReadyTransfer, rows: readonly Inventory[]): void {
    const stack = rows.find(
      r => r.parentInvGuid === request.destParentInvGuid && r.resourceLevelId === row.resourceLevelId && r.inventoryGuid !== row.inventoryGuid,
    );
    if (stack) this.ids.set(request.processGuid, stack.inventoryGuid);
  }

  /**
   * The slots of the player's character at its level, with what is worn in them and what in the bag fits. Makes no request.
   */
  slots(): Slot<C>[] {
    const { index, shown } = this.store;
    return slotsOf(shown, index).map(slot => ({
      ...this.slotNamed(slot.tagId),
      count: slot.count,
      worn: slot.worn.map(i => this.item(i, 'player', shown)),
      fits: shown.rows(i => canEquip(i, shown, index, [slot])).map(i => this.item(i, 'player', shown)),
    }));
  }

  /**
   * Puts something from the bag on: in `slot`, or in the first free slot it fits. A full slot is refused, never swapped.
   * What it does to the player is in `save.player.stats` after the call; `changes` and `stats` of the result are empty.
   * Safe to call again after an error: it says how it should be, so it cannot happen twice.
   */
  equip(item: Item<C> | string, slot?: SlotKey<C>): Promise<ActionResult<C>> {
    return attempt(() => {
      const { slots } = this.contract;
      if (slot !== undefined && !(slots && own(slots, slot))) {
        throw new BackendError('precondition', `"${slot}" is not a slot of this contract.`);
      }
      const tagId = slot && slots?.[slot].tagId;
      return this.wear('equip', idOf(item), (id, at) => planEquip(id, tagId, at, this.store.index));
    });
  }

  /**
   * Takes off something the player wears. It stays in the bag. Moving it out of the bag takes it off too. As with `equip`, the
   * result has no `changes`, and it is safe to call again after an error.
   */
  unequip(item: Item<C> | string): Promise<ActionResult<C>> {
    return this.wear('unequip', idOf(item), (id, at) => planUnequip(id, at, this.store.index));
  }

  private wear(call: 'equip' | 'unequip', item: string, plan: (id: Guid, at: Snapshot) => ReadySlot | Reason): Promise<ActionResult<C>> {
    return this.submit(
      at => {
        const ready = plan(this.real(item), at);
        if ('code' in ready) return ready;
        const { row, slotTagId } = ready;
        const done: ActionResult<C> = { status: 'awarded', ...nothing, quantity: 1 };
        return this.sending(
          () => this.backend.setSlot(row, slotTagId),
          true,
          async (rows, again) => {
            const place = this.store.confirmed.locationInvGuid;
            this.store.applyRows(rows);
            // A repeat changed nothing, so its answer can lack the player's row: then all is read.
            await this.followPlayer(place, again);
            return done;
          },
          () => {
            const now = this.store.confirmed.row(row.inventoryGuid);
            if (now?.slotTagId === slotTagId) return done; // what is gone is not worn either
            return now ? undefined : failed(NOT_CARRIED);
          },
          true,
          shown => predictSlot(shown, ready),
        );
      },
      () => (this.optimistic ? undefined : item),
      [call, item],
    );
  }

  private slotNamed(tagId: number): Pick<Slot<C>, 'key' | 'name'> {
    const { slots = {} } = this.contract;
    const key = Object.keys(slots).find(k => slots[k].tagId === tagId);
    return { key: key as SlotKey<C> | undefined, name: this.store.index.tag(tagId)?.name || slots[key ?? '']?.name || '' };
  }

  private look(i: Inventory): Pick<Item<C>, 'key' | 'name' | 'quantity' | 'imageUrl' | 'clientData'> {
    const { index } = this.store;
    const level = index.level(i.resourceLevelId);
    const imageUrl = i.imgPath ?? level?.imgPath ?? index.resource(level?.resourceId ?? -1)?.imgPath;
    const clientData = (this.itemKeeper.get(i.inventoryGuid) ?? { value: i.clientData }).value ?? undefined;
    return {
      key: this.keyOfLevel.get(i.resourceLevelId),
      name: this.nameOf(i),
      quantity: amount(i),
      ...(imageUrl ? { imageUrl } : {}),
      ...(clientData === undefined ? {} : { clientData }),
    };
  }

  private standing(i: Parameters<typeof placementOf>[0]): { placement?: Placement } {
    return compact({ placement: placementOf(i, this.is3d) });
  }

  private stat(stat: StatKey<C>): number {
    if (!own(this.contract.stats, stat)) throw new BackendError('precondition', `"${stat}" is not a stat of this contract.`);
    const { tagId } = this.contract.stats[stat];
    const { shown } = this.store;
    return shown.row(shown.playerCharInvGuid)?.tags.find(t => t.tagId === tagId)?.value ?? 0;
  }

  private nameOf(row: { name?: string; resourceLevelId: number }): string {
    const level = this.store.index.level(row.resourceLevelId);
    return row.name || level?.name || this.store.index.resource(level?.resourceId ?? -1)?.name || '';
  }
}

/** The server marks unlimited stock with a negative quantity. */
const amount = (i: { quantity: number }): number => (i.quantity < 0 ? Infinity : i.quantity);

/** Tells whether a place is the one that is meant: by its `id` when that is given, else by its key. */
const matching = (wanted: string | { readonly id?: string; readonly key?: string }): ((id: string | undefined, key: string | undefined) => boolean) => {
  const { id: wantedId, key: wantedKey } = typeof wanted === 'string' ? { id: undefined, key: wanted } : wanted;
  return (id, key) => (wantedId ? id === wantedId : !!key && key === wantedKey);
};

const idOf = (item: { readonly id: string } | string): string => (typeof item === 'string' ? item : item.id);

/** What can be finished and stays in the save as a row. */
const FINISHABLE: readonly ResourceType[] = [ResourceType.Quest, ResourceType.Achievement, ResourceType.Enemy];

/** Mistakes in a call reject its promise; nothing is thrown at the caller. */
function attempt<T>(call: () => Promise<T>): Promise<T> {
  try {
    return call();
  } catch (e) {
    return Promise.reject(e);
  }
}

function assertQuantity(quantity: number): void {
  if (!Number.isInteger(quantity) || quantity < 1) throw new BackendError('precondition', 'quantity must be a whole number of at least 1.');
}

/** Beaten, and not awake again. */
const isBeaten = (at: Snapshot): boolean => at.row(at.playerCharInvGuid)?.status === EntityStatus.Completed;

const isRefusal = (e: unknown): e is BackendError => e instanceof BackendError && e.kind === 'rejected';

/** A 400 without a code. For a move or a change of slot it is a failure while saving or after, so it may have happened; for a start it is a refusal. */
const isUnclear = (isMove: boolean, e: unknown): boolean =>
  isMove && isRefusal(e) && e.status === 400 && !e.code;

/** The server may have acted although its answer never came. */
const isLost = (e: unknown): e is BackendError => e instanceof BackendError && ['unreachable', 'server', 'invalid-response'].includes(e.kind);

/** Worth another try. */
const isPassing = (e: unknown): boolean => isLost(e) || (isRefusal(e) && e.code === 'SaveBusy');

const reasonOf = ({ code, kind, message }: BackendError): Reason => ({ code: code ?? kind, message });

const unconfirmed = (kind: BackendErrorKind, status?: number): BackendError => new BackendError(kind, UNCONFIRMED.message, { ...UNCONFIRMED, status });

const nothing = { changes: [], stories: [], stats: [], finished: [] };

/** It is as it should be, and there is nothing to tell. */
const done = { status: 'awarded' as const, ...nothing, quantity: 1 };

/** Rows of an answer that only says what there is now, with by how much that changed. `before` is from before the answer. */
const withAmounts = (rows: readonly InventoryChange[], before: Snapshot): InventoryChange[] =>
  rows.map(row => {
    const known = before.row(row.inventoryGuid);
    const isNew = !known || (known.parentInvGuid !== row.parentInvGuid && row.inventoryGuid !== before.playerCharInvGuid);
    return { ...row, qtyChg: (row.status === EntityStatus.Deleted ? 0 : row.quantity) - (isNew ? 0 : known.quantity) };
  });

function failed<C extends GameContract>(reason: Reason): ActionResult<C> {
  return { status: 'failed', ...nothing, quantity: 0, reason: REASONS.get(reason.code) ?? reason };
}
