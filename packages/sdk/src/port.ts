// The GameBackend port: the one seam between the SDK's client and wherever the game runs.
// RemoteBackend implements it over HTTP; FakeBackend implements it for tests.

import type {
  AdvanceProcessRequest,
  EndTurnResult,
  GameConfig,
  GameState,
  Guid,
  Inventory,
  LocationStory,
  NewGameOptions,
  PlaceNode,
  PlaceScene,
  Process,
  StartProcessRequest,
  StoryChoiceAnswer,
  StoryChoiceRequest,
  StoryDoc,
} from './domain';
import type { RefusedItems } from './item-keeper';
import type { SavedParts } from './keeper';

/** The one source of "now" for timers. UI timers use this, never `Date.now()`. */
export interface BackendClock {
  /** Epoch ms on the AUTHORITY's clock. */
  now(): number;
  /** Update the skew from a server timestamp. `undefined` is ignored. */
  observe(serverNowMs: number | undefined): void;
}

export interface AuthPort {
  hasCredentials(): boolean;
  clear(): void;
}

export interface SessionApi {
  getGameConfig(gameConfigId: number): Promise<GameConfig>;
  newGame(gameConfigId: number, opts?: NewGameOptions): Promise<GameState>;
  loadGame(gameStateId: number): Promise<GameState>;
  /** Remote: GET Processes/updateProcesses. The game state comes from the (swapped) token. */
  catchUp(): Promise<Process[]>;
  /** Deletes the save and starts a fresh one of the same game; the new save has a new id. */
  resetGame(gameStateId: number): Promise<GameState>;
  /** Id of the caller's most recent runnable save of a game, or undefined when there is none. */
  latestGame(gameConfigId: number): Promise<number | undefined>;
  /**
   * Keeps the position and the client data that are in `body` (JSON) with a save, and leaves the other as it is. The request
   * is made in the same step. With `isLast` it outlives the page.
   */
  saveState(gameStateId: number, body: string, isLast: boolean): Promise<SavedParts>;
  /** Keeps the client data of the items that are in `body` (JSON), and tells which it did not. Otherwise as `saveState`. */
  saveItems(gameStateId: number, body: string, isLast: boolean): Promise<RefusedItems>;
}

export interface ProcessApi {
  startProcess(req: StartProcessRequest): Promise<Process>;
  advanceProcess(processGuid: Guid, req: AdvanceProcessRequest): Promise<Process>;
  endTurn(): Promise<EndTurnResult>;
}

export interface WorldApi {
  inventoryForLocation(locationInvGuid: Guid): Promise<Inventory[]>;
  /**
   * Puts an item on in a slot, or takes it off with undefined. Gives every row that changed: the item, and the wearer when a
   * limit of its stats can have changed. The request says how it should be, so sending it twice does no harm.
   */
  setSlot(item: Inventory, slotTagId: number | undefined): Promise<Inventory[]>;
  /** Documents of the stories that can start at a place, and of those that their choices lead to. */
  storiesForLocation(locationInvGuid: Guid): Promise<StoryDoc[]>;
  /** One story by the id of its component, or undefined when it has none. */
  story(resourceId: number): Promise<StoryDoc | undefined>;
  /**
   * Records that the player has begun a story that plays on the first arrival at a place, and gives its row. One that was
   * recorded before is answered with the row there is, so sending it twice does no harm.
   */
  addOnceStory(playerInvGuid: Guid, resourceLevelId: number): Promise<Inventory>;
  /** Settles a choice in a story. A repeat gives nothing and tells the same next story or place. */
  chooseStory(request: StoryChoiceRequest): Promise<StoryChoiceAnswer>;
  /** Which stories play on arrival, in order. */
  locationStories(locationInvGuid: Guid): Promise<LocationStory[]>;
  mapsOfGame(gameConfigId: number): Promise<number[]>;
  mapOfNode(gameConfigId: number, nodeId: number): Promise<number>;
  nodesOfMap(mapId: number): Promise<PlaceNode[]>;
  scene(gameConfigId: number, nodeId: number): Promise<PlaceScene>;
}

export interface GameBackend extends SessionApi, ProcessApi, WorldApi {
  /** Diagnostics and logging only. */
  readonly id: string;
  /** The API root, without a slash at the end. For what the page loads by itself, such as the pictures of a story. */
  readonly baseUrl: string;
  readonly clock: BackendClock;
  readonly auth: AuthPort;
}
