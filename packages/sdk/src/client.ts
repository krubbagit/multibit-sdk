import { DEFAULT_BASE_URL } from './base-url';
import type { GameContract, ResourceKey } from './contract/types';
import type { GameConfig, GameState, NewGameOptions } from './domain';
import { BackendError } from './errors';
import { createRemoteHttp } from './http';
import type { PlaceLoading } from './places';
import { createPlayers, type Players } from './players';
import type { GameBackend } from './port';
import { RemoteBackend } from './remote-backend';
import { Save, own } from './save';
import { createTokenStore, defaultStorage, type StorageAdapter } from './storage';

export interface ClientOptions<C extends GameContract> {
  /** From the generated contract file. It also names the game. */
  contract: C;
  /** API root including `/api`. Default: the hosted API. */
  baseUrl?: string;
  /** Where the guest is remembered. Default: `localStorage`, or memory where there is none. */
  storage?: StorageAdapter;
  fetch?: typeof fetch;
  /**
   * What is read besides the place the player is at: nothing (`lazy`, the default, as the built-in client does),
   * the places its navigation items lead to (`neighbors`), or every place (`all`). In a 3D game also a function that
   * chooses, such as `within(30)` of `@multibit/sdk/walk`. Reading ahead runs in the background and fills
   * `save.peek()`, which `save.on('placeRead')` tells; no call waits for it.
   */
  places?: PlaceLoading;
  /**
   * Shows what a call is expected to do at once, before the server answers, and takes it back when it did not happen:
   * see `save.on('rollback')`. Default: false.
   */
  optimistic?: boolean;
  /**
   * The component that marks where the player arrives in a place, when the game has one: the designer puts one of it in each
   * place. `save.arrivalSpot()` gives where it stands. Costs no request.
   */
  arrivalMarker?: ResourceKey<C>;
}

export interface Saves<C extends GameContract> {
  /** The player's most recent save, or a new one when there is none. */
  latestOrNew(): Promise<Save<C>>;
  /** Starts another save. */
  'new'(options?: NewGameOptions): Promise<Save<C>>;
  load(saveId: number): Promise<Save<C>>;
  /** Deletes a save and starts over. The new save has a new id. */
  reset(saveId: number): Promise<Save<C>>;
}

export interface Client<C extends GameContract> {
  readonly contract: C;
  readonly players: Players;
  /** One save is open at a time: opening another closes the one before. */
  readonly saves: Saves<C>;
}

export function createClient<const C extends GameContract>(options: ClientOptions<C>): Client<C> {
  const baseUrl = (options.baseUrl ?? DEFAULT_BASE_URL).replace(/\/+$/, '');
  const storage = options.storage ?? defaultStorage();
  // Per API and game, so a local and a hosted run from one page do not share a guest.
  const prefix = `multibit:${baseUrl}:${options.contract.gameId}`;
  const tokens = createTokenStore(storage, `${prefix}:token`);
  const players = createPlayers(createRemoteHttp({ baseUrl, fetchImpl: options.fetch, tokens }), storage, `${prefix}:guest`, `${prefix}:email`);
  const backend = new RemoteBackend({ baseUrl, fetchImpl: options.fetch, tokens });
  return { contract: options.contract, players, saves: createSaves(options.contract, backend, players, options.places, options.optimistic, options.arrivalMarker) };
}

/** @internal separate from `createClient` so tests can pass a fake backend */
export function createSaves<C extends GameContract>(
  contract: C,
  backend: GameBackend,
  players: Pick<Players, 'resume'>,
  places: PlaceLoading = 'lazy',
  optimistic = false,
  arrivalMarker?: ResourceKey<C>,
): Saves<C> {
  if (arrivalMarker !== undefined && !own(contract.resources, arrivalMarker)) {
    throw new BackendError('precondition', `"${arrivalMarker}" is not a component of this contract, so it cannot be the \`arrivalMarker\`.`);
  }
  const { gameId } = contract;
  let config: Promise<GameConfig> | undefined;
  let current: Save<C> | undefined;
  let openings = 0;
  /** By save: what it still sends after it was closed. */
  const closing = new Map<number | undefined, Promise<unknown> | undefined>();

  const readConfig = (): Promise<GameConfig> => {
    config ??= backend.getGameConfig(gameId).catch((e: unknown) => {
      config = undefined; // a failed read must not be remembered
      throw e;
    });
    return config;
  };

  /** The server can refuse a token that still looks fine. Sign the same guest in again, once. */
  async function signedIn<T>(call: () => Promise<T>, isWanted: () => boolean): Promise<T> {
    try {
      return await call();
    } catch (e) {
      if (!(e instanceof BackendError) || e.kind !== 'auth' || !isWanted()) throw e;
      backend.auth.clear();
      if (!(await players.resume()) || !isWanted()) throw e;
      return call();
    }
  }

  /** Of several openings the one asked for last wins, so take this at the call. `check` throws once there is a newer one. */
  function begin() {
    const opening = ++openings;
    const isNewest = (): boolean => opening === openings;
    const check = (): void => {
      if (!isNewest()) throw new BackendError('precondition', 'Another save was opened after this one.');
    };
    return { isNewest, check };
  }

  /** @param id the save that is read, when it is one that may have been open before */
  async function open(read: () => Promise<GameState>, id?: number, { isNewest, check } = begin()): Promise<Save<C>> {
    const rules = await readConfig();
    check();
    if (current) closing.set(current.id, current.close());
    current = undefined; // from here on the session may point at the new save
    // Else the page would be given its older position and data, and save them again.
    await closing.get(id);
    check();
    const state = await signedIn(read, isNewest);
    check();
    if (state.gameConfigId !== gameId) {
      throw new BackendError('precondition', `Save ${state.gameStateId} belongs to another game.`);
    }
    const save = new Save(backend, contract, rules, state, s => s === current, places, optimistic, arrivalMarker);
    current = save;
    await save.loadPlace();
    if (id !== undefined) await save.settle();
    save.prefetch();
    return save;
  }

  return {
    new: options => open(() => backend.newGame(gameId, options)),
    load: saveId => open(() => backend.loadGame(saveId), saveId),
    reset: saveId => open(() => backend.resetGame(saveId)),
    async latestOrNew() {
      const opening = begin();
      const latest = await signedIn(() => backend.latestGame(gameId), opening.isNewest);
      opening.check();
      return open(() => (latest === undefined ? backend.newGame(gameId) : backend.loadGame(latest)), latest, opening);
    },
  };
}
