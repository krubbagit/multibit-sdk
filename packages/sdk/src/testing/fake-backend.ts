// Test double for GameBackend: every method is programmable and recorded in `calls`.
// `clockMs` makes the clock scriptable (undefined = real time); `observed` records `observe` calls.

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
} from '../domain';
import type { RefusedItems } from '../item-keeper';
import type { SavedParts } from '../keeper';
import type { AuthPort, BackendClock, GameBackend } from '../port';

export function sampleConfig(overrides: Partial<GameConfig> = {}): GameConfig {
  return {
    gameConfigId: 7,
    organizationId: 19,
    name: 'Sample Game',
    playerRscLvlId: 100,
    isTurnBased: false,
    hoursPerTurn: 1,
    secPerHour: 60,
    screenWidth: 1920,
    screenHeight: 1080,
    isPublic: false,
    pubLvl: 1,
    uiDetailsParsed: { showBuyTab: true, showSellTab: true, showBuildTab: true },
    resources: [],
    startResources: [],
    connections: [],
    uiElements: [],
    tags: [],
    ...overrides,
  };
}

export function sampleState(overrides: Partial<GameState> = {}): GameState {
  return {
    gameStateId: 42,
    gameConfigId: 7,
    name: 'My save',
    currentTurn: 0,
    playerCharInvGuid: 'player-guid',
    startLocInvGuid: 'loc-guid',
    startLocNodeId: 3,
    inventory: [],
    processes: [],
    ...overrides,
  };
}

export interface FakeBackendHandlers {
  getGameConfig(gameConfigId: number): Promise<GameConfig>;
  newGame(gameConfigId: number, opts?: NewGameOptions): Promise<GameState>;
  loadGame(gameStateId: number): Promise<GameState>;
  catchUp(): Promise<Process[]>;
  resetGame(gameStateId: number): Promise<GameState>;
  latestGame(gameConfigId: number): Promise<number | undefined>;
  saveState(gameStateId: number, body: string, isLast: boolean): Promise<SavedParts>;
  saveItems(gameStateId: number, body: string, isLast: boolean): Promise<RefusedItems>;
  startProcess(req: StartProcessRequest): Promise<Process>;
  advanceProcess(processGuid: Guid, req: AdvanceProcessRequest): Promise<Process>;
  endTurn(): Promise<EndTurnResult>;
  inventoryForLocation(locationInvGuid: Guid): Promise<Inventory[]>;
  setSlot(item: Inventory, slotTagId: number | undefined): Promise<Inventory[]>;
  storiesForLocation(locationInvGuid: Guid): Promise<StoryDoc[]>;
  story(resourceId: number): Promise<StoryDoc | undefined>;
  addOnceStory(playerInvGuid: Guid, resourceLevelId: number): Promise<Inventory>;
  chooseStory(request: StoryChoiceRequest): Promise<StoryChoiceAnswer>;
  locationStories(locationInvGuid: Guid): Promise<LocationStory[]>;
  mapsOfGame(gameConfigId: number): Promise<number[]>;
  mapOfNode(gameConfigId: number, nodeId: number): Promise<number>;
  nodesOfMap(mapId: number): Promise<PlaceNode[]>;
  scene(gameConfigId: number, nodeId: number): Promise<PlaceScene>;
}

export class FakeBackend implements GameBackend {
  readonly id = 'fake';
  readonly baseUrl = 'https://fake.test/api';
  /** Scripted epoch ms for `clock.now()`; undefined = real time. */
  clockMs: number | undefined;
  /** Every `clock.observe` argument, in order. */
  readonly observed: (number | undefined)[] = [];
  readonly clock: BackendClock = {
    now: () => this.clockMs ?? Date.now(),
    observe: ms => {
      this.observed.push(ms);
    },
  };

  /** Names of session methods called, in order (arguments in `callArgs`). */
  readonly calls: string[] = [];
  readonly callArgs: unknown[][] = [];
  clearCalls = 0;
  credentials: boolean;
  handlers: FakeBackendHandlers;

  readonly auth: AuthPort = {
    hasCredentials: () => this.credentials,
    clear: () => {
      this.clearCalls++;
      this.credentials = false;
    },
  };

  constructor(handlers: Partial<FakeBackendHandlers> = {}, opts: { credentials?: boolean } = {}) {
    this.credentials = opts.credentials ?? true;
    this.handlers = {
      getGameConfig: async id => sampleConfig({ gameConfigId: id }),
      newGame: async id => sampleState({ gameConfigId: id }),
      loadGame: async id => sampleState({ gameStateId: id }),
      catchUp: async () => [],
      resetGame: async id => sampleState({ gameStateId: id + 1 }),
      latestGame: async () => undefined,
      saveState: async () => ({ positionSaved: true, clientDataSaved: true }),
      saveItems: async () => ({ refused: [] }),
      startProcess: async () => {
        throw new Error('FakeBackend: no startProcess handler scripted');
      },
      advanceProcess: async () => {
        throw new Error('FakeBackend: no advanceProcess handler scripted');
      },
      endTurn: async () => ({ currentTurn: 0, processes: [] }),
      inventoryForLocation: async () => [],
      setSlot: async () => {
        throw new Error('FakeBackend: no setSlot handler scripted');
      },
      storiesForLocation: async () => [],
      story: async () => undefined,
      addOnceStory: async () => {
        throw new Error('FakeBackend: no addOnceStory handler scripted');
      },
      chooseStory: async () => {
        throw new Error('FakeBackend: no chooseStory handler scripted');
      },
      locationStories: async () => [],
      mapsOfGame: async () => [],
      mapOfNode: async () => {
        throw new Error('FakeBackend: no mapOfNode handler scripted');
      },
      nodesOfMap: async () => [],
      scene: async () => {
        throw new Error('FakeBackend: no scene handler scripted');
      },
      ...handlers,
    };
  }

  private record(name: string, args: unknown[]): void {
    this.calls.push(name);
    this.callArgs.push(args);
  }

  getGameConfig(gameConfigId: number): Promise<GameConfig> {
    this.record('getGameConfig', [gameConfigId]);
    return this.handlers.getGameConfig(gameConfigId);
  }
  newGame(gameConfigId: number, opts?: NewGameOptions): Promise<GameState> {
    this.record('newGame', [gameConfigId, opts]);
    return this.handlers.newGame(gameConfigId, opts);
  }
  loadGame(gameStateId: number): Promise<GameState> {
    this.record('loadGame', [gameStateId]);
    return this.handlers.loadGame(gameStateId);
  }
  catchUp(): Promise<Process[]> {
    this.record('catchUp', []);
    return this.handlers.catchUp();
  }

  resetGame(gameStateId: number): Promise<GameState> {
    this.record('resetGame', [gameStateId]);
    return this.handlers.resetGame(gameStateId);
  }
  latestGame(gameConfigId: number): Promise<number | undefined> {
    this.record('latestGame', [gameConfigId]);
    return this.handlers.latestGame(gameConfigId);
  }
  saveState(gameStateId: number, body: string, isLast: boolean): Promise<SavedParts> {
    this.record('saveState', [gameStateId, body, isLast]);
    return this.handlers.saveState(gameStateId, body, isLast);
  }
  saveItems(gameStateId: number, body: string, isLast: boolean): Promise<RefusedItems> {
    this.record('saveItems', [gameStateId, body, isLast]);
    return this.handlers.saveItems(gameStateId, body, isLast);
  }
  startProcess(req: StartProcessRequest): Promise<Process> {
    this.record('startProcess', [req]);
    return this.handlers.startProcess(req);
  }
  advanceProcess(processGuid: Guid, req: AdvanceProcessRequest): Promise<Process> {
    this.record('advanceProcess', [processGuid, req]);
    return this.handlers.advanceProcess(processGuid, req);
  }
  endTurn(): Promise<EndTurnResult> {
    this.record('endTurn', []);
    return this.handlers.endTurn();
  }
  inventoryForLocation(locationInvGuid: Guid): Promise<Inventory[]> {
    this.record('inventoryForLocation', [locationInvGuid]);
    return this.handlers.inventoryForLocation(locationInvGuid);
  }
  setSlot(item: Inventory, slotTagId: number | undefined): Promise<Inventory[]> {
    this.record('setSlot', [item, slotTagId]);
    return this.handlers.setSlot(item, slotTagId);
  }
  storiesForLocation(locationInvGuid: Guid): Promise<StoryDoc[]> {
    this.record('storiesForLocation', [locationInvGuid]);
    return this.handlers.storiesForLocation(locationInvGuid);
  }
  story(resourceId: number): Promise<StoryDoc | undefined> {
    this.record('story', [resourceId]);
    return this.handlers.story(resourceId);
  }
  addOnceStory(playerInvGuid: Guid, resourceLevelId: number): Promise<Inventory> {
    this.record('addOnceStory', [playerInvGuid, resourceLevelId]);
    return this.handlers.addOnceStory(playerInvGuid, resourceLevelId);
  }
  chooseStory(request: StoryChoiceRequest): Promise<StoryChoiceAnswer> {
    this.record('chooseStory', [request]);
    return this.handlers.chooseStory(request);
  }
  locationStories(locationInvGuid: Guid): Promise<LocationStory[]> {
    this.record('locationStories', [locationInvGuid]);
    return this.handlers.locationStories(locationInvGuid);
  }
  mapsOfGame(gameConfigId: number): Promise<number[]> {
    this.record('mapsOfGame', [gameConfigId]);
    return this.handlers.mapsOfGame(gameConfigId);
  }
  mapOfNode(gameConfigId: number, nodeId: number): Promise<number> {
    this.record('mapOfNode', [gameConfigId, nodeId]);
    return this.handlers.mapOfNode(gameConfigId, nodeId);
  }
  nodesOfMap(mapId: number): Promise<PlaceNode[]> {
    this.record('nodesOfMap', [mapId]);
    return this.handlers.nodesOfMap(mapId);
  }
  scene(gameConfigId: number, nodeId: number): Promise<PlaceScene> {
    this.record('scene', [gameConfigId, nodeId]);
    return this.handlers.scene(gameConfigId, nodeId);
  }
}
