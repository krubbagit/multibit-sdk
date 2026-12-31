// A server for tests of a whole 3D game. It follows the text of the contract with the engine (E-7 to E-12), not the SDK: it
// rounds, merges and turns by its own code.
import { createClient, type ClientOptions } from '../client';
import { generateContract } from '../contract/generate';
import type { GameContract } from '../contract/types';
import type { ActionResult, Rollback, Save } from '../index';
import { L579, LOC, PLAYER } from '../rules/__tests__/helpers';
import { memoryStorage } from '../storage';
import { game579Raw, game579Scenes } from './config-fixtures';
import { jsonResponse, type RecordedCall } from './fake-fetch';
import { BASE, data, server, wireSave, type Routes } from './fake-server';

export type Row = Record<string, any>;

export const [CRATE, FLASK, KILN, GHOUL] = [90001, 90002, 90003, 90004];
const action = (workflowGuid: string, workflowType: number, workflowSpecs: Row[] = [], durationSecs = 0): Row => ({
  workflowGuid, workflowType, name: workflowGuid, status: 2, durationSecs, durationTurns: 0, cooldown: 0, autoAward: true, workflowSpecs,
});
const makesWoodHere = [{ specType: 7, resourceLevelId: L579.wood, quantity: 1, whichInv: 3, chance: 100 }];

/**
 * Game 579: wood and stone are stacks that can be moved, the axe is one thing with an id for good, and there is a Crate. A
 * Flask that is carried makes wood at the place, a Kiln does so after 5 seconds, and there is a Ghoul to fight.
 */
export function rules(is3d: boolean): Row {
  const raw = structuredClone(game579Raw) as Row;
  if (is3d) raw.is3d = true;
  const resourceOf = (id: number): Row => raw.resources.find((r: Row) => r.resourceLevels.some((l: Row) => l.resourceLevelId === id));
  resourceOf(L579.wood).meta = '{"canTx":1}';
  resourceOf(L579.stone).meta = resourceOf(L579.axe1).meta = '{"canTx":1,"canDrag":1}';
  resourceOf(L579.frono).resourceLevels[0].cap = 1000;
  raw.resources.push({
    resourceId: CRATE, name: 'Crate', rscType: 22, isUnique: true, status: 2, meta: '{}',
    resourceLevels: [{ resourceLevelId: CRATE, resourceId: CRATE, level: 1, cap: 50, status: 2 }],
  });
  for (const [id, name, rscType, workflows] of [
    [FLASK, 'Flask', 3, [action('brew', 1, makesWoodHere)]],
    [KILN, 'Kiln', 23, [action('fire', 1, makesWoodHere, 5)]],
    [GHOUL, 'Ghoul', 9, [action('attack', 44), action('bite', 43)]],
  ] as const) {
    raw.resources.push({ resourceId: id, name, rscType, isUnique: true, status: 2, meta: '{}', resourceLevels: [{ resourceLevelId: id, resourceId: id, level: 1, status: 2, workflows }] });
  }
  return raw;
}

export const contract: GameContract = generateContract(rules(false), game579Scenes);
export const [OVERLOOK, LAB, CELLAR, FAR, FAR_END] = ['overlook-guid', 'lab-guid', 'cellar-guid', 'far-guid', 'far-end-guid'];
export const NODES: Record<string, number> = { [LOC]: 5341, [OVERLOOK]: 5342, [LAB]: 5343, [CELLAR]: 5344, [FAR]: 5351, [FAR_END]: 5352 };
const mapOf = (guid: string): number => (NODES[guid] > 5350 ? 8 : 7);
/** Which places one can walk between. All but the Overlook are the same location. */
const CONNECTED = [[LOC, LAB], [OVERLOOK, LAB], [LAB, CELLAR], [LOC, FAR], [FAR, FAR_END]];
/** The Overlook is turned by 90 degrees, as in the test value of the contract. */
const layout: Row[] = Object.entries(NODES).map(([guid, locationNodeId]) => ({
  locationNodeId, nodeType: 2, name: guid === LOC || guid === OVERLOOK ? undefined : guid,
  ...(guid === OVERLOOK
    ? { resourceId: contract.places.overlook.resourceId, originX: 10, originY: 20, originZ: 0, yaw: 90 }
    : { resourceId: contract.places.startLocation.resourceId }),
}));

export const thing = (inventoryGuid: string, resourceLevelId: number, more: Row = {}): Row => ({ inventoryGuid, resourceLevelId, quantity: 1, status: 2, parentInvGuid: LOC, x: null, y: null, ...more });
export const wood = (guid: string, quantity: number, more: Row = {}): Row => thing(guid, L579.wood, { quantity, rscType: 20, ...more });
export const stone = (guid: string, quantity: number, more: Row = {}): Row => thing(guid, L579.stone, { quantity, rscType: 20, ...more });
export const axe = (more: Row = {}): Row => thing('axe', L579.axe1, { rscType: 3, ...more });
export const inBag = { parentInvGuid: PLAYER };
export const look = { sc: 2, fx: true };

export const awayFromZero = (n: number, digits: number): number => Number((Math.sign(n) * Number(`${Math.round(Number(`${Math.abs(n)}e${digits}`))}e-${digits}`)).toFixed(digits));

const locationOf = (guid: string): string => (guid === OVERLOOK ? 'Overlook' : 'Start Location');

/** What the server does with one request; nothing it was not asked for by this test file. */
export class World {
  readonly rows: Map<string, Row>;
  place = LOC;
  /** The answers it remembers, by process guid. A restart forgets them. */
  readonly answered = new Map<string, Row>();
  /** What it did, for good: a guid is saved together with what it moved. */
  private readonly saved = new Map<string, Row>();
  /** An engine before chunk E: the second time fails once the answer is forgotten, unless it is refused before. */
  isOld = false;
  /** Requests as they arrived, moves only. */
  readonly moves: Row[] = [];
  /** Entries that took the player somewhere: from, to. */
  readonly entered: [string, string][] = [];
  /** How often the player came to each place. The server has the rows of a map once the player has been on it. */
  readonly visits: Record<string, number> = { [LOC]: 1 };
  /** Actions that take time and run. */
  readonly running = new Map<string, Row>();
  /** The next bite beats the player, who then is in `wakesIn`. The Ghoul stays where the fight was. */
  isDeadly = false;
  /** As long as the save has a row of it. Else they stay where they are. */
  wakesIn = CELLAR;
  /** Beaten and not awake again. Any trip wakes them. */
  isBeaten = false;
  /** What the page keeps with the save. */
  kept: { position?: Row; clientData?: unknown } = {};
  /** Numbers the server had to round. */
  rounded = 0;
  private made = 0;

  constructor(rows: Row[], readonly is3d = true) {
    this.rows = new Map(rows.map(r => [r.inventoryGuid, r]));
  }

  player = (): Row => ({ inventoryGuid: PLAYER, resourceLevelId: L579.frono, rscType: 7, quantity: 1, status: this.isBeaten ? 4 : 2, parentInvGuid: this.place, x: null, y: null });
  at = (guid: string): Row[] => [...this.rows.values()].filter(r => r.parentInvGuid === guid || this.rows.get(r.parentInvGuid)?.parentInvGuid === guid);

  /** As a read gives it, with the name of the place. In an answer it has that of the location, which places can share. */
  placeRow = (guid: string, name = layout.find(n => n.locationNodeId === NODES[guid])!.name): Row => ({
    inventoryGuid: guid, name: name ?? locationOf(guid), resourceLevelId: guid === OVERLOOK ? contract.resources.overlook.levels[0].id : L579.startLocation,
    rscType: 13, quantity: this.visits[guid] ?? 0, nodeId: NODES[guid], x: null, y: null,
  });
  /** What a read of the save has of places: the row of the one the player is at, and not before the first visit. */
  placeRows = (): Row[] => [this.placeRow(this.place)].filter(row => row.quantity > 0);
  nodesOf = (map: number): Row[] =>
    Object.keys(NODES).flatMap((guid, i) => (mapOf(guid) === map ? [{ ...layout[i], ...(this.hasRows(guid) && { invItem: this.placeRow(guid) }) }] : []));
  private hasRows = (guid: string): boolean => Object.keys(this.visits).some(seen => mapOf(seen) === mapOf(guid));

  /** The player comes to a place; as a test calls it, by another tab. */
  goTo(guid: string): Row[] {
    this.place = guid;
    this.isBeaten = false;
    this.visits[guid] = (this.visits[guid] ?? 0) + 1;
    return [{ ...this.placeRow(guid, locationOf(guid)), qtyChg: 1 }, this.player()];
  }

  /** One wood more that lies there. */
  private makeWood(place: string): Row {
    const row = this.at(place).find(r => r.parentInvGuid === place && r.resourceLevelId === L579.wood && r.quantity > 0 && r.x === null)
      ?? wood(`server-${++this.made}`, 0, { parentInvGuid: place });
    const now: Row = { ...row, quantity: row.quantity + 1 };
    this.rows.set(now.inventoryGuid, now);
    return { ...now, qtyChg: 1 };
  }

  /** An action that takes time ends: wood for a stone that lies there, wherever the player is. */
  finish(guid: string): Row | undefined {
    const process = this.running.get(guid);
    if (!process) return undefined;
    this.running.delete(guid);
    const { locationInvGuid: place } = process;
    const fuel = this.at(place).find(r => r.parentInvGuid === place && r.resourceLevelId === L579.stone && r.quantity > 0);
    const left: Row | undefined = fuel && { ...fuel, quantity: fuel.quantity - 1 };
    if (left) this.rows.set(left.inventoryGuid, left);
    return { ...process, status: 5, affectedInventory: [this.makeWood(place), ...(left ? [{ ...left, qtyChg: -1 }] : [])] };
  }

  /** What E-11.3 says about walking into a place. A string is the code of a refusal. */
  private enter({ targetNodeId, locationInvGuid, playerInvGuid }: Row): Row[] | string {
    const to = Object.keys(NODES).find(guid => NODES[guid] === targetNodeId);
    if (playerInvGuid !== PLAYER) return 'not_the_player';
    if (!to) return 'place_not_found';
    if (to === this.place && !this.isBeaten) return [{ ...this.placeRow(to, locationOf(to)), qtyChg: 0 }, { ...this.player(), qtyChg: 0 }];
    if (locationInvGuid !== this.place) return 'not_at_place';
    if (to !== this.place && !CONNECTED.some(pair => pair.includes(to) && pair.includes(this.place))) return 'place_not_connected';
    this.entered.push([this.place, to]);
    return this.goTo(to);
  }

  /** The start of an action, or undefined for one this server does not have. */
  private act({ workflowGuid, targetInvGuid, locationInvGuid }: Row): Row[] | undefined {
    const foe = [...this.rows.values()].find(r => r.rscType === 9);
    switch (workflowGuid) {
      case 'brew':
        return [this.makeWood(locationInvGuid)];
      case 'attack': {
        if (foe?.inventoryGuid !== targetInvGuid || foe?.parentInvGuid !== this.place) return undefined;
        this.rows.set(targetInvGuid, { ...foe, parentInvGuid: PLAYER });
        return [{ ...foe, parentInvGuid: PLAYER, qtyChg: 1 }];
      }
      case 'bite': {
        if (!this.isDeadly || !foe) return [];
        this.isDeadly = false;
        const [before, after] = [{ ...this.player(), quantity: 0, qtyChg: -1 }, { ...foe, parentInvGuid: this.place }];
        this.rows.set(foe.inventoryGuid, after);
        if (this.hasRows(this.wakesIn)) this.place = this.wakesIn; // which is no visit
        this.isBeaten = true;
        return [before, { ...this.player(), qtyChg: 1 }, after]; // without the row of the place
      }
      default:
        return undefined;
    }
  }

  /** What E-11.1 says about the position and the client data. A string is the code of a refusal. */
  keep(body: Row): Row | string {
    const { position: at, clientData } = body;
    const levels = (v: unknown): number => (typeof v === 'object' && v !== null ? 1 + Math.max(0, ...Object.values(v).map(levels)) : 0);
    if (at === undefined && clientData === undefined) return 'nothing_to_save';
    if (at && [at.nodeId, at.x, at.y].some(n => typeof n !== 'number')) return 'invalid_position';
    if (at && [at.x, at.y, at.z ?? 0].some(n => Math.abs(n) > 1_000_000)) return 'position_out_of_range';
    if (levels(clientData) > 32) return 'invalid_client_data';
    if (new TextEncoder().encode(JSON.stringify(clientData)).length > 16_384) return 'client_data_too_large';
    const positionSaved = !at || at.nodeId === NODES[this.place];
    if (at !== undefined && positionSaved) this.kept.position = at ?? undefined;
    if (clientData !== undefined) this.kept.clientData = clientData ?? undefined;
    return { ...(at !== undefined && { positionSaved }), ...(clientData !== undefined && { clientDataSaved: true }) };
  }
  /** What E-12 says about the data of items; a string is the code of a refusal. Only here does a row get its data. */
  keepItems({ items }: Row): Row | string {
    if (!Array.isArray(items) || items.length > 50 || new Set(items.map(i => i.inventoryGuid)).size < items.length) return 'invalid_items';
    if (items.length === 0) return 'nothing_to_save';
    const [saved, refused]: [string[], Row[]] = [[], []];
    for (const { inventoryGuid, clientData } of items) {
      const row = inventoryGuid === PLAYER ? undefined : this.rows.get(inventoryGuid);
      const code = !row || row.quantity === 0 ? 'item_not_found'
        : [L579.wood, L579.stone, L579.gold].includes(row.resourceLevelId) ? 'item_stacks'
        : new TextEncoder().encode(JSON.stringify(clientData)).length > 2048 ? 'client_data_too_large' : undefined;
      if (code) refused.push({ inventoryGuid, code });
      else {
        this.rows.set(inventoryGuid, { ...row, clientData: clientData ?? undefined });
        saved.push(inventoryGuid);
      }
    }
    return { saved, refused };
  }
  /** As a read of the save has them. */
  keptNow = (): Row => ({ ...this.kept, position: this.kept.position?.nodeId === NODES[this.place] ? this.kept.position : undefined });

  /** A place the player is not in, or a chest that stands there. */
  private isElsewhere(guid: string): boolean {
    const place = guid in NODES ? guid : this.rows.get(guid)?.parentInvGuid;
    return place in NODES && place !== this.place;
  }

  private round(n: number, digits: number): number {
    const now = awayFromZero(n, digits);
    if (!Object.is(now, n)) this.rounded++;
    return now;
  }

  private turn(yaw: number | undefined): number | undefined {
    if (yaw === undefined) return undefined;
    let turn = yaw % 360;
    if (turn <= -180) turn += 360;
    if (turn > 180) turn -= 360;
    return Math.abs(turn) < 0.5 ? undefined : this.round(turn, 2);
  }

  /** The answer, or undefined when it fails while saving. `refused` is the code of a 400. */
  process(body: Row): Row | undefined {
    const known = this.answered.get(body.processGuid);
    if (known) return known;
    const isRepeat = this.saved.has(body.processGuid);
    if (isRepeat && !this.isOld) return { ...this.saved.get(body.processGuid), status: this.running.has(body.processGuid) ? 2 : 5, affectedInventory: [], replayed: true };
    const no = (errCode: string): Row => ({ ...body, status: 6, errCode, errMsg: `${errCode}.` });
    const done = (...affectedInventory: Row[]): Row => {
      const answer = { ...body, status: 5, affectedInventory: affectedInventory.map(r => JSON.parse(JSON.stringify(r))) };
      this.answered.set(body.processGuid, answer);
      this.saved.set(body.processGuid, body);
      return answer;
    };
    const row = this.rows.get(body.targetInvGuid);
    if (row?.rscType === 24) {
      if (isRepeat) return undefined;
      return done(...this.goTo(this.place === LOC ? OVERLOOK : LOC));
    }
    if (body.procType === 0) {
      if (isRepeat) return { refused: 'no' };
      if (body.workflowType === 8) {
        const rows = this.enter(body);
        return typeof rows === 'string' ? { refused: rows } : done(...rows);
      }
      if (body.workflowGuid === 'fire') {
        const process = { ...body, status: 2, affectedInventory: [] };
        this.running.set(body.processGuid, process);
        this.saved.set(body.processGuid, body);
        this.answered.set(body.processGuid, process);
        return process;
      }
      const rows = this.act(body);
      return rows ? done(...rows) : { refused: 'no' };
    }
    this.moves.push(body);
    const { destParentInvGuid: to, quantity, locX, locY, locZ = 0, locRot, unplace } = body;
    if (!row || row.quantity === 0) return no('item_not_found');
    if (this.is3d && !this.isOld && [row.parentInvGuid, to].some(guid => this.isElsewhere(guid))) return no('not_at_place');
    if (!(quantity >= 1) || quantity > row.quantity) return no('quantity_out_of_range');
    const isSame = to === row.parentInvGuid;
    if (unplace && !isSame) return no('destination_not_found');
    if ((locX === undefined) !== (locY === undefined)) return no('transfer_failed');
    if (locX !== undefined && [locX, locY, locZ].some(n => Math.abs(n) > 1_000_000)) return no('position_out_of_range');
    if (isRepeat) return undefined;
    const isPoint = locX !== undefined && !unplace && to in NODES; // into a bag or a chest it is ignored
    const position = isPoint ? { x: this.round(locX, 3), y: this.round(locY, 3), z: this.round(locZ, 3) } : { x: null, y: null, z: undefined };
    const put = (r: Row): Row => (this.rows.set(r.inventoryGuid, r), r);
    if (isSame) {
      if (!isPoint && !unplace) return done({ ...row, qtyChg: 0 });
      return done({ ...put({ ...row, ...position, ...(isPoint && locRot !== undefined && { rot: this.turn(locRot) }) }), qtyChg: quantity });
    }
    if (row.resourceLevelId === L579.axe1) {
      return done({ ...row, quantity: 0, qtyChg: -1 }, { ...put({ ...row, parentInvGuid: to, ...position, rot: isPoint ? this.turn(locRot) : undefined }), qtyChg: 1 });
    }
    const alike = this.at(to).filter(r => r.parentInvGuid === to && r.resourceLevelId === row.resourceLevelId);
    const onto = isPoint ? undefined : alike.find(r => r.quantity > 0 && r.x === null);
    const emptied = alike.find(r => r.quantity === 0); // used again, with its id
    const fresh = { ...row, inventoryGuid: emptied?.inventoryGuid ?? `server-${++this.made}`, parentInvGuid: to, quantity: 0, ...position, rot: isPoint ? this.turn(locRot) : undefined, sc: undefined, fx: undefined };
    const left = put({ ...row, quantity: row.quantity - quantity });
    const now = put({ ...(onto ?? fresh), quantity: (onto?.quantity ?? 0) + quantity });
    return done({ ...left, qtyChg: -quantity }, { ...now, qtyChg: quantity });
  }
}

export const nav = (inventoryGuid: string, parentInvGuid: string): Row => thing(inventoryGuid, L579.toOverlook, { rscType: 24, parentInvGuid, x: 1, y: 1 });

/** Decides what becomes of a request: `act` lets the server do it and gives the answer. */
export type Fate = (act: () => Response, body: Row) => Response | Promise<Response>;
export const offline = (): never => {
  throw new TypeError('offline');
};
export const lost: Fate = act => (act(), offline());

interface OpenOptions extends Pick<ClientOptions<GameContract>, 'places' | 'optimistic' | 'arrivalMarker'> {
  is3d?: boolean;
  /** Instead of what the server does by itself. */
  routes?: (world: () => World) => Routes;
}

export async function open(rows: Row[] = [], { is3d = true, optimistic = false, places, arrivalMarker, routes = () => ({}) }: OpenOptions = {}) {
  const world = new World([nav('go', LOC), nav('back', OVERLOOK), thing('gold', L579.gold, { quantity: 99, rscType: 1, ...inBag }), ...rows], is3d);
  /** For the next requests, in order; the server just answers the others. */
  const fates: Fate[] = [];
  const control = { isDown: false, always: undefined as Fate | undefined, saving: undefined as Fate | undefined };
  const read = (answer: () => unknown) => () => (control.isDown ? offline() : data(answer()));
  const s = server({
    'GET /GameConfig/579': () => data(rules(is3d)),
    'GET /GameState/latestForGame/579': () => data(1),
    'GET /GameState/1': read(() => ({ ...wireSave(1), inventory: [...world.placeRows(), world.player(), wireSave(1).inventory.find(i => i.inShop), ...world.at(PLAYER)], processes: [...world.running.values()], ...world.keptNow() })),
    'PUT /GameState/1/position': (call: RecordedCall) => {
      const body = JSON.parse(call.body ?? '');
      const act = (): Response => {
        if (world.isOld) return jsonResponse(404, {});
        const answer = world.keep(body);
        return typeof answer === 'string' ? jsonResponse(400, { code: answer }) : data(answer);
      };
      return (control.saving ?? (go => go()))(act, body);
    },
    'PUT /GameState/1/itemClientData': (call: RecordedCall) => {
      const body = JSON.parse(call.body ?? '');
      const act = (): Response => {
        if (world.isOld) return jsonResponse(404, {});
        const answer = world.keepItems(body);
        return typeof answer === 'string' ? jsonResponse(400, { code: answer }) : data(answer);
      };
      return (control.saving ?? (go => go()))(act, body);
    },
    'GET /Processes/updateProcesses': () => data([]),
    'GET /LocationMaps/forGame/579': () => data([{ locationMapId: 7 }, { locationMapId: 8 }]),
    'GET /LocationNodes/forMap/7': read(() => world.nodesOf(7)),
    'GET /LocationNodes/forMap/8': read(() => world.nodesOf(8)),
    ...Object.fromEntries(Object.keys(NODES).flatMap(guid => [
      [`GET /Inventories/forLocation/${guid}`, read(() => world.at(guid))],
      ...['Stories', 'LocationStories'].map(what => [`GET /${what}/forLocation/${guid}`, () => data([])]),
    ])),
    'POST /Processes': (call: RecordedCall) => {
      const body = JSON.parse(call.body ?? '');
      const act = (): Response => {
        const answer = world.process(body);
        if (answer?.refused) return jsonResponse(400, { message: `Failed to execute Process: ${answer.refused}`, code: answer.refused });
        return answer ? data(answer) : jsonResponse(400, {});
      };
      return (fates.shift() ?? control.always ?? (go => go()))(act, body);
    },
    'PUT /Processes/*': (call: RecordedCall) => {
      const body = JSON.parse(call.body ?? '');
      const act = (): Response => {
        const answer = world.finish(body.processGuid);
        return answer ? data(answer) : jsonResponse(400, { message: 'No.', code: 'no' });
      };
      return (control.always ?? (go => go()))(act, body);
    },
    ...routes(() => world),
  });
  const client = createClient({ contract, baseUrl: BASE, storage: memoryStorage(), fetch: s.impl, optimistic, arrivalMarker, ...(places && { places }) });
  await client.players.guest();
  const save: Save<GameContract> = await client.saves.latestOrNew();
  const undone: Rollback[] = [];
  save.on('rollback', u => undone.push(u));
  const sent = (): Row[] => s.calls.filter(c => c.route === 'POST /Processes').map(c => JSON.parse(c.body ?? ''));
  const here = (): Row => Object.fromEntries(save.inventory.list('place').filter(i => i.key !== 'toOverlook').map(i => [i.id, i.placement]));
  const bag = (): string[] => save.inventory.list().filter(i => i.key !== 'gold').map(i => `${i.id}:${i.quantity}`);
  return { s, client, save, world, fates, control, undone, sent, here, bag, codes: () => undone.map(u => [u.call, u.subject, u.reason.code]) };
}

export const at = (x: number, y: number, z = 0, more: Row = {}): Row => ({ x, y, z, yaw: 0, scale: 1, mirror: false, ...more });
export const code = async (p: Promise<ActionResult<GameContract>>): Promise<string | undefined> => (await p).reason?.code;
export const locKeys = (body: Row): Row => Object.fromEntries(Object.entries(body).filter(([key]) => ['locX', 'locY', 'locZ', 'locRot', 'unplace'].includes(key)));
