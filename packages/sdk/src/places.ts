// What a save knows about its places: what stands there, the stories that play on arrival, and what could be
// read ahead. The place the player is at lives in the store; this holds the rest for as long as the save is open.

import { EntityStatus } from './domain';
import type { Guid, Inventory, InventoryChange, LocationStory, PlaceNode, PlaceScene, StoryDoc } from './domain';
import type { GameBackend } from './port';
import type { PlaceLayout } from './save';
import { lyingAt, stored } from './state/inventory-model';
import type { Snapshot } from './state/store';

/**
 * How places are read. The place the player arrives at is always read at once.
 *  - `lazy`: nothing else.
 *  - `neighbors`: also, in the background, the places its navigation items lead to.
 *  - `all`: also, in the background, every place of the game.
 *  - a function: also, in the background, the places it chooses, in a 3D game.
 */
export type PlaceLoading = 'lazy' | 'neighbors' | 'all' | PlaceChoice;

/**
 * Which places to read ahead, in that order: entries of `layout`, which is `save.layout()`. It is asked at opening and after
 * each arrival, and only in a 3D game. `within` of `@multibit/sdk/walk` makes one that goes by distance.
 */
export type PlaceChoice = (here: PlaceLayout<any>, layout: readonly PlaceLayout<any>[]) => readonly { readonly id?: string }[];

/** A place as last read from the save. `row` is the place itself; the store has it for a place visited. */
interface Known {
  row?: Inventory;
  items: readonly Inventory[];
}

/** What lies at the place `guid` after these changes. Rows are whole, so taking one in twice does no harm. */
function changed(guid: Guid, before: readonly Inventory[], changes: readonly InventoryChange[]): Inventory[] {
  const items = new Map(before.map(i => [i.inventoryGuid, i]));
  for (const row of changes) {
    const { inventoryGuid: id, parentInvGuid: holder = '' } = row;
    const isThere = row.quantity !== 0 && row.status !== EntityStatus.Deleted && (holder === guid || items.has(holder));
    if (isThere) items.set(id, stored(row, items.get(id)));
    else items.delete(id);
  }
  return [...items.values()];
}

export class Places {
  /** The place whose rows the store has: the one read last on arrival. */
  here: Guid | undefined;
  readonly known = new Map<Guid, Known>();
  /** By node id: places the save has no rows for yet, as they are drawn in the editor. */
  readonly scenes = new Map<number, PlaceScene>();
  /** By resource id. */
  readonly docs = new Map<number, StoryDoc>();
  readonly arrivalStories = new Map<Guid, readonly LocationStory[]>();

  /** For each read of a place that is on its way: the rows of the answers since, which it may not have yet. */
  private readonly late = new Set<InventoryChange[]>();
  private readonly storyReads = new Map<Guid, Promise<void>>();
  /** Reads of one story, by resource id: running, or done. */
  private readonly docReads = new Map<number, Promise<StoryDoc | undefined>>();
  private readonly nodes = new Map<number, PlaceNode>();
  /** The map each place is on, by node id. */
  readonly mapOf = new Map<number, number>();
  /** The name a place has of its own, by node id. An answer has that of the location there, which places can share. */
  readonly names = new Map<number, string>();
  private maps: readonly number[] | undefined;
  private everything: Promise<readonly PlaceNode[]> | undefined;
  /** What `all` gave, once it did. */
  list: readonly PlaceNode[] | undefined;
  /** Maps whose places in `nodes` are up to date. */
  private readonly current = new Set<number>();

  constructor(
    private readonly backend: GameBackend,
    private readonly gameId: number,
    readonly mode: PlaceLoading,
    /** Is told the node of each place that was read ahead. */
    private readonly told: (node: number) => void,
  ) {}

  /** Reads the place the player is at now. `at` is what the store has, so what the player did where they were before is kept. */
  async arrive(guid: Guid, row: Inventory | undefined, at: Snapshot): Promise<readonly Inventory[]> {
    this.leave(guid, at);
    const items = await this.read(guid, row);
    this.here = guid;
    return items;
  }

  /** For an arrival whose read failed: what was known of the place, which has to do until the next read. */
  arriveUnread(guid: Guid, at: Snapshot): readonly Inventory[] | undefined {
    const known = this.here === guid ? undefined : this.known.get(guid);
    if (!known) return undefined;
    this.leave(guid, at);
    this.here = guid;
    return known.items;
  }

  private leave(next: Guid, at: Snapshot): void {
    const { here } = this;
    if (here && here !== next) this.known.set(here, { ...this.known.get(here), items: lyingAt(at, here, at.playerCharInvGuid) });
  }

  /** What an answer did in the places the player is not at, such as an action that ended there. The store has the one they are at. */
  change(changes: readonly InventoryChange[]): void {
    for (const rows of this.late) rows.push(...changes);
    for (const [guid, place] of this.known) {
      if (guid !== this.here) this.known.set(guid, { ...place, items: changed(guid, place.items, changes) });
    }
  }

  /** Stories are read once per place, what stands there every time: the game goes on while the player is away. */
  private async read(guid: Guid, row?: Inventory): Promise<readonly Inventory[]> {
    const before = this.known.get(guid);
    const late: InventoryChange[] = [];
    this.late.add(late);
    const [items] = await Promise.all([this.backend.inventoryForLocation(guid), this.readStories(guid)]).finally(() => this.late.delete(late));
    // A read ahead can take longer than a visit, which knows better.
    if (this.known.get(guid) === before) this.known.set(guid, { row: row ?? before?.row, items: changed(guid, items, late) });
    return items;
  }

  /**
   * Reads ahead as `mode` says, one place after another. A place that cannot be read is skipped, and is tried again
   * after the next arrival.
   * @param targets ids of the nodes to read, or what finds them; not used by `all`
   * @param node that of the current place, in a 3D game: a map whose rows are new is read again there in every mode, so that
   * the next step on it can be shown at once
   */
  async prefetch(here: Guid, targets: readonly number[] | (() => Promise<readonly number[]>), isOpen: () => boolean, node?: number): Promise<void> {
    const attempt = async (step: () => Promise<unknown>): Promise<void> => {
      if (isOpen()) await step().catch(() => undefined);
    };
    const map = this.mapOf.get(node ?? -1);
    if (map !== undefined && this.nodeOf(here) === undefined) await attempt(() => this.readMap(map));
    if (this.mode === 'lazy') return;
    // The server makes the rows of a whole map when the player first enters it. So when this place had none before,
    // its neighbours have some now.
    if (this.nodeOf(here) === undefined) {
      for (const [id, node] of this.nodes) {
        if (node.inventory) continue;
        this.nodes.delete(id);
        this.current.delete(this.mapOf.get(id) as number);
      }
    }
    let ids = typeof targets === 'function' ? [] : targets;
    if (this.mode === 'all') {
      await attempt(async () => (this.maps ??= await this.backend.mapsOfGame(this.gameId)));
      for (const map of this.maps ?? []) {
        if (!this.current.has(map)) await attempt(() => this.readMap(map));
      }
      ids = [...this.nodes.keys()];
    } else if (typeof targets === 'function') {
      await attempt(async () => (ids = await targets()));
    }
    for (const id of ids) {
      await attempt(async () => {
        if (!this.nodes.has(id)) {
          const map = this.mapOf.get(id) ?? (await this.backend.mapOfNode(this.gameId, id));
          if (isOpen()) await this.readMap(map);
        }
        const node = this.nodes.get(id);
        const row = node?.inventory;
        if (!isOpen()) return;
        if (row) {
          if (row.inventoryGuid === here || this.known.has(row.inventoryGuid)) return;
          await this.read(row.inventoryGuid, row);
        } else {
          if (!node?.isFixed || this.scenes.has(id)) return;
          this.scenes.set(id, await this.backend.scene(this.gameId, id));
        }
        this.told(id);
      });
    }
  }

  /**
   * Every place of the game, read once. `check` throws when another save is open: the answers would be about that one.
   * It gives what was read, not `nodes`: reading ahead takes places out of there to read them again.
   */
  all(check: () => void): Promise<readonly PlaceNode[]> {
    const read = async (): Promise<readonly PlaceNode[]> => {
      this.maps ??= await this.backend.mapsOfGame(this.gameId);
      check();
      return (this.list = (await Promise.all(this.maps.map(map => this.readMap(map, check)))).flat());
    };
    return (this.everything ??= read().catch((e: unknown) => {
      this.everything = undefined;
      throw e;
    }));
  }

  /** A place on a map that was read. */
  node(id: number): PlaceNode | undefined {
    return this.nodes.get(id) ?? this.list?.find(n => n.nodeId === id);
  }

  /** The row of a place, when the save had one as its map was read. */
  rowOf(node: number): Inventory | undefined {
    return this.nodes.get(node)?.inventory;
  }

  /** The place that a row is, when a read of its map told. */
  nodeOf(guid: Guid): number | undefined {
    return this.nodeAt(guid)?.nodeId;
  }

  /** The row of a place by its own id, as far as something was read that has it. It can be from before the last visit. */
  rowAt(guid: Guid): Inventory | undefined {
    return this.known.get(guid)?.row ?? this.nodeAt(guid)?.inventory;
  }

  /**
   * As `rowAt`, and reads the maps, one after another, until one of them has the row. The server makes the rows of a whole
   * map when the player first enters it. So the map the player was on last comes first, as its rows can be new, and
   * maps that have rows here already come last.
   */
  async findRow(guid: Guid, check: () => void): Promise<Inventory | undefined> {
    let row = this.rowAt(guid);
    if (row) return row;
    this.maps ??= await this.backend.mapsOfGame(this.gameId);
    const last = this.mapOf.get(this.known.get(this.here ?? '')?.row?.nodeId ?? -1);
    const whole = [...this.nodes.values()].map(n => n.inventory && this.mapOf.get(n.nodeId));
    const rank = (map: number): number => (whole.includes(map) ? 2 : map === last ? 0 : 1);
    for (const map of [...this.maps].sort((a, b) => rank(a) - rank(b))) {
      check();
      await this.readMap(map, check);
      row = this.rowAt(guid);
      if (row) break;
    }
    return row;
  }

  private nodeAt(guid: Guid): PlaceNode | undefined {
    return [...this.nodes.values()].find(n => n.inventory?.inventoryGuid === guid);
  }

  private async readMap(map: number, check?: () => void): Promise<readonly PlaceNode[]> {
    const nodes = await this.backend.nodesOfMap(map);
    check?.();
    for (const node of nodes) {
      this.nodes.set(node.nodeId, node);
      this.mapOf.set(node.nodeId, map);
      if (node.name) this.names.set(node.nodeId, node.name);
    }
    this.current.add(map);
    return nodes;
  }

  /** One story, read when no place brought it. Undefined when it was never written. A failed read is made again. */
  async story(id: number): Promise<StoryDoc | undefined> {
    const known = this.docs.get(id);
    if (known) return known;
    let read = this.docReads.get(id);
    if (!read) {
      read = this.backend.story(id);
      this.docReads.set(id, read);
      read.then(
        doc => doc && this.docs.set(id, doc),
        () => this.docReads.delete(id),
      );
    }
    return read;
  }

  /** Never fails: a game is playable without its stories. A failed read is made again on the next visit. */
  private readStories(guid: Guid): Promise<void> {
    const running = this.storyReads.get(guid);
    if (running) return running;
    const read = Promise.all([this.backend.storiesForLocation(guid), this.backend.locationStories(guid)]).then(
      ([docs, onArrival]) => {
        for (const doc of docs) this.docs.set(doc.resourceId, doc);
        this.arrivalStories.set(guid, onArrival);
      },
      () => void this.storyReads.delete(guid),
    );
    this.storyReads.set(guid, read);
    return read;
  }
}
