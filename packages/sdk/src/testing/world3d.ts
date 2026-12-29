// A server for tests of a whole 3D game. It follows the text of the contract with the engine (E-7 to E-11), not the SDK: it
// rounds, merges and turns by its own code.
import { createClient } from '../client';
import { generateContract } from '../contract/generate';
import type { GameContract } from '../contract/types';
import type { ActionResult, Rollback, Save } from '../index';
import { L579, LOC, PLAYER } from '../rules/__tests__/helpers';
import { memoryStorage } from '../storage';
import { game579Raw, game579Scenes } from './config-fixtures';
import { jsonResponse, type RecordedCall } from './fake-fetch';
import { BASE, data, server, wireSave } from './fake-server';

export const contract: GameContract = generateContract(game579Raw, game579Scenes);
export const OVERLOOK = 'overlook-guid';
export const OVERLOOK_LEVEL = contract.resources.overlook.levels[0].id;
export const CRATE = 90001;
export const NODES = { [LOC]: 5341, [OVERLOOK]: 5342 };
/** The Overlook is turned by 90 degrees, as in the test value of the contract. */
export const layout = [
  { locationNodeId: NODES[LOC], nodeType: 2, resourceId: contract.places.startLocation.resourceId },
  { locationNodeId: NODES[OVERLOOK], nodeType: 2, resourceId: contract.places.overlook.resourceId, originX: 10, originY: 20, originZ: 0, yaw: 90 },
];

export type Row = Record<string, any>;

/** Game 579: wood and stone are stacks that can be moved, the axe is one thing with an id for good, and there is a Crate. */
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
  return raw;
}

export const thing = (inventoryGuid: string, resourceLevelId: number, more: Row = {}): Row => ({ inventoryGuid, resourceLevelId, quantity: 1, status: 2, parentInvGuid: LOC, x: null, y: null, ...more });
export const wood = (guid: string, quantity: number, more: Row = {}): Row => thing(guid, L579.wood, { quantity, rscType: 20, ...more });
export const stone = (guid: string, quantity: number, more: Row = {}): Row => thing(guid, L579.stone, { quantity, rscType: 20, ...more });
export const axe = (more: Row = {}): Row => thing('axe', L579.axe1, { rscType: 3, ...more });
export const inBag = { parentInvGuid: PLAYER };
export const look = { sc: 2, fx: true };

export const awayFromZero = (n: number, digits: number): number => Number((Math.sign(n) * Number(`${Math.round(Number(`${Math.abs(n)}e${digits}`))}e-${digits}`)).toFixed(digits));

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
  /** Numbers the server had to round. */
  rounded = 0;
  private made = 0;

  constructor(rows: Row[], readonly is3d = true) {
    this.rows = new Map(rows.map(r => [r.inventoryGuid, r]));
  }

  player = (): Row => ({ inventoryGuid: PLAYER, resourceLevelId: L579.frono, rscType: 7, quantity: 1, parentInvGuid: this.place, x: null, y: null });
  at = (guid: string): Row[] => [...this.rows.values()].filter(r => r.parentInvGuid === guid || this.rows.get(r.parentInvGuid)?.parentInvGuid === guid);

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

  /** The answer, or undefined when it fails while saving. */
  process(body: Row): Row | undefined {
    const known = this.answered.get(body.processGuid);
    if (known) return known;
    const isRepeat = this.saved.has(body.processGuid);
    if (isRepeat && !this.isOld) return { ...this.saved.get(body.processGuid), status: 5, affectedInventory: [], replayed: true };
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
      this.place = this.place === LOC ? OVERLOOK : LOC;
      return done({ ...places[this.place], qtyChg: 1 }, this.player());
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

export const places: Record<string, Row> = {
  [LOC]: { inventoryGuid: LOC, resourceLevelId: L579.startLocation, rscType: 13, quantity: 1, nodeId: NODES[LOC], x: null, y: null },
  [OVERLOOK]: { inventoryGuid: OVERLOOK, resourceLevelId: OVERLOOK_LEVEL, rscType: 13, quantity: 1, nodeId: NODES[OVERLOOK], x: null, y: null },
};
export const nav = (inventoryGuid: string, parentInvGuid: string): Row => thing(inventoryGuid, L579.toOverlook, { rscType: 24, parentInvGuid, x: 1, y: 1 });

/** Decides what becomes of a request: `act` lets the server do it and gives the answer. */
export type Fate = (act: () => Response, body: Row) => Response | Promise<Response>;
export const offline = (): never => {
  throw new TypeError('offline');
};
export const lost: Fate = act => (act(), offline());

export async function open(rows: Row[] = [], { is3d = true, optimistic = false } = {}) {
  const world = new World([nav('go', LOC), nav('back', OVERLOOK), thing('gold', L579.gold, { quantity: 99, rscType: 1, ...inBag }), ...rows], is3d);
  /** For the next requests, in order; the server just answers the others. */
  const fates: Fate[] = [];
  const control = { isDown: false, always: undefined as Fate | undefined };
  const read = (answer: () => unknown) => () => (control.isDown ? offline() : data(answer()));
  const s = server({
    'GET /GameConfig/579': () => data(rules(is3d)),
    'GET /GameState/latestForGame/579': () => data(1),
    'GET /GameState/1': read(() => ({ ...wireSave(1), inventory: [...Object.values(places), world.player(), wireSave(1).inventory.find(i => i.inShop), ...world.at(PLAYER)] })),
    'GET /Processes/updateProcesses': () => data([]),
    'GET /LocationMaps/forGame/579': () => data([{ locationMapId: 7 }]),
    'GET /LocationNodes/forMap/7': () => data(layout),
    ...Object.fromEntries(Object.keys(NODES).flatMap(guid => [
      [`GET /Inventories/forLocation/${guid}`, read(() => world.at(guid))],
      ...['Stories', 'LocationStories'].map(what => [`GET /${what}/forLocation/${guid}`, () => data([])]),
    ])),
    'POST /Processes': (call: RecordedCall) => {
      const body = JSON.parse(call.body ?? '');
      // A start of a workflow that is no trip: this server has none.
      const act = (): Response => {
        if (body.procType !== 1 && world.rows.get(body.targetInvGuid)?.rscType !== 24) return jsonResponse(400, { message: 'No.', code: 'no' });
        const answer = world.process(body);
        return answer ? data(answer) : jsonResponse(400, {});
      };
      return (fates.shift() ?? control.always ?? (go => go()))(act, body);
    },
  });
  const client = createClient({ contract, baseUrl: BASE, storage: memoryStorage(), fetch: s.impl, optimistic });
  await client.players.guest();
  const save: Save<GameContract> = await client.saves.latestOrNew();
  const undone: Rollback[] = [];
  save.on('rollback', u => undone.push(u));
  const sent = (): Row[] => s.calls.filter(c => c.route === 'POST /Processes').map(c => JSON.parse(c.body ?? ''));
  const here = (): Row => Object.fromEntries(save.inventory.list('place').filter(i => i.key !== 'toOverlook').map(i => [i.id, i.placement]));
  const bag = (): string[] => save.inventory.list().filter(i => i.key !== 'gold').map(i => `${i.id}:${i.quantity}`);
  return { s, save, world, fates, control, undone, sent, here, bag, codes: () => undone.map(u => [u.call, u.subject, u.reason.code]) };
}

export const at = (x: number, y: number, z = 0, more: Row = {}): Row => ({ x, y, z, yaw: 0, scale: 1, mirror: false, ...more });
export const code = async (p: Promise<ActionResult<GameContract>>): Promise<string | undefined> => (await p).reason?.code;
export const locKeys = (body: Row): Row => Object.fromEntries(Object.entries(body).filter(([key]) => ['locX', 'locY', 'locZ', 'locRot', 'unplace'].includes(key)));
