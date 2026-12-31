// Wire -> domain mapping for the server responses. Wire types are loose on purpose: nulls are
// omitted on the wire, so every field is read defensively. The mappers are the only place that
// knows `affectedInventory` (B-24: responses become `changes`), that `jwtToken` exists (it is
// returned separately and never enters a domain type), and that timestamps are strings.

import type {
  AdvanceProcessRequest,
  EndTurnResult,
  EntityStatus,
  GameConfig,
  GameState,
  Inventory,
  InventoryChange,
  Process,
  ProcessType,
  ResourceType,
  StartProcessRequest,
  WorkflowType,
} from './domain';
import { EntityStatus as Status } from './domain';
import { BackendError } from './errors';
import { mapResources, mapResourceTags, mapTags, mapUiElements, parseUiDetails } from './wire-config';
import { bool, compact, frozen, isWire, list, num, optNum, optServerTime, optStr, type Wire } from './wire-util';

function requireWire(value: unknown, what: string): Wire {
  if (!isWire(value)) throw new BackendError('invalid-response', `The API returned an invalid ${what}.`);
  return value;
}

function requireNumber(w: Wire, field: string, what: string): number {
  const v = w[field];
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    throw new BackendError('invalid-response', `The API returned an invalid ${what} (missing ${field}).`);
  }
  return v;
}

function requireString(w: Wire, field: string, what: string): string {
  const v = w[field];
  if (typeof v !== 'string' || !v) {
    throw new BackendError('invalid-response', `The API returned an invalid ${what} (missing ${field}).`);
  }
  return v;
}

export function mapGameConfig(raw: unknown): GameConfig {
  const w = requireWire(raw, 'game config');
  return compact({
    gameConfigId: requireNumber(w, 'gameConfigId', 'game config'),
    organizationId: num(w.organizationId),
    name: optStr(w.name) ?? '',
    desc: optStr(w.desc),
    imgPath: optStr(w.imgPath),
    playerRscLvlId: optNum(w.playerRscLvlId),
    isTurnBased: bool(w.isTurnBased),
    is3d: bool(w.is3d) || undefined,
    hoursPerTurn: num(w.hoursPerTurn),
    secPerHour: num(w.secPerHour),
    screenWidth: num(w.screenWidth),
    screenHeight: num(w.screenHeight),
    isPublic: bool(w.isPublic),
    pubLvl: num(w.pubLvl),
    uiDetails: optStr(w.uiDetails),
    cssVars: optStr(w.cssVars),
    fontPath: optStr(w.fontPath),
    uiDetailsParsed: parseUiDetails(w.uiDetails),
    resources: mapResources(w.resources),
    tags: mapTags(w.tags),
    uiElements: mapUiElements(w.uiElements),
    startResources: list(w.startResources),
    connections: list(w.connections),
  });
}

/** Position and look as they were written; `placementOf` knows what they mean. */
export const mapPosition = (w: Wire): Pick<Inventory, 'x' | 'y' | 'z' | 'rot' | 'sc' | 'fx'> => ({
  x: optNum(w.x) ?? null,
  y: optNum(w.y) ?? null,
  z: optNum(w.z),
  rot: optNum(w.rot),
  sc: optNum(w.sc),
  fx: typeof w.fx === 'boolean' ? w.fx : undefined,
});

export function mapInventory(raw: unknown): Inventory {
  const w = requireWire(raw, 'inventory item');
  return compact({
    inventoryGuid: requireString(w, 'inventoryGuid', 'inventory item'),
    resourceLevelId: num(w.resourceLevelId),
    quantity: num(w.quantity),
    rscType: num(w.rscType) as ResourceType,
    rscId: num(w.rscId),
    lvl: num(w.lvl),
    parentInvGuid: optStr(w.parentInvGuid),
    assignedToProcessGuid: optStr(w.assignedToProcessGuid),
    name: optStr(w.name),
    imgPath: optStr(w.imgPath),
    ...mapPosition(w),
    nodeId: optNum(w.nodeId),
    ord: num(w.ord),
    status: num(w.status, Status.Active) as EntityStatus,
    inShop: bool(w.inShop),
    slotTagId: optNum(w.slotTagId),
    uiGroup: optStr(w.uiGroup),
    tags: mapResourceTags(w.tags),
    fullImgPath: optStr(w.fullImgPath),
    clientData: frozen(w.clientData ?? undefined),
  });
}

/**
 * The PUT body that puts an item on or takes it off. The server reads `slotTagId` and `status` only, and a status other than
 * the present one would do something else. No key for the slot takes it off. The save's id is compared with the row's.
 */
export function toWireSlot(item: Inventory, slotTagId: number | undefined, gameStateId: number): Wire {
  const { inventoryGuid, resourceLevelId, quantity, parentInvGuid, status } = item;
  return compact({ gameStateId, inventoryGuid, resourceLevelId, quantity, parentInvGuid, status, slotTagId });
}

/** The item as it is now, and the other rows that changed with it. */
export const mapSlotAnswer = (raw: unknown): Inventory[] => [mapInventory(raw), ...list((raw as Wire).affectedInventory).map(mapInventory)];

export function mapInventoryChange(raw: unknown): InventoryChange {
  const w = requireWire(raw, 'inventory change');
  return compact({
    ...mapInventory(w),
    qtyChg: optNum(w.qtyChg),
    leveledUpTo: optNum(w.leveledUpTo),
  });
}

export function mapProcess(raw: unknown): Process {
  const w = requireWire(raw, 'process');
  return compact({
    processGuid: requireString(w, 'processGuid', 'process'),
    status: requireNumber(w, 'status', 'process') as EntityStatus,
    procType: num(w.procType) as ProcessType,
    workflowType: optNum(w.workflowType) as WorkflowType | undefined,
    workflowGuid: optStr(w.workflowGuid),
    targetInvGuid: optStr(w.targetInvGuid) ?? '',
    playerInvGuid: optStr(w.playerInvGuid) ?? '',
    locationInvGuid: optStr(w.locationInvGuid) ?? '',
    quantity: num(w.quantity),
    completedSeconds: num(w.completedSeconds),
    totalSeconds: num(w.totalSeconds),
    startTurn: num(w.startTurn),
    totalTurns: num(w.totalTurns),
    remainingTurns: optNum(w.remainingTurns),
    currentTurn: optNum(w.currentTurn),
    requiresUnpack: bool(w.requiresUnpack),
    changes: list(w.affectedInventory).map(mapInventoryChange),
    modifiedProcesses: list(w.modifiedProcesses).map(mapProcess),
    autoProcesses: Array.isArray(w.autoProcesses) ? w.autoProcesses.map(mapProcess) : undefined,
    errMsg: optStr(w.errMsg),
    errCode: optStr(w.errCode),
    replayed: bool(w.replayed) || undefined,
    warnMsg: optStr(w.warnMsg),
    infoMsg: optStr(w.infoMsg),
    buffedQuantity: num(w.buffedQuantity),
    buffedChance: num(w.buffedChance),
    serverNowMs: optServerTime(w.serverNow),
    resumedAtMs: optServerTime(w.resumedAt),
    createdOnMs: optServerTime(w.createdOn),
  });
}

/** Game state plus the swapped JWT, which the caller persists and must not pass on. */
export function mapGameState(raw: unknown): { state: GameState; jwtToken: string | undefined } {
  const w = requireWire(raw, 'game state');
  const state: GameState = compact({
    gameStateId: requireNumber(w, 'gameStateId', 'game state'),
    gameConfigId: requireNumber(w, 'gameConfigId', 'game state'),
    name: optStr(w.name),
    currentTurn: num(w.currentTurn),
    playerCharInvGuid: optStr(w.playerCharInvGuid),
    startLocInvGuid: optStr(w.startLocInvGuid),
    startLocNodeId: optNum(w.startLocNodeId),
    imgPath: optStr(w.imgPath),
    simName: optStr(w.simName),
    inventory: list(w.inventory).map(mapInventory),
    processes: list(w.processes).map(mapProcess),
  });
  const jwt = optStr(w.jwtToken);
  return { state, jwtToken: jwt && jwt.trim() ? jwt : undefined };
}

/** The largest `serverNowMs` in a mapped process tree, for clock observation. */
export function latestServerNow(processes: readonly Process[]): number | undefined {
  let max: number | undefined;
  const visit = (p: Process): void => {
    if (p.serverNowMs !== undefined && (max === undefined || p.serverNowMs > max)) max = p.serverNowMs;
    p.modifiedProcesses.forEach(visit);
    p.autoProcesses?.forEach(visit);
  };
  processes.forEach(visit);
  return max;
}

/** Wire fields of a process that describe one response, not the process: dropped from a PUT body. */
const RESPONSE_ONLY_FIELDS = ['errMsg', 'errCode', 'replayed', 'warnMsg', 'infoMsg', 'serverNow', 'modifiedProcesses', 'autoProcesses', 'jwtToken'] as const;

/**
 * A request input as a full inventory row with `qtyChg: 0` (the built-in client sends `Inventory[]`). The server answers
 * with it as it was sent when it did not change it, and the answer replaces the row that is known: so all of it is sent.
 */
function toWireInput(row: Inventory): Wire {
  return compact({
    inventoryGuid: row.inventoryGuid,
    resourceLevelId: row.resourceLevelId,
    quantity: row.quantity,
    rscType: row.rscType,
    rscId: row.rscId,
    lvl: row.lvl,
    parentInvGuid: row.parentInvGuid,
    assignedToProcessGuid: row.assignedToProcessGuid,
    name: row.name,
    imgPath: row.imgPath,
    x: row.x ?? undefined, // no position is no key: a server can refuse null here
    y: row.y ?? undefined,
    z: row.z,
    rot: row.rot,
    sc: row.sc,
    fx: row.fx,
    ord: row.ord,
    status: row.status,
    inShop: row.inShop,
    slotTagId: row.slotTagId,
    uiGroup: row.uiGroup,
    tags: row.tags.map(t =>
      compact({
        resourceTagId: t.resourceTagId,
        tagId: t.tagId,
        resourceLevelId: t.resourceLevelId,
        value: t.value,
        max: t.max,
        name: t.name,
        group: t.group,
      }),
    ),
    fullImgPath: row.fullImgPath,
    clientData: row.clientData,
    qtyChg: 0,
  });
}

/**
 * Drops the unmodified echo of a sparse request input from a Start response: the server keeps the
 * request's input rows in `affectedInventory` and only updates one when that same row is modified,
 * so an untouched input comes back with no parent and no change. Merging
 * it would delete the row. A changed input has a parent and survives.
 */
export function dropInputEchoes(process: Process, req: StartProcessRequest): Process {
  const sent = new Set((req.inputs ?? []).map(i => i.inventoryGuid));
  if (sent.size === 0) return process;
  const changes = process.changes.filter(
    c => !(sent.has(c.inventoryGuid) && (c.qtyChg ?? 0) === 0 && c.parentInvGuid === undefined),
  );
  return changes.length === process.changes.length ? process : { ...process, changes };
}

/**
 * The POST body for a new process. Copies only what the caller set (absent keys stay absent), joins
 * `batchGuids`, and sends chosen inputs as full `affectedInventory` rows with `qtyChg: 0`. `totalSeconds`, `totalTurns` and `startTurn` go out
 * only as display hints the built-in client also sends (the server stores them but decides completion from the
 * workflow itself); `completedSeconds` and `status` are never sent. Identity (user, organization) comes from the JWT, but `gameStateId` is sent in the
 * body: the server persists the process and its inventories with `dto.GameStateId`,
 * and 0 violates the game-state foreign key.
 */
export function toWireStart(req: StartProcessRequest, gameStateId: number): Wire {
  const body: Wire = {
    gameStateId,
    processGuid: req.processGuid,
    workflowGuid: req.workflowGuid,
    workflowType: req.workflowType,
    procType: req.procType,
    targetInvGuid: req.targetInvGuid,
    playerInvGuid: req.playerInvGuid,
    locationInvGuid: req.locationInvGuid,
    destParentInvGuid: req.destParentInvGuid,
    batchGuids: req.batchGuids && req.batchGuids.length ? req.batchGuids.join(',') : undefined,
    quantity: req.quantity,
    locX: req.locX,
    locY: req.locY,
    locZ: req.locZ,
    locRot: req.locRot,
    unplace: req.unplace,
    targetNodeId: req.targetNodeId,
    isEnMv: req.isEnMv,
    totalSeconds: req.totalSeconds,
    totalTurns: req.totalTurns,
    startTurn: req.startTurn,
    affectedInventory: req.inputs?.length ? req.inputs.map(toWireInput) : undefined,
  };
  return compact(body);
}

/**
 * The PUT body for advancing a process: the last known wire view of it (the server echoes the DTO
 * after mutating it) with this call's seconds and unpack flag. The body
 * always carries `gameStateId`: the cached view's own when the server sent one, else `gameStateId`.
 */
export function toWireAdvance(cached: Wire, req: AdvanceProcessRequest, gameStateId: number): Wire {
  const body: Wire = { ...cached };
  if (typeof body.gameStateId !== 'number') body.gameStateId = gameStateId;
  for (const k of RESPONSE_ONLY_FIELDS) delete body[k];
  body.completedSeconds = Math.round(req.completedSeconds);
  body.userUnpacking = req.userUnpacking;
  body.affectedInventory = [];
  return body;
}

/**
 * Copy of a wire process as the next PUT should see it, or undefined for a non-process. A process
 * reported `Reactivated` is stored `Active`, so the cached view says Active.
 */
export function cacheableWireProcess(raw: unknown): Wire | undefined {
  if (!isWire(raw) || typeof raw.processGuid !== 'string' || !raw.processGuid) return undefined;
  const copy: Wire = { ...raw };
  delete copy.affectedInventory;
  for (const k of RESPONSE_ONLY_FIELDS) delete copy[k];
  if (copy.status === Status.Reactivated) copy.status = Status.Active;
  return copy;
}

export function mapEndTurn(raw: unknown): EndTurnResult {
  const w = requireWire(raw, 'end-turn result');
  if (!Array.isArray(w.processes)) {
    throw new BackendError('invalid-response', 'The API returned an invalid end-turn result (missing processes).');
  }
  return {
    currentTurn: requireNumber(w, 'currentTurn', 'end-turn result'),
    processes: w.processes.map(mapProcess),
  };
}

/** Wire processes (and their system-triggered children) in a response, for the process cache. */
export function wireProcessesIn(raw: unknown): Wire[] {
  const out: Wire[] = [];
  const visit = (v: unknown): void => {
    if (!isWire(v)) return;
    out.push(v);
    list(v.modifiedProcesses).forEach(visit);
    list(v.autoProcesses).forEach(visit);
  };
  visit(raw);
  return out;
}
