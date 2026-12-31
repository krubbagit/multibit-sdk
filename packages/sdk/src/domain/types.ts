// Domain types in the shape the API returns: camelCase, integer ids, GUIDs as strings, every
// server-nullable field optional (nulls are omitted on the wire). Deliberately narrow: only fields the
// SDK reads are declared.
//
// `jwtToken` is NOT part of any type here: the backend persists it and strips it.

import type {
  EntityStatus,
  ProcessType,
  ResourceType,
  SpecType,
  SysTriggerType,
  UiElementType,
  UiLocationType,
  WhichInventory,
  WorkflowType,
} from './enums.generated';

export type Guid = string;

export interface GameConfig {
  gameConfigId: number;
  organizationId: number;
  name: string;
  desc?: string;
  imgPath?: string;
  playerRscLvlId?: number;
  isTurnBased: boolean;
  /** Absent for a 2D game, and on a server that knows no other. */
  is3d?: true;
  hoursPerTurn: number;
  secPerHour: number;
  screenWidth: number;
  screenHeight: number;
  isPublic: boolean;
  pubLvl: number;
  uiDetails?: string;
  cssVars?: string;
  fontPath?: string;
  /** `uiDetails` parsed once; every tab flag defaults to true. */
  uiDetailsParsed: UiDetails;
  resources: ResourceDef[];
  tags: TagDef[];
  uiElements: UiElementDef[];
  startResources: readonly unknown[];
  connections: readonly unknown[];
}

// ---- Config tree (the server ClientResource / ClientResourceLevel / ClientWorkflow / ...) ----

/** A tag attached to a resource level (config) or carried by an inventory row. */
export interface ResourceTagDef {
  resourceTagId: number;
  tagId?: number;
  resourceLevelId?: number;
  value: number;
  /** The limit, with what items add. */
  max: number;
  /** On a row of a save only: the limit without items. Absent when nothing adds to it, as are `sources`. */
  base?: number;
  sources?: TagSource[];
  name?: string;
  group?: string;
  /** On a response row only: how much this answer changed `value`. Absent when it did not. */
  qtyChg?: number;
}

/** An item that changes the limit of a stat, and by how much. */
export interface TagSource {
  inventoryGuid: Guid;
  resourceLevelId: number;
  name?: string;
  value: number;
}

export interface WorkflowSpecDef {
  workflowSpecId: number;
  specType: SpecType;
  resourceLevelId?: number;
  quantity: number;
  tagId?: number;
  tagValue?: number;
  tagOperator?: string;
  isConsumed: boolean;
  whichInv: WhichInventory;
  chance: number;
  max?: number;
  calcFromRscLvlId?: number;
  resourceName?: string;
  tagName?: string;
  tagGroup?: string;
}

export interface WorkflowDef {
  workflowGuid: Guid;
  resourceLevelId: number;
  name: string;
  workflowType: WorkflowType;
  status: EntityStatus;
  durationSecs: number;
  durationTurns: number;
  cooldown: number;
  sysTrigger: SysTriggerType;
  autoExec: boolean;
  autoAward: boolean;
  quickAction: boolean;
  /** Where a navigation item's Travel goes. The server applies it; a request never carries it. */
  destNodeId?: number;
  destNodeName?: string;
  /** Wire `workflowSpecs`. */
  specs: WorkflowSpecDef[];
}

export interface ResourceLevelDef {
  resourceLevelId: number;
  resourceId: number;
  level: number;
  name?: string;
  description?: string;
  cap: number;
  rscType: ResourceType;
  isUnique: boolean;
  imgPath?: string;
  workflows: WorkflowDef[];
  tags: ResourceTagDef[];
  /** What a character gains places for at this level. Those of the levels below it count too. */
  slots?: SlotDef[];
}

/** Places to wear something. An item fits when it has the tag. */
export interface SlotDef {
  tagId: number;
  count: number;
  name?: string;
}

/** Parsed from the wire `meta` JSON string; bad JSON becomes `undefined` on the resource. */
export interface ResourceMeta {
  canTx?: number;
  noDrop?: number;
  canDrag?: number;
  readonly [key: string]: unknown;
}

export interface ResourceDef {
  resourceId: number;
  name: string;
  rscType: ResourceType;
  isUnique: boolean;
  meta?: ResourceMeta;
  invSpace?: number;
  imgPath?: string;
  /** Tags of the component itself, which count at each of its levels. */
  tags?: ResourceTagDef[];
  levels: ResourceLevelDef[];
}

export interface TagDef {
  tagId: number;
  name: string;
  group?: string;
}

export interface UiElementDef {
  uiElementId: number;
  type: UiElementType;
  loc: UiLocationType;
  resourceId?: number;
  label?: string;
  imgPath?: string;
  sort: number;
}

export interface UiDetails {
  showBuyTab: boolean;
  showSellTab: boolean;
  showBuildTab: boolean;
}

/** A place on a map. */
export interface PlaceNode {
  nodeId: number;
  /** False when the game picks the location at random. */
  isFixed: boolean;
  /** The location it always is. A random one has none. */
  resourceId?: number;
  name?: string;
  /** Of a 3D game, in metres and degrees; 0 when not set. */
  origin: { x: number; y: number; z: number };
  yaw: number;
  size?: { x: number; y: number; z: number };
  /** The picture it has on the map, when the designer gave it one. */
  imgPath?: string;
  /** The place's own row in the open save. Absent while the player has never entered its map. */
  inventory?: Inventory;
}

/** A place as drawn in the editor: what stands there when a game starts. Holds nothing of any save. */
export interface PlaceScene {
  resourceId: number;
  name: string;
  imgPath?: string;
  items: ({ resourceId: number; name?: string; quantity: number; imgPath?: string } & Pick<Inventory, 'x' | 'y' | 'z' | 'rot' | 'sc' | 'fx' | 'startRscId'>)[];
}

/** A story as the editor saved it: what a player of stories needs. It is shared between reads, so copy it before changing it. */
export interface StoryDoc {
  readonly resourceId: number;
  /** The document the story editor wrote, parsed and otherwise untouched. Undefined when it cannot be parsed. */
  readonly doc: unknown;
  /** How it is shown. */
  readonly meta: StoryMeta;
}

/** How a story is shown, named as the built-in player names it. What the designer did not set is not there. */
export interface StoryMeta {
  /** Width divided by height, when it has a shape of its own. */
  readonly storyAspectRatio?: number;
  /** Without a shape of its own: 1 fills the screen, else it has the shape of the game. */
  readonly stageFit?: number;
  /** Taps do not reach the game under it. */
  readonly blockTaps?: boolean;
  /** Paints `overlayBg`, a CSS colour, behind it. */
  readonly addBg?: boolean;
  readonly overlayBg?: string;
  /** Hides the skip button. */
  readonly hSkip?: 1;
  /** Hides the countdown. */
  readonly hTime?: 1;
  /** Depth, -5 to 20. Below 0 it is behind what stands in the place. */
  readonly layer?: number;
  /** Moves and zooms with the place. */
  readonly sceneAnchored?: boolean;
  /** 0 plays once, 1 repeats without end, 2 plays `loopCount` times. */
  readonly loopMode?: number;
  readonly loopCount?: number;
  /** Pauses other stories and the music. Not set is not false: a story that does not repeat does so then. */
  readonly exclusive?: boolean;
}

/** A story that plays when the player arrives at a place. */
export interface LocationStory {
  resourceId: number;
  name: string;
  once: boolean;
  loops: boolean;
}

/** A choice the player made in a story. The server gives what the stored story says there; the rest only has to match it. */
export interface StoryChoiceRequest {
  storyResourceId: number;
  layerIndex: number;
  actionIndex: number;
  /** 0 gives something, 1 goes on to another story, 2 leads to another place. */
  kind: 0 | 1 | 2;
  /** Id of a level of a component for kind 0 and 1, of a place on the map for 2. */
  targetId: number;
}

export interface StoryChoiceAnswer {
  /** It finished a story that was open, and so gave what the choice gives. */
  awarded: boolean;
  /** There was no open story to finish, as when the same choice was sent before. */
  replay: boolean;
  /** Every row of the player that changed, as it is now. They have no `qtyChg`: the server gives it for some of them only. */
  changes: InventoryChange[];
  /** The next story; without `inventoryGuid` the player did not get it. No `layerCount` when nobody wrote it. */
  next?: { resourceId: number; inventoryGuid?: Guid; layerCount?: number };
  travelNodeId?: number;
}

export interface GameState {
  gameStateId: number;
  gameConfigId: number;
  name?: string;
  currentTurn: number;
  playerCharInvGuid?: Guid;
  startLocInvGuid?: Guid;
  startLocNodeId?: number;
  imgPath?: string;
  simName?: string;
  inventory: Inventory[];
  processes: Process[];
  /** Where the player stood when it was saved last, by the node of the place. */
  position?: SavedPosition;
  /** What the page kept with the save. The server never reads it. */
  clientData?: unknown;
}

export interface SavedPosition {
  nodeId: number;
  x: number;
  y: number;
  /** 0 when missing, as `yaw`. */
  z?: number;
  yaw?: number;
}

export interface Inventory {
  inventoryGuid: Guid;
  resourceLevelId: number;
  quantity: number;
  rscType: ResourceType;
  rscId: number;
  lvl: number;
  parentInvGuid?: Guid;
  assignedToProcessGuid?: Guid;
  name?: string;
  imgPath?: string;
  /** As the server wrote them, null when it did not. Ask `placementOf` what they mean: that depends on the kind of game. */
  x: number | null;
  y: number | null;
  z?: number;
  /** Degrees. */
  rot?: number;
  sc?: number;
  /** Mirrored. */
  fx?: boolean;
  /** On the row of a place: which one it is. */
  nodeId?: number;
  ord: number;
  status: EntityStatus;
  /** A shop stack: for sale, not the player's to spend or see in the location list. */
  inShop: boolean;
  /** What the designer placed that this row comes from. Absent for what came into the game later. */
  startRscId?: number;
  slotTagId?: number;
  uiGroup?: string;
  /** The row's own tags (an awarded row carries copies of its level's tags). */
  tags: ResourceTagDef[];
  fullImgPath?: string;
  /** What a page keeps with a unique item, frozen. The game does not read it. */
  clientData?: unknown;
  /** Not from the server: this is what a call that is not answered yet is expected to make of it. */
  pending?: true;
}

/** Response delta: an inventory row changed by a process. */
export interface InventoryChange extends Inventory {
  qtyChg?: number;
  leveledUpTo?: number;
}

/** Server-written view of a process (a response, or an entry of `GameState.processes`). */
export interface Process {
  processGuid: Guid;
  status: EntityStatus;
  procType: ProcessType;
  workflowType?: WorkflowType;
  workflowGuid?: Guid;
  targetInvGuid: Guid;
  playerInvGuid: Guid;
  locationInvGuid: Guid;
  quantity: number;
  completedSeconds: number;
  totalSeconds: number;
  startTurn: number;
  totalTurns: number;
  remainingTurns?: number;
  currentTurn?: number;
  requiresUnpack: boolean;
  /** Wire `affectedInventory` on a response (requests use `inputs`). */
  changes: InventoryChange[];
  modifiedProcesses: Process[];
  /** Automatic actions the server started, resumed or ended by itself after this one. Absent when there are none. */
  autoProcesses?: Process[];
  errMsg?: string;
  /** Why the server refused a transfer. Older servers send only `errMsg`. */
  errCode?: string;
  /** The answer to a repeated request, when the server knows that it happened but not any more what it changed. */
  replayed?: true;
  warnMsg?: string;
  infoMsg?: string;
  buffedQuantity: number;
  buffedChance: number;
  /** `serverNow` parsed to epoch ms by the remote mapper. */
  serverNowMs?: number;
  /** `resumedAt` parsed to epoch ms by the remote mapper. */
  resumedAtMs?: number;
  /** `createdOn` parsed to epoch ms by the remote mapper (cooldown and timer maths). */
  createdOnMs?: number;
  /** Not from the server: shown ahead of the answer to its start. */
  pending?: true;
}

/**
 * Identity (user, organization) comes from the
 * JWT; `gameStateId` is deliberately not here: a backend owns its current game and the remote one
 * adds it to the Start/Advance body, because the server persists the process with it.
 */
export interface StartProcessRequest {
  /** Client-minted. */
  processGuid: Guid;
  workflowGuid?: Guid;
  workflowType?: WorkflowType;
  procType: ProcessType;
  targetInvGuid: Guid;
  playerInvGuid: Guid;
  locationInvGuid: Guid;
  destParentInvGuid?: Guid;
  /** The remote backend joins these with ','. */
  batchGuids?: Guid[];
  quantity: number;
  /** Where a transfer puts it, relative to the place. Decimals, `locZ` and `locRot` (degrees) only in a 3D game. */
  locX?: number;
  locY?: number;
  locZ?: number;
  locRot?: number;
  /** A transfer to where it is already, which takes its position away. */
  unplace?: boolean;
  targetNodeId?: number;
  isEnMv?: boolean;
  /**
   * Specific rows the player chose to use (e.g. the axe for a Harvest), as the store holds them. Full
   * rows, not references: the server echoes the request's input rows back and only updates the ones a
   * workflow modifies, so a sparse row would come back looking like a zero-quantity row.
   */
  inputs?: readonly Inventory[];
  /**
   * Display hints the built-in client pre-fills from the workflow (`durationSecs`, `durationTurns`, the current
   * turn). The server stores them but is authoritative.
   */
  totalSeconds?: number;
  totalTurns?: number;
  startTurn?: number;
}

export interface AdvanceProcessRequest {
  completedSeconds: number;
  userUnpacking: boolean;
}

export interface EndTurnResult {
  currentTurn: number;
  processes: Process[];
}

export interface NewGameOptions {
  name?: string;
  playerRscLvlId?: number;
}
