import { DEFAULT_BASE_URL } from './base-url';
import type { GameContract } from './contract/types';
import type { GameConfig, GameState, NewGameOptions } from './domain';
import { BackendError } from './errors';
import { createRemoteHttp } from './http';
import type { PlaceLoading } from './places';
import { createPlayers, type Players } from './players';
import type { GameBackend } from './port';
import { RemoteBackend } from './remote-backend';
import { Save } from './save';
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
   * the places its navigation items lead to (`neighbors`), or every place (`all`). Reading ahead runs in the
   * background and fills `save.peek()`; no call waits for it.
   */
  places?: PlaceLoading;
  /**
   * Shows what a call is expected to do at once, before the server answers, and takes it back when it did not happen:
   * see `save.on('rollback')`. Default: false.
   */
  optimistic?: boolean;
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
  return { contract: options.contract, players, saves: createSaves(options.contract, backend, players, options.places, options.optimistic) };
}

/** @internal separate from `createClient` so tests can pass a fake backend */
export function createSaves<C extends GameContract>(
  contract: C,
  backend: GameBackend,
  players: Pick<Players, 'resume'>,
  places: PlaceLoading = 'lazy',
  optimistic = false,
): Saves<C> {
  const { gameId } = contract;
  let config: Promise<GameConfig> | undefined;
  let current: Save<C> | undefined;
  let openings = 0;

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

  async function open(read: () => Promise<GameState>, isNew: boolean): Promise<Save<C>> {
    const rules = await readConfig();
    current = undefined; // from here on the session may point at the new save
    const opening = ++openings;
    const isNewest = (): boolean => opening === openings;
    const state = await signedIn(read, isNewest);
    if (!isNewest()) throw new BackendError('precondition', 'Another save was opened after this one.');
    if (state.gameConfigId !== gameId) {
      throw new BackendError('precondition', `Save ${state.gameStateId} belongs to another game.`);
    }
    const save = new Save(backend, contract, rules, state, s => s === current, places, optimistic);
    current = save;
    await save.loadPlace();
    if (!isNew) await save.catchUp();
    save.prefetch();
    return save;
  }

  const saves: Saves<C> = {
    new: options => open(() => backend.newGame(gameId, options), true),
    load: saveId => open(() => backend.loadGame(saveId), false),
    reset: saveId => open(() => backend.resetGame(saveId), true),
    async latestOrNew() {
      const before = openings;
      const latest = await signedIn(() => backend.latestGame(gameId), () => before === openings);
      return latest === undefined ? saves.new() : saves.load(latest);
    },
  };
  return saves;
}
