// What the client knows about one save: inventory, running processes, turn and place. Server answers
// are applied through the pure functions beside it; rules read `view`.

import { EntityStatus } from '../domain';
import type { EndTurnResult, GameConfig, GameState, Guid, Inventory, InventoryChange, Process } from '../domain';
import { buildConfigIndex, type ConfigIndex } from '../rules/config-index';
import type { InventoryView } from '../rules/view';
import { applyChanges, compareInventory, modelFromState, replaceLocation, type InventoryModel } from './inventory-model';
import { applyProcess } from './process-model';

/** Every inventory change in a response, including those of system-triggered child processes. */
export function collectChanges(p: Process): InventoryChange[] {
  return [...p.changes, ...p.modifiedProcesses.flatMap(collectChanges)];
}

/** The place these changes leave the player at, when they touch the player's row at all. */
export function placeAfter(changes: readonly InventoryChange[], playerCharInvGuid: Guid): Guid | undefined {
  return changes.find(c => c.inventoryGuid === playerCharInvGuid && c.parentInvGuid !== undefined)?.parentInvGuid;
}

export class SaveStore {
  readonly index: ConfigIndex;
  playerCharInvGuid: Guid = '';
  processes: Process[] = [];
  currentTurn = 0;
  locationInvGuid: Guid | undefined;
  /** When this client first saw each process (server-clock ms); used only when the server gave no start time. */
  readonly observedAt = new Map<Guid, number>();
  private model: InventoryModel = { byGuid: new Map() };

  constructor(config: GameConfig, state: GameState, nowMs: number) {
    this.index = buildConfigIndex(config);
    this.reset(state, nowMs);
  }

  /** Replaces everything from a freshly loaded state. */
  reset(state: GameState, nowMs: number): void {
    this.model = modelFromState(state);
    this.playerCharInvGuid = state.playerCharInvGuid ?? '';
    this.currentTurn = state.currentTurn;
    this.locationInvGuid = this.row(this.playerCharInvGuid)?.parentInvGuid ?? state.startLocInvGuid;
    this.processes = [];
    this.observedAt.clear();
    for (const p of state.processes) this.storeProcess(p, nowMs);
  }

  get view(): InventoryView {
    return {
      playerCharInvGuid: this.playerCharInvGuid,
      locationInvGuid: this.locationInvGuid,
      items: [...this.model.byGuid.values()],
      processes: this.processes,
      currentTurn: this.currentTurn,
      isTurnBased: this.index.config.isTurnBased,
    };
  }

  row(inventoryGuid: Guid): Inventory | undefined {
    return this.model.byGuid.get(inventoryGuid);
  }

  /** Rows that match, in the server's order; not used-up ones, nor (Draft) buildings still under construction. */
  rows(where: (i: Inventory) => boolean): Inventory[] {
    return [...this.model.byGuid.values()]
      .filter(i => i.status !== EntityStatus.Deleted && i.status !== EntityStatus.Draft && i.quantity !== 0 && where(i))
      .sort(compareInventory);
  }

  setLocationInventory(rows: readonly Inventory[]): void {
    this.model = replaceLocation(this.model, this.locationInvGuid ?? '', rows, this.playerCharInvGuid);
  }

  /** Applies one answer and what the server did by itself after it. A Failed process changes no inventory. */
  apply(p: Process, nowMs: number): void {
    if (p.status !== EntityStatus.Failed) {
      const changes = collectChanges(p);
      // Travel: the player's own row names the new place, whose rows must not be taken for "elsewhere".
      this.locationInvGuid = placeAfter(changes, this.playerCharInvGuid) ?? this.locationInvGuid;
      this.model = applyChanges(this.model, changes, this.playerCharInvGuid, this.locationInvGuid).model;
    }
    this.storeProcess(p, nowMs);
    for (const auto of p.autoProcesses ?? []) this.apply(auto, nowMs);
  }

  applyEndTurn(result: EndTurnResult, nowMs: number): void {
    this.currentTurn = result.currentTurn;
    for (const p of result.processes) this.apply(p, nowMs);
  }

  dropProcess(processGuid: Guid): void {
    this.processes = this.processes.filter(p => p.processGuid !== processGuid);
  }

  private storeProcess(p: Process, nowMs: number): void {
    const restarted = p.status === EntityStatus.Reactivated;
    let incoming = p;
    if (restarted) {
      // A new cycle starts now. Trust a server start time only when it is newer than the cycle we had.
      const previous = this.processes.find(x => x.processGuid === p.processGuid);
      const previousStart = previous?.resumedAtMs ?? previous?.createdOnMs ?? 0;
      const start = Math.max(p.resumedAtMs ?? 0, p.createdOnMs ?? 0);
      incoming = { ...p, resumedAtMs: start > previousStart ? start : nowMs };
    }
    this.processes = applyProcess(this.processes, incoming);
    if (restarted || !this.observedAt.has(p.processGuid)) this.observedAt.set(p.processGuid, nowMs);
  }
}
