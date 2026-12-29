// What the client knows about one save: inventory, running processes, turn and place. Server answers
// are applied through the pure functions beside it; rules read `view`.

import { EntityStatus } from '../domain';
import type { EndTurnResult, GameConfig, GameState, Guid, Inventory, InventoryChange, Process } from '../domain';
import { buildConfigIndex, type ConfigIndex } from '../rules/config-index';
import { isLive, type InventoryView } from '../rules/view';
import { applyChanges, compareInventory, modelFromState, replaceLocation } from './inventory-model';
import { applyProcess } from './process-model';

/**
 * Every inventory change in a response, each row once. The server copies the rows of a process it triggered onto the
 * process that set it off: whole when that one had not touched the row, else the new quantity but not the amount. So
 * the outer row wins (the inner one can be an older picture of it) and only a missing amount is added.
 * A unique thing that moved is listed twice, and the server corrects only the first of the two: the second takes its
 * quantity from the inner row.
 * `held` gives the quantity a row had before, where known; it settles what the two rows alone cannot.
 */
export function collectChanges(p: Process, held: (guid: Guid) => number | undefined = () => undefined): InventoryChange[] {
  const inner = p.modifiedProcesses.filter(m => m.status !== EntityStatus.Failed).flatMap(m => collectChanges(m, held));
  const outer = new Set(p.changes.map(c => c.inventoryGuid));
  const rows = p.changes.map((row, i) => {
    const second = p.changes.findIndex(c => c.inventoryGuid === row.inventoryGuid) < i;
    const before = held(row.inventoryGuid);
    let { quantity, qtyChg = 0 } = row;
    for (const again of inner) {
      if (again.inventoryGuid !== row.inventoryGuid || again.parentInvGuid !== row.parentInvGuid || !again.qtyChg) continue;
      if (second) quantity = again.quantity;
      const copied = again.qtyChg === row.qtyChg && again.quantity === row.quantity;
      if (!copied || (before !== undefined && row.quantity - before === qtyChg + again.qtyChg)) qtyChg += again.qtyChg;
    }
    // A level-up is reported as one more of the thing. It is the same one.
    if (row.leveledUpTo && before !== undefined && before >= 0) qtyChg = row.quantity - before;
    // Clearing something away can be reported twice over. It never costs more than there was.
    if (before !== undefined && before >= 0 && qtyChg < -before) qtyChg = -before;
    return qtyChg === (row.qtyChg ?? 0) && quantity === row.quantity ? row : { ...row, quantity, qtyChg };
  });
  return [...rows, ...inner.filter(row => !outer.has(row.inventoryGuid))];
}

/** The place these changes leave the player at, when they touch the player's row at all. */
export function placeAfter(changes: readonly InventoryChange[], playerCharInvGuid: Guid): Guid | undefined {
  // A defeat lists the player twice: leaving the old place with quantity 0, then at the new one.
  const rows = changes.filter(c => c.inventoryGuid === playerCharInvGuid && c.parentInvGuid !== undefined);
  return rows[rows.length - 1]?.parentInvGuid;
}

interface SnapshotData {
  readonly byGuid: ReadonlyMap<Guid, Inventory>;
  readonly processes: readonly Process[];
  /** When this client first saw each process (server-clock ms); used only when the server gave no start time. */
  readonly observedAt: ReadonlyMap<Guid, number>;
  readonly playerCharInvGuid: Guid;
  readonly locationInvGuid: Guid | undefined;
  readonly currentTurn: number;
  readonly isTurnBased: boolean;
  /** What lies at the places the player has walked out of ahead of the answer, by place. Always empty in what is confirmed. */
  readonly left: ReadonlyMap<Guid, readonly Inventory[]>;
}

/** The save at one moment. It never changes: an answer makes a new one. */
export class Snapshot implements InventoryView {
  readonly byGuid: ReadonlyMap<Guid, Inventory>;
  readonly processes: readonly Process[];
  readonly observedAt: ReadonlyMap<Guid, number>;
  readonly playerCharInvGuid: Guid;
  readonly locationInvGuid: Guid | undefined;
  readonly currentTurn: number;
  readonly isTurnBased: boolean;
  readonly left: ReadonlyMap<Guid, readonly Inventory[]>;
  readonly items: readonly Inventory[];

  constructor(data: SnapshotData) {
    this.byGuid = data.byGuid;
    this.processes = data.processes;
    this.observedAt = data.observedAt;
    this.playerCharInvGuid = data.playerCharInvGuid;
    this.locationInvGuid = data.locationInvGuid;
    this.currentTurn = data.currentTurn;
    this.isTurnBased = data.isTurnBased;
    this.left = data.left;
    this.items = [...data.byGuid.values()];
  }

  with(changes: Partial<SnapshotData>): Snapshot {
    return new Snapshot({ ...this, ...changes });
  }

  /** The same with the row of the place, which the server leaves out of the save before the first visit. */
  withPlaceRow(row: Inventory): Snapshot {
    return this.with({ byGuid: new Map(this.byGuid).set(row.inventoryGuid, row) });
  }

  /** The same with what lies at the place, as a read of the place gave it. */
  withPlace(rows: readonly Inventory[]): Snapshot {
    return this.with(replaceLocation(this, this.locationInvGuid ?? '', rows, this.playerCharInvGuid));
  }

  row(inventoryGuid: Guid): Inventory | undefined {
    return this.byGuid.get(inventoryGuid);
  }

  /** The quantity a row has, for `collectChanges`. Take it from the snapshot before the answer. */
  readonly held = (guid: Guid): number | undefined => this.row(guid)?.quantity;

  /** Live rows that match, in the server's order. */
  rows(where: (i: Inventory) => boolean): Inventory[] {
    return this.items.filter(i => isLive(i) && where(i)).sort(compareInventory);
  }
}

const same = (a: unknown, b: unknown): boolean => a === b || JSON.stringify(a) === JSON.stringify(b);

/** What a front end can see of the processes. Not a finished move, and not `completedSeconds`, which each read counts anew. */
const timers = ({ processes }: Snapshot): unknown =>
  processes.filter(p => p.workflowGuid).map(p => [p.processGuid, p.status, p.createdOnMs, p.resumedAtMs, p.startTurn, p.pending]);

/** Compares what is in them: a prediction is made anew after each answer, and mostly comes out as it was. */
export const looksSame = (a: Snapshot, b: Snapshot): boolean =>
  a.locationInvGuid === b.locationInvGuid &&
  a.currentTurn === b.currentTurn &&
  same(timers(a), timers(b)) &&
  same([...a.left], [...b.left]) &&
  a.items.length === b.items.length &&
  a.items.every(i => same(i, b.row(i.inventoryGuid)));

/**
 * Answers are written to `confirmed`; the front end sees `shown`. They are the same between two answers, but for what
 * is shown ahead of an answer. An answer that needs another read to be complete, such as an arrival, is shown when that
 * is done.
 */
export class SaveStore {
  readonly index: ConfigIndex;
  confirmed: Snapshot;
  shown: Snapshot;

  /** @param elsewhere is given the rows of each answer too, for the places the player is not at */
  constructor(config: GameConfig, state: GameState, nowMs: number, private readonly elsewhere?: (changes: readonly InventoryChange[]) => void) {
    this.index = buildConfigIndex(config);
    this.confirmed = this.shown = this.snapshot(state, nowMs);
  }

  /** A freshly loaded state, without what lies at the place. */
  snapshot(state: GameState, nowMs: number): Snapshot {
    const { byGuid } = modelFromState(state);
    const playerCharInvGuid = state.playerCharInvGuid ?? '';
    return new Snapshot({
      byGuid,
      processes: state.processes.reduce<Process[]>(applyProcess, []),
      observedAt: new Map(state.processes.map(p => [p.processGuid, nowMs])),
      playerCharInvGuid,
      locationInvGuid: byGuid.get(playerCharInvGuid)?.parentInvGuid ?? state.startLocInvGuid,
      currentTurn: state.currentTurn,
      isTurnBased: this.index.config.isTurnBased,
      left: new Map(),
    });
  }

  /** Applies one answer and what the server did by itself after it. A Failed process changes no inventory. */
  apply(p: Process, nowMs: number): void {
    if (p.status !== EntityStatus.Failed) this.applyRows(collectChanges(p));
    this.storeProcess(p, nowMs);
    for (const auto of p.autoProcesses ?? []) this.apply(auto, nowMs);
  }

  /** Rows of an answer. Each replaces the one that is known, whole. */
  applyRows(changes: readonly InventoryChange[]): void {
    const { playerCharInvGuid } = this.confirmed;
    // Travel: the player's own row names the new place, whose rows must not be taken for "elsewhere".
    const locationInvGuid = placeAfter(changes, playerCharInvGuid) ?? this.confirmed.locationInvGuid;
    const { byGuid } = applyChanges(this.confirmed, changes, playerCharInvGuid, locationInvGuid);
    this.confirmed = this.confirmed.with({ byGuid, locationInvGuid });
    this.elsewhere?.(changes);
  }

  applyEndTurn(result: EndTurnResult, nowMs: number): void {
    this.confirmed = this.confirmed.with({ currentTurn: result.currentTurn });
    for (const p of result.processes) this.apply(p, nowMs);
  }

  dropProcess(processGuid: Guid): void {
    this.confirmed = this.confirmed.with({ processes: this.confirmed.processes.filter(p => p.processGuid !== processGuid) });
  }

  private storeProcess(p: Process, nowMs: number): void {
    const { processes, observedAt } = this.confirmed;
    const restarted = p.status === EntityStatus.Reactivated;
    let incoming = p;
    if (restarted) {
      // A new cycle starts now. Trust a server start time only when it is newer than the cycle we had.
      const previous = processes.find(x => x.processGuid === p.processGuid);
      const previousStart = previous?.resumedAtMs ?? previous?.createdOnMs ?? 0;
      const start = Math.max(p.resumedAtMs ?? 0, p.createdOnMs ?? 0);
      incoming = { ...p, resumedAtMs: start > previousStart ? start : nowMs };
    }
    const isNew = restarted || !observedAt.has(p.processGuid);
    this.confirmed = this.confirmed.with({
      processes: applyProcess(processes, incoming),
      ...(isNew ? { observedAt: new Map(observedAt).set(p.processGuid, nowMs) } : {}),
    });
  }
}
