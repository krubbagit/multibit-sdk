// RemoteBackend: the GameBackend port over the MultiBit HTTP API.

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
import { BackendError } from './errors';
import type { RefusedItems } from './item-keeper';
import type { SavedParts } from './keeper';
import type { AuthPort, BackendClock, GameBackend } from './port';
import { createRemoteClock } from './clock';
import { PLAY_TIMEOUT_MS, createRemoteHttp, type RemoteHttp, type TokenStore } from './http';
import { checkToken } from './token-check';
import {
  cacheableWireProcess,
  dropInputEchoes,
  latestServerNow,
  mapEndTurn,
  mapGameState,
  mapInventory,
  mapProcess,
  mapSlotAnswer,
  toWireAdvance,
  toWireSlot,
  toWireStart,
  wireProcessesIn,
} from './wire';
import { mapGameConfig } from './wire-config';
import { mapIdOf, mapScene, readLocationStories, readMapIds, readNodes, readStory, readStoryDocs, sendStoryChoice } from './wire-places';

export interface RemoteBackendOptions {
  baseUrl: string;
  fetchImpl?: typeof fetch;
  tokens: TokenStore;
  /** Local clock source for skew maths; injectable for tests. */
  nowFn?: () => number;
}

export class RemoteBackend implements GameBackend {
  readonly id = 'remote';
  readonly baseUrl: string;
  readonly clock: BackendClock;
  readonly auth: AuthPort;

  private readonly http: RemoteHttp;
  /** playerRscLvlId of configs read in this instance, so `newGame` need not fetch twice. */
  private readonly knownPlayerLevel = new Map<number, number | undefined>();
  /**
   * Last known wire view of each process this instance has seen. The server echoes the PUT body
   *, so an advance must carry the process's own fields; the port stays
   * backend-neutral by keeping them here. Wire processes only, never the token.
   */
  private readonly processCache = new Map<string, Record<string, unknown>>();
  /**
   * The game state of the most recent successful `loadGame` / `newGame`. The server persists a new
   * process with `dto.GameStateId`, so Start and Advance bodies must carry it;
   * the port's request types stay free of it because a local backend owns its single game.
   */
  private currentGameStateId: number | undefined;
  /** Counts the requests for a state. Only the newest may say which save the session is on. */
  private stateRequests = 0;

  constructor(options: RemoteBackendOptions) {
    this.http = createRemoteHttp({
      baseUrl: options.baseUrl,
      fetchImpl: options.fetchImpl,
      tokens: options.tokens,
    });
    this.baseUrl = this.http.baseUrl;
    this.clock = createRemoteClock(options.nowFn);
    const tokens = this.http.tokens;
    this.auth = {
      hasCredentials: () => !!tokens.get(),
      clear: () => tokens.clear(),
    };
  }

  async getGameConfig(gameConfigId: number): Promise<GameConfig> {
    const raw = await this.http.sendRequired<unknown>({
      method: 'GET',
      path: `/GameConfig/${gameConfigId}`,
      auth: 'optional',
    });
    const config = mapGameConfig(raw);
    this.knownPlayerLevel.set(config.gameConfigId, config.playerRscLvlId);
    return config;
  }

  async loadGame(gameStateId: number): Promise<GameState> {
    this.requireIdentity();
    const request = ++this.stateRequests;
    const raw = await this.http.sendRequired<unknown>({ method: 'GET', path: `/GameState/${gameStateId}`, timeoutMs: PLAY_TIMEOUT_MS });
    return this.acceptState(raw, request);
  }

  async newGame(gameConfigId: number, opts: NewGameOptions = {}): Promise<GameState> {
    this.requireIdentity();
    const request = ++this.stateRequests;
    let playerRscLvlId = opts.playerRscLvlId;
    if (playerRscLvlId === undefined) {
      if (!this.knownPlayerLevel.has(gameConfigId)) await this.getGameConfig(gameConfigId);
      playerRscLvlId = this.knownPlayerLevel.get(gameConfigId);
      if (playerRscLvlId === undefined) {
        throw new BackendError(
          'precondition',
          'This game has no default player character, so a save cannot be started without playerRscLvlId.',
        );
      }
    }
    const body: { gameConfigId: number; name?: string; playerRscLvlId?: number } = { gameConfigId };
    if (opts.name !== undefined && opts.name.trim()) body.name = opts.name.trim();
    // The server falls back to the config's own player when none is sent; only send what the
    // caller supplied, so the payload matches the built-in client's `{gameConfigId, name}` for such configs.
    if (opts.playerRscLvlId !== undefined) body.playerRscLvlId = opts.playerRscLvlId;
    const raw = await this.http.sendRequired<unknown>({ method: 'POST', path: '/GameState', body });
    return this.acceptState(raw, request);
  }

  async latestGame(gameConfigId: number): Promise<number | undefined> {
    this.requireIdentity();
    const id = await this.http.send<unknown>({ method: 'GET', path: `/GameState/latestForGame/${gameConfigId}` });
    if (id === undefined) return undefined;
    if (typeof id !== 'number') throw new BackendError('invalid-response', 'The API returned an invalid save id.');
    return id;
  }

  async resetGame(gameStateId: number): Promise<GameState> {
    this.requireIdentity();
    const request = ++this.stateRequests;
    const raw = await this.http.sendRequired<unknown>({ method: 'GET', path: `/GameState/reset/${gameStateId}` });
    return this.acceptState(raw, request);
  }

  saveState(gameStateId: number, body: string, isLast: boolean): Promise<SavedParts> {
    return this.keep<SavedParts>(`/GameState/${gameStateId}/position`, body, isLast);
  }

  saveItems(gameStateId: number, body: string, isLast: boolean): Promise<RefusedItems> {
    return this.keep<RefusedItems>(`/GameState/${gameStateId}/itemClientData`, body, isLast);
  }

  private async keep<T>(path: string, body: string, isLast: boolean): Promise<T> {
    this.requireIdentity();
    return this.http.sendRequired<T>({
      method: 'PUT',
      path,
      body,
      keepalive: isLast,
      timeoutMs: PLAY_TIMEOUT_MS,
    });
  }

  async catchUp(): Promise<Process[]> {
    this.requireIdentity();
    const raw = await this.http.send<unknown>({ method: 'GET', path: '/Processes/updateProcesses', timeoutMs: PLAY_TIMEOUT_MS });
    if (raw === undefined) return [];
    if (!Array.isArray(raw)) {
      throw new BackendError('invalid-response', 'The API returned an invalid process list.');
    }
    const processes = raw.map(mapProcess);
    this.clock.observe(latestServerNow(processes));
    this.remember(raw);
    return processes;
  }

  async startProcess(req: StartProcessRequest): Promise<Process> {
    this.requireIdentity();
    const gameStateId = this.requireGameStateId();
    const raw = await this.http.sendRequired<unknown>({
      method: 'POST',
      path: '/Processes',
      body: toWireStart(req, gameStateId),
      timeoutMs: PLAY_TIMEOUT_MS,
    });
    return dropInputEchoes(this.acceptProcess(raw), req);
  }

  async advanceProcess(processGuid: Guid, req: AdvanceProcessRequest): Promise<Process> {
    this.requireIdentity();
    const cached = this.processCache.get(processGuid);
    if (!cached) {
      throw new BackendError('precondition', `Unknown process ${processGuid}; it was not seen by this session.`);
    }
    const gameStateId = typeof cached.gameStateId === 'number' ? cached.gameStateId : this.requireGameStateId();
    const raw = await this.http.sendRequired<unknown>({
      method: 'PUT',
      path: `/Processes/${encodeURIComponent(processGuid)}`,
      body: toWireAdvance(cached, req, gameStateId),
      timeoutMs: PLAY_TIMEOUT_MS,
    });
    return this.acceptProcess(raw);
  }

  async endTurn(): Promise<EndTurnResult> {
    this.requireIdentity();
    const raw = await this.http.sendRequired<unknown>({ method: 'GET', path: '/Processes/endTurn', timeoutMs: PLAY_TIMEOUT_MS });
    const result = mapEndTurn(raw);
    this.clock.observe(latestServerNow(result.processes));
    this.remember((raw as { processes: unknown[] }).processes);
    return result;
  }

  async inventoryForLocation(locationInvGuid: Guid): Promise<Inventory[]> {
    this.requireIdentity();
    if (!locationInvGuid) throw new BackendError('precondition', 'A location is required to read its inventory.');
    const raw = await this.http.send<unknown>({
      method: 'GET',
      path: `/Inventories/forLocation/${encodeURIComponent(locationInvGuid)}`,
      timeoutMs: PLAY_TIMEOUT_MS,
    });
    if (raw === undefined) return [];
    if (!Array.isArray(raw)) throw new BackendError('invalid-response', 'The API returned an invalid inventory list.');
    return raw.map(mapInventory);
  }

  async setSlot(item: Inventory, slotTagId: number | undefined): Promise<Inventory[]> {
    this.requireIdentity();
    const raw = await this.http.sendRequired<unknown>({
      method: 'PUT',
      path: `/Inventories/${encodeURIComponent(item.inventoryGuid)}`,
      body: toWireSlot(item, slotTagId, this.requireGameStateId()),
      timeoutMs: PLAY_TIMEOUT_MS,
    });
    return mapSlotAnswer(raw);
  }

  async storiesForLocation(locationInvGuid: Guid): Promise<StoryDoc[]> {
    this.requireIdentity();
    return readStoryDocs(this.http, locationInvGuid);
  }

  async story(resourceId: number): Promise<StoryDoc | undefined> {
    this.requireIdentity();
    return readStory(this.http, resourceId);
  }

  async addOnceStory(playerInvGuid: Guid, resourceLevelId: number): Promise<Inventory> {
    this.requireIdentity();
    const path = `/Inventories/add/${encodeURIComponent(playerInvGuid)}/${resourceLevelId}/1`;
    return mapInventory(await this.http.sendRequired<unknown>({ method: 'POST', path, body: {}, timeoutMs: PLAY_TIMEOUT_MS }));
  }

  async chooseStory(request: StoryChoiceRequest): Promise<StoryChoiceAnswer> {
    this.requireIdentity();
    return sendStoryChoice(this.http, request);
  }

  async locationStories(locationInvGuid: Guid): Promise<LocationStory[]> {
    this.requireIdentity();
    return readLocationStories(this.http, locationInvGuid);
  }

  async mapsOfGame(gameConfigId: number): Promise<number[]> {
    this.requireIdentity();
    return readMapIds(this.http, gameConfigId);
  }

  async mapOfNode(gameConfigId: number, nodeId: number): Promise<number> {
    this.requireIdentity();
    const path = `/LocationMaps/forGameNode/${gameConfigId}/${nodeId}`;
    return mapIdOf(await this.http.sendRequired<unknown>({ method: 'GET', path, timeoutMs: PLAY_TIMEOUT_MS }));
  }

  async nodesOfMap(mapId: number): Promise<PlaceNode[]> {
    this.requireIdentity();
    return readNodes(this.http, mapId);
  }

  async scene(gameConfigId: number, nodeId: number): Promise<PlaceScene> {
    const path = `/LocationNodes/sceneSnapshot/${gameConfigId}/${nodeId}`;
    return mapScene(await this.http.sendRequired<unknown>({ method: 'GET', path, auth: 'optional', timeoutMs: PLAY_TIMEOUT_MS }));
  }

  /** Throws `auth` before any request when the stored token cannot possibly work. */
  private requireIdentity(): void {
    const check = checkToken(this.http.tokens.get(), this.clock.now());
    if (check.ok) return;
    const message =
      check.reason === 'missing'
        ? 'Sign-in required: no token is stored.'
        : check.reason === 'expired'
          ? 'Your session token has expired (sign in again).'
          : 'Your session token is not valid (sign in again).';
    throw new BackendError('auth', message);
  }

  private requireGameStateId(): number {
    if (this.currentGameStateId === undefined) throw new BackendError('precondition', 'No game loaded');
    return this.currentGameStateId;
  }

  private acceptProcess(raw: unknown): Process {
    const process = mapProcess(raw);
    this.clock.observe(latestServerNow([process]));
    this.remember(raw);
    return process;
  }

  /** Records the wire view of every process in a response (and its system-triggered children). */
  private remember(raw: unknown): void {
    const items = Array.isArray(raw) ? raw : [raw];
    for (const item of items) {
      for (const w of wireProcessesIn(item)) {
        const view = cacheableWireProcess(w);
        if (view) this.processCache.set(view.processGuid as string, view);
      }
    }
  }

  /**
   * Maps a state response, persists the swapped JWT, and strips it from what crosses the port. An answer that is not to
   * the newest request leaves the session as it is: another save is open by then, or about to be.
   */
  private acceptState(raw: unknown, request: number): GameState {
    const { state, jwtToken } = mapGameState(raw);
    // Mapped here and not in `mapGameState`, which pages that only use the rules load too.
    const { position, clientData } = raw as Pick<GameState, 'position' | 'clientData'>;
    Object.assign(state, { position, clientData });
    if (request !== this.stateRequests) return state;
    this.remember((raw as { processes?: unknown }).processes ?? []);
    if (jwtToken) {
      try {
        this.http.tokens.set(jwtToken);
      } catch {
        throw new BackendError('precondition', 'Could not store the game session token in this browser.');
      }
    }
    this.currentGameStateId = state.gameStateId;
    return state;
  }
}
