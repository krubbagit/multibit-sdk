// Moving things about in a 3D game, through the whole client. The server here follows the text of the contract with the
// engine (E-7, E-8, E-9), not the SDK: it rounds, merges and turns by its own code.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createClient } from '../client';
import { generateContract } from '../contract/generate';
import type { GameContract } from '../contract/types';
import { fromThree, toThree } from '../coords';
import { BackendError } from '../errors';
import type { ActionResult, Item, Rollback, Save, Spot } from '../index';
import { L579, LOC, PLAYER } from '../rules/__tests__/helpers';
import { memoryStorage } from '../storage';
import { game579Raw, game579Scenes } from '../testing/config-fixtures';
import { jsonResponse, type RecordedCall } from '../testing/fake-fetch';
import { BASE, data, server, wireSave } from '../testing/fake-server';

const contract: GameContract = generateContract(game579Raw, game579Scenes);
const OVERLOOK = 'overlook-guid';
const OVERLOOK_LEVEL = contract.resources.overlook.levels[0].id;
const CRATE = 90001;
const NODES = { [LOC]: 5341, [OVERLOOK]: 5342 };
/** The Overlook is turned by 90 degrees, as in the test value of the contract. */
const layout = [
  { locationNodeId: NODES[LOC], nodeType: 2, resourceId: contract.places.startLocation.resourceId },
  { locationNodeId: NODES[OVERLOOK], nodeType: 2, resourceId: contract.places.overlook.resourceId, originX: 10, originY: 20, originZ: 0, yaw: 90 },
];

type Row = Record<string, any>;

/** Game 579: wood and stone are stacks that can be moved, the axe is one thing with an id for good, and there is a Crate. */
function rules(is3d: boolean): Row {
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

const thing = (inventoryGuid: string, resourceLevelId: number, more: Row = {}): Row => ({ inventoryGuid, resourceLevelId, quantity: 1, status: 2, parentInvGuid: LOC, x: null, y: null, ...more });
const wood = (guid: string, quantity: number, more: Row = {}): Row => thing(guid, L579.wood, { quantity, rscType: 20, ...more });
const stone = (guid: string, quantity: number, more: Row = {}): Row => thing(guid, L579.stone, { quantity, rscType: 20, ...more });
const axe = (more: Row = {}): Row => thing('axe', L579.axe1, { rscType: 3, ...more });
const inBag = { parentInvGuid: PLAYER };
const look = { sc: 2, fx: true };

const awayFromZero = (n: number, digits: number): number => Number((Math.sign(n) * Number(`${Math.round(Number(`${Math.abs(n)}e${digits}`))}e-${digits}`)).toFixed(digits));

/** What the server does with one request; nothing it was not asked for by this test file. */
class World {
  readonly rows: Map<string, Row>;
  place = LOC;
  /** The answers it remembers, by process guid. A restart forgets them. */
  readonly answered = new Map<string, Row>();
  /** What it did, for good: a guid is saved together with what it moved, so a second time fails, unless it is refused before. */
  private readonly saved = new Set<string>();
  /** Requests as they arrived, moves only. */
  readonly moves: Row[] = [];
  /** Numbers the server had to round. */
  rounded = 0;
  private made = 0;

  constructor(rows: Row[]) {
    this.rows = new Map(rows.map(r => [r.inventoryGuid, r]));
  }

  player = (): Row => ({ inventoryGuid: PLAYER, resourceLevelId: L579.frono, rscType: 7, quantity: 1, parentInvGuid: this.place, x: null, y: null });
  at = (guid: string): Row[] => [...this.rows.values()].filter(r => r.parentInvGuid === guid || this.rows.get(r.parentInvGuid)?.parentInvGuid === guid);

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
    const no = (errCode: string): Row => ({ ...body, status: 6, errCode, errMsg: `${errCode}.` });
    const done = (...affectedInventory: Row[]): Row => {
      const answer = { ...body, status: 5, affectedInventory: affectedInventory.map(r => JSON.parse(JSON.stringify(r))) };
      this.answered.set(body.processGuid, answer);
      this.saved.add(body.processGuid);
      return answer;
    };
    const row = this.rows.get(body.targetInvGuid);
    const isRepeat = this.saved.has(body.processGuid);
    if (row?.rscType === 24) {
      if (isRepeat) return undefined;
      this.place = this.place === LOC ? OVERLOOK : LOC;
      return done({ ...places[this.place], qtyChg: 1 }, this.player());
    }
    this.moves.push(body);
    const { destParentInvGuid: to, quantity, locX, locY, locZ = 0, locRot, unplace } = body;
    if (!row || row.quantity === 0) return no('item_not_found');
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

const places: Record<string, Row> = {
  [LOC]: { inventoryGuid: LOC, resourceLevelId: L579.startLocation, rscType: 13, quantity: 1, nodeId: NODES[LOC], x: null, y: null },
  [OVERLOOK]: { inventoryGuid: OVERLOOK, resourceLevelId: OVERLOOK_LEVEL, rscType: 13, quantity: 1, nodeId: NODES[OVERLOOK], x: null, y: null },
};
const nav = (inventoryGuid: string, parentInvGuid: string): Row => thing(inventoryGuid, L579.toOverlook, { rscType: 24, parentInvGuid, x: 1, y: 1 });

/** Decides what becomes of a request: `act` lets the server do it and gives the answer. */
type Fate = (act: () => Response, body: Row) => Response | Promise<Response>;
const offline = (): never => {
  throw new TypeError('offline');
};
const lost: Fate = act => (act(), offline());

async function open(rows: Row[] = [], { is3d = true, optimistic = false } = {}) {
  const world = new World([nav('go', LOC), nav('back', OVERLOOK), thing('gold', L579.gold, { quantity: 99, rscType: 1, ...inBag }), ...rows]);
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

const at = (x: number, y: number, z = 0, more: Row = {}): Row => ({ x, y, z, yaw: 0, scale: 1, mirror: false, ...more });
const code = async (p: Promise<ActionResult<GameContract>>): Promise<string | undefined> => (await p).reason?.code;
const locKeys = (body: Row): Row => Object.fromEntries(Object.entries(body).filter(([key]) => ['locX', 'locY', 'locZ', 'locRot', 'unplace'].includes(key)));

describe.each([false, true])('putting things somewhere (optimistic: %s)', optimistic => {
  it('drops part of a stack at a point; each drop is a thing of its own', async () => {
    const { save, here, bag, sent, world } = await open([wood('wood', 5, inBag)], { optimistic });
    for (const x of [0, -1.23456, 2]) {
      const result = await save.drop('wood', { quantity: 1, at: { x, y: 0 } });
      expect(result).toMatchObject({ status: 'awarded', quantity: 1, changes: [{ key: 'wood', delta: -1 }] });
    }
    expect(here()).toEqual({ 'server-1': at(0, 0), 'server-2': at(-1.235, 0), 'server-3': at(2, 0) });
    expect(bag()).toEqual(['wood:2']);
    expect(sent().map(locKeys)).toEqual([0, -1.235, 2].map(locX => ({ locX, locY: 0, locZ: 0 })));
    expect(world.rounded).toBe(0);
  });

  it('without a point it is as before: no new field, no position, and one stack', async () => {
    const { save, here, sent } = await open([wood('wood', 5, inBag)], { optimistic });
    await save.drop('wood', { quantity: 1 });
    await save.drop('wood', { quantity: 1, at: undefined });
    expect(here()).toEqual({ 'server-1': undefined });
    expect(save.inventory.list('place').find(i => i.id === 'server-1')?.quantity).toBe(2);
    for (const body of sent()) {
      expect(Object.keys(body)).toEqual(['gameStateId', 'processGuid', 'workflowType', 'procType', 'targetInvGuid', 'playerInvGuid', 'locationInvGuid', 'destParentInvGuid', 'quantity']);
    }
  });

  it('the server uses the row of an emptied stack again: its id comes back for another thing', async () => {
    const { save, here, bag } = await open([wood('floor', 1, { x: 3, y: 3, ...look })], { optimistic });
    await save.pickUp('floor');
    expect(here()).toEqual({});
    const [item] = save.inventory.list().filter(i => i.key === 'wood');
    await save.drop(item, { at: { x: -4, y: 0, z: 1, yaw: 30 } });
    expect(here()).toEqual({ floor: at(-4, 0, 1, { yaw: 30 }) });
    expect((await save.pickUp('floor')).status).toBe('awarded');
    expect([here(), bag()]).toEqual([{}, ['server-1:1']]);
  });

  it('moves a thing inside the place: with its size, and its turn unless one is given', async () => {
    const { save, here, sent, bag } = await open([axe({ x: 1, y: 1, z: 0.9, rot: 45, ...look })], { optimistic });
    const kept = { scale: 2, mirror: true };
    const moved = await save.move('axe', { x: 0, y: -2.5 });
    expect(moved).toMatchObject({ status: 'awarded', changes: [], stats: [], finished: [] });
    expect(here()).toEqual({ axe: at(0, -2.5, 0, { yaw: 45, ...kept }) });
    await save.move('axe', { x: 0, y: 0, z: 0.5, yaw: 0 });
    expect(here()).toEqual({ axe: at(0, 0, 0.5, kept) });
    expect(sent()).toMatchObject([1, 1].map(quantity => ({ procType: 1, workflowType: 9, targetInvGuid: 'axe', destParentInvGuid: LOC, quantity })));
    expect(sent().map(locKeys)).toEqual([{ locX: 0, locY: -2.5, locZ: 0 }, { locX: 0, locY: 0, locZ: 0.5, locRot: 0 }]);
    expect(bag()).toEqual([]);
  });

  it('takes a position away, and gives one to what has none', async () => {
    const { save, here, sent } = await open([stone('stone', 3, { x: 1, y: 1 }), stone('loose', 2), wood('wood', 1)], { optimistic });
    const result = await save.unplace('stone');
    expect(result).toMatchObject({ status: 'awarded', changes: [] });
    expect(here()).toEqual({ stone: undefined, loose: undefined, wood: undefined }); // it does not go onto the other one
    expect((await save.unplace('stone')).status).toBe('awarded'); // again
    expect(sent().map(b => [b.quantity, locKeys(b)])).toEqual([[3, { unplace: true }], [3, { unplace: true }]]);
    // The game does not let the player move wood about, but it has to go somewhere.
    expect((await save.move('wood', { x: 2, y: 2 })).status).toBe('awarded');
    expect(here().wood).toEqual(at(2, 2));
    expect(await code(save.move('wood', { x: 3, y: 3 }))).toBe('not_movable');
    expect(await code(save.unplace('wood'))).toBe('not_movable');
  });

  it('what is over already is not finished once more by moving it', async () => {
    const { save } = await open([stone('foe', 1, { rscType: 9, status: 4 })], { optimistic });
    expect(save.inventory.list('place').find(i => i.id === 'foe')).toMatchObject({ done: true, canMove: true });
    expect(await save.move('foe', { x: 1, y: 1 })).toMatchObject({ status: 'awarded', changes: [], finished: [] });
  });

  it('canMove marks what `move` takes', async () => {
    const { save } = await open([axe({ x: 0, y: 0 }), wood('placed', 1, { x: 0, y: 0 }), wood('loose', 1), stone('mine', 1, inBag), thing('crate', CRATE, { rscType: 22, x: 1, y: 1 }), stone('inside', 1, { parentInvGuid: 'crate' })], { optimistic });
    const marked = (items: Item<GameContract>[]) => items.filter(i => i.canMove).map(i => i.id);
    expect(marked(save.inventory.list('place'))).toEqual(['axe', 'loose']);
    expect([marked(save.inventory.list()), marked(save.inventory.contents('crate')), marked([save.player!])]).toEqual([[], [], []]);
    expect(await code(save.move('mine', { x: 1, y: 1 }))).toBe('target_missing');
    expect(await code(save.unplace('inside'))).toBe('target_missing');
  });

  it('what is taken out of the place and put back has no old position', async () => {
    const { save, here } = await open([axe({ x: 5, y: 5, rot: 90, ...look })], { optimistic });
    await save.pickUp('axe');
    await save.drop('axe');
    expect(here()).toEqual({ axe: undefined });
    await save.pickUp('axe');
    await save.drop('axe', { at: { x: -1, y: 0 } });
    expect(here()).toEqual({ axe: at(-1, 0, 0, { scale: 2, mirror: true }) }); // turned as the drop says, or not at all
  });

  it('a wrong point is a mistake in the call, and nothing is sent', async () => {
    const { save, sent, undone } = await open([wood('wood', 1, inBag), axe()], { optimistic });
    for (const spot of [{ x: NaN, y: 1 }, { x: 1 }, { x: 1_000_001, y: 1 }] as Spot[]) {
      await expect(save.drop('wood', { at: spot })).rejects.toMatchObject({ kind: 'precondition' });
      await expect(save.move('axe', spot)).rejects.toMatchObject({ kind: 'precondition' });
    }
    const loose = save.inventory.list('place').find(i => i.id === 'axe')!;
    await expect(save.move('axe', loose.placement!)).rejects.toMatchObject({ kind: 'precondition' });
    expect([sent(), undone]).toEqual([[], []]);
  });

  it('a 2D game has none of this, and nothing is sent', async () => {
    const { save, sent } = await open([wood('wood', 1, inBag), axe({ x: 5, y: 5 })], { is3d: false, optimistic });
    const error = { kind: 'precondition', message: 'This is not a 3D game.' };
    await expect(save.drop('wood', { at: { x: 1, y: 1 } })).rejects.toMatchObject(error);
    await expect(save.move('axe', { x: 1, y: 1 })).rejects.toMatchObject(error);
    await expect(save.unplace('axe')).rejects.toMatchObject(error);
    expect(save.inventory.list('place').filter(i => i.canMove)).toEqual([]);
    expect(sent()).toEqual([]);
  });

  it('a refusal of the server is passed on, and the thing is where it was', async () => {
    const { save, fates, here } = await open([axe({ x: 1, y: 1 })], { optimistic });
    fates.push((_, body) => data({ ...body, status: 6, errCode: 'too_steep', errMsg: 'Trace: at line 12' }));
    const result = await save.move('axe', { x: 9, y: 9 });
    expect(result).toMatchObject({ status: 'failed', reason: { code: 'too_steep' }, changes: [] });
    expect(result.reason!.message).not.toContain('Trace');
    expect(here()).toEqual({ axe: at(1, 1) });
  });

  describe('which place the point is in', () => {
    /** The save has to be read again and cannot be; meanwhile another tab goes to the Overlook. */
    const stale = async () => {
      const w = await open([axe(inBag)], { optimistic });
      w.control.isDown = true;
      expect(await code(w.save.run('wood.buy'))).toBe('no');
      w.world.place = OVERLOOK;
      w.control.isDown = false;
      expect(w.save.place?.key).toBe('startLocation');
      return w;
    };

    it('a drop at a point is refused when the save, once read again, is somewhere else', async () => {
      const { save, world, bag } = await stale();
      expect(await code(save.drop('axe', { at: { x: 1, y: 2 } }))).toBe('place_changed');
      expect([world.moves, save.place?.key, bag()]).toEqual([[], 'overlook', ['axe:1']]);
    });

    it('one without a point goes to the place it finds then, as before', async () => {
      const { save, here } = await stale();
      expect((await save.drop('axe')).status).toBe('awarded');
      expect([save.place?.key, here()]).toEqual(['overlook', { axe: undefined }]);
    });

    it('and a drop during a trip is refused either way', async () => {
      const { save, world } = await open([axe(inBag)], { optimistic });
      const trip = save.travel('toOverlook.travel');
      const drop = save.drop('axe', { at: { x: 1, y: 2 } });
      expect((await trip).place?.key).toBe('overlook');
      expect(await code(drop)).toBe('place_changed');
      expect(world.moves).toEqual([]);
    });

    it('a move is for a thing at its place, so it is not sent from another', async () => {
      const { save, world } = await open([axe({ x: 1, y: 1 })], { optimistic });
      const trip = save.travel('toOverlook.travel');
      const move = save.move('axe', { x: 2, y: 2 });
      await trip;
      expect(await code(move)).toBe('target_missing');
      expect(world.moves).toEqual([]);
    });
  });

  describe('an answer is lost, and the server no longer knows the call', () => {
    beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
    afterEach(() => void vi.useRealTimers());
    const refuse: Fate = () => jsonResponse(400, {});
    /** The call is made, the server acts or not, and only a refusal without a reason comes back, at once or after a repeat. */
    const end = async <T>(w: Awaited<ReturnType<typeof open>>, acted: boolean, make: () => Promise<T>): Promise<T> => {
      if (optimistic) w.fates.push(acted ? lost : offline, refuse);
      else w.fates.push(acted ? act => (act(), jsonResponse(400, {})) : refuse);
      const call = make();
      await vi.advanceTimersByTimeAsync(1000);
      return call;
    };

    it.each<[string, Row, (save: Save<GameContract>) => Promise<ActionResult<GameContract>>, Row | undefined]>([
      ['a move', { x: 1, y: 1, rot: 45 }, save => save.move('axe', { x: 0, y: -2.0004 }), at(0, -2, 0, { yaw: 45 })],
      ['a move with a turn', { x: 1, y: 1, rot: 45 }, save => save.move('axe', { x: 1, y: 1, yaw: 0.2 }), at(1, 1)],
      ['a move of what had no position', {}, save => save.move('axe', { x: 0, y: 0 }), at(0, 0)],
      ['unplace', { x: 1, y: 1 }, save => save.unplace('axe'), undefined],
    ])('%s is looked for where it should be then', async (_, before, make, after) => {
      const yes = await open([axe(before)], { optimistic });
      expect(await end(yes, true, () => make(yes.save))).toMatchObject({ status: 'awarded', changes: [], stats: [], finished: [] });
      expect([yes.here(), yes.undone]).toEqual([{ axe: after }, []]);
      const no = await open([axe(before)], { optimistic });
      const was = no.here();
      expect(await end(no, false, () => make(no.save))).toMatchObject({ status: 'failed', reason: { code: 'rejected' } });
      expect([no.here(), no.undone.length]).toEqual([was, optimistic ? 1 : 0]);
    });

    it.each<[string, Spot | undefined, Row | undefined]>([['at a point', { x: 2, y: 0 }, at(2, 0)], ['without one', undefined, undefined]])(
      'a drop %s is found among others of its kind, and its id with it',
      async (_, spot, after) => {
        const w = await open([wood('other', 1, { x: 1, y: 0 }), wood('wood', 5, inBag)], { optimistic });
        if (spot) w.world.rows.set('third', wood('third', 1)); // has no position, and is not the one
        const drop = end(w, true, () => w.save.drop('wood', { quantity: 2, at: spot }));
        const shown = w.save.inventory.list('place').find(i => i.pending);
        expect(await drop).toMatchObject({ status: 'awarded', quantity: 2, changes: [{ key: 'wood', delta: -2 }] });
        expect(w.here()).toMatchObject({ other: at(1, 0), 'server-1': after });
        expect(w.bag()).toEqual(['wood:3']);
        if (optimistic) {
          expect((await w.save.pickUp(shown!)).status).toBe('awarded');
          expect(w.world.moves[w.world.moves.length - 1].targetInvGuid).toBe('server-1');
        }
      },
    );

    it('a drop on the very point where one of its kind stands is the new stack, not the old one', async () => {
      const w = await open([stone('old', 1, { x: 1, y: 1 }), stone('stone', 4, inBag)], { optimistic });
      const renamed: string[] = [];
      w.save.on('change', change => renamed.push(...(change.renamed?.values() ?? [])));
      const drop = end(w, true, () => w.save.drop('stone', { at: { x: 1, y: 1 } }));
      const shown = w.save.inventory.list('place').find(i => i.pending);
      expect(await drop).toMatchObject({ status: 'awarded', quantity: 4 });
      expect(w.here()).toEqual({ old: at(1, 1), 'server-1': at(1, 1) });
      if (!optimistic) return;
      expect(renamed).toEqual(['server-1']);
      expect((await w.save.move(shown!, { x: 5, y: 5 })).status).toBe('awarded');
      expect(w.here()).toEqual({ old: at(1, 1), 'server-1': at(5, 5) });
    });

    it('a drop without a point is the stack it joined, which was there before', async () => {
      const w = await open([stone('loose', 1), stone('stone', 4, inBag)], { optimistic });
      w.fates.push(() => jsonResponse(400, { code: 'no', message: 'No.' }));
      const pickUp = w.save.pickUp('loose'); // shown as gone, so the drop is shown as a stack of its own
      const drop = end(w, true, () => w.save.drop('stone', { quantity: 2 }));
      const shown = w.save.inventory.list('place').find(i => i.pending);
      expect(await code(pickUp)).toBe('no');
      expect(await drop).toMatchObject({ status: 'awarded', quantity: 2 });
      expect(w.save.inventory.list('place').filter(i => i.key !== 'toOverlook').map(i => [i.id, i.quantity])).toEqual([['loose', 3]]);
      if (!optimistic) return;
      expect((await w.save.move(shown!, { x: 5, y: 5 })).status).toBe('awarded');
      expect(w.here()).toEqual({ loose: at(5, 5) });
    });
  });
});

/** Never called: it only has to compile. Three.js marks its vectors so; their y is the height, which a spot has in z. */
export function aVectorIsNoSpot(save: Save<GameContract>, point: { x: number; y: number; z: number; readonly isVector3: true }, spot: Spot, item: Item<GameContract>): void {
  // @ts-expect-error: convert it with `fromThree`
  void save.move('axe', point);
  // @ts-expect-error: convert it with `fromThree`
  void save.drop('axe', { at: point });
  void save.move('axe', fromThree(point));
  void save.drop('axe', { at: spot });
  if (item.placement) void save.move('axe', item.placement);
}

describe('shown before the answer', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => void vi.useRealTimers());
  const optimistic = true;
  /** Lets a request wait until the test says. */
  const held = () => {
    let release: () => void = () => undefined;
    const gate = new Promise<void>(resolve => (release = resolve));
    const fate: Fate = async act => (await gate, act());
    return { fate, release };
  };

  it('at the point on the next line, and with the same numbers after the answer', async () => {
    const { save, fates } = await open([axe({ ...inBag, ...look, x: 7, y: 7 }), wood('wood', 2, inBag)], { optimistic });
    const one = held();
    fates.push(one.fate);
    const drops = [save.drop('axe', { at: { x: 1.23456, y: -0.00049, z: 0.5, yaw: 270.004 } }), save.drop('wood', { at: { x: 3, y: 3 } })];
    const seen = new Set<string>();
    // By kind: a new stack has another id with the answer, and the order can change with it.
    const spots = () => ['axe', 'wood'].map(key => save.inventory.list('place').find(i => i.key === key)?.placement);
    const [first, second] = spots();
    expect(first).toEqual(at(1.235, 0, 0.5, { yaw: -90, scale: 2, mirror: true }));
    expect(second).toEqual(at(3, 3));
    const renamed: unknown[] = [];
    save.on('change', change => (seen.add(JSON.stringify(spots())), change.renamed && renamed.push([...change.renamed.values()])));
    one.release();
    await Promise.all(drops);
    await vi.advanceTimersByTimeAsync(0);
    expect([...seen]).toEqual([JSON.stringify([first, second])]);
    expect(renamed).toEqual([['server-1']]);
    expect(save.inventory.list('place').filter(i => i.pending)).toEqual([]);
  });

  it('refused: back in the bag, or on its old spot', async () => {
    const { save, here, bag, fates, codes } = await open([axe({ x: 1, y: 1 }), wood('wood', 2, inBag)], { optimistic });
    fates.push(() => jsonResponse(400, { code: 'no', message: 'No.' }), () => jsonResponse(400, { code: 'no', message: 'No.' }));
    const calls = [save.move('axe', { x: 5, y: 5 }), save.drop('wood', { at: { x: 2, y: 2 } })];
    expect([here().axe, Object.keys(here()).length, bag()]).toEqual([at(5, 5), 2, []]);
    await Promise.all(calls);
    expect([here(), bag()]).toEqual([{ axe: at(1, 1) }, ['wood:2']]);
    expect(codes()).toEqual([['move', 'axe', 'no'], ['drop', 'wood', 'no']]);
  });

  it('pick up and drop, two moves, and unplace, all on one line', async () => {
    const { save, here, undone, world } = await open([axe({ x: 1, y: 1, rot: 45 })], { optimistic });
    const calls = [save.pickUp('axe'), save.drop('axe', { at: { x: 2, y: 2 } })];
    expect(here()).toEqual({ axe: at(2, 2) });
    calls.push(save.move('axe', { x: 3, y: 3, yaw: 10 }), save.move('axe', { x: 4, y: 4 }));
    expect(here()).toEqual({ axe: at(4, 4, 0, { yaw: 10 }) });
    calls.push(save.unplace('axe'));
    expect(here()).toEqual({ axe: undefined });
    expect((await Promise.all(calls)).map(r => r.status)).toEqual(Array(5).fill('awarded'));
    expect([here(), undone, world.moves.length]).toEqual([{ axe: undefined }, [], 5]);
  });

  it('two drops of one kind are two things; a dropped one can be moved by the id it was shown with', async () => {
    const { save, here, world } = await open([stone('stone', 3, inBag)], { optimistic });
    const calls = [save.drop('stone', { quantity: 1, at: { x: 1, y: 1 } })];
    const [first] = Object.keys(here());
    calls.push(save.drop('stone', { quantity: 1, at: { x: 1, y: 1 } }));
    expect(Object.values(here())).toEqual([at(1, 1), at(1, 1)]);
    calls.push(save.move(first, { x: -3, y: 0 }));
    expect(here()[first]).toEqual(at(-3, 0));
    await Promise.all(calls);
    expect(here()).toEqual({ 'server-1': at(-3, 0), 'server-2': at(1, 1) });
    expect(world.moves[2].targetInvGuid).toBe('server-1');
  });

  it('a request that gets no answer is sent again as it was, and the server does it once', async () => {
    const { save, here, fates, world, sent } = await open([wood('wood', 2, inBag)], { optimistic });
    fates.push(lost, offline);
    const call = save.drop('wood', { quantity: 1, at: { x: 1, y: 1, yaw: 90 } });
    await vi.advanceTimersByTimeAsync(3000);
    expect((await call).status).toBe('awarded');
    expect([sent().length, new Set(sent().map(b => JSON.stringify(b))).size, world.moves.length]).toEqual([3, 1, 1]);
    expect(here()).toEqual({ 'server-1': at(1, 1, 0, { yaw: 90 }) });
  });
});

/** The code of the README, section "3D", with the least of Three.js that it needs. */
it('the recipe of the README: what is dropped where the player looks is drawn there', async () => {
  class Vector3 {
    constructor(public x = 0, public y = 0, public z = 0) {}
    set(x: number, y: number, z: number): void {
      Object.assign(this, { x, y, z });
    }
    setScalar(n: number): void {
      this.set(n, n, n);
    }
  }
  const newMesh = () => ({ position: new Vector3(), rotation: { y: 0 }, scale: new Vector3() });
  const meshes = new Map<string, ReturnType<typeof newMesh>>();
  const meshOf = (item: Item<typeof contract>) => meshes.get(item.id) ?? meshes.set(item.id, newMesh()).get(item.id)!;
  const player = { rotation: { y: Math.PI / 2 } };
  const { save } = await open([axe(inBag), stone('stone', 1, { x: 1, y: 1, rot: 30 })], { optimistic: true });

  const layout = await save.layout();
  const here = () => layout.find(p => p.id === save.place?.id);
  function draw() {
    const place = here();
    if (!place) return;
    for (const item of save.inventory.list('place')) {
      if (!item.placement) continue;
      const { x, y, z, rotationY } = toThree(item.placement, place);
      const mesh = meshOf(item);
      mesh.position.set(x, y, z);
      mesh.rotation.y = rotationY;
      mesh.scale.setScalar(item.placement.scale);
    }
  }
  function putDown(item: Item<typeof contract>, hit: { point: Vector3 }) {
    const place = here();
    if (place) void save.drop(item, { at: fromThree({ ...hit.point, rotationY: player.rotation.y }, place) });
  }
  function push(item: Item<typeof contract>, hit: { point: Vector3 }) {
    const place = here();
    if (place && item.canMove) void save.move(item, fromThree(hit.point, place));
  }

  const find = (id: string) => [...save.inventory.list(), ...save.inventory.list('place')].find(i => i.id === id)!;
  push(find('stone'), { point: new Vector3(3, 0.5, -2) });
  draw();
  expect(find('stone').placement).toEqual(at(3, -2, 0.5, { yaw: 30 }));
  expect(meshes.get('stone')!.position).toEqual(new Vector3(3, 0.5, -2));
  await save.travel('toOverlook.travel');
  putDown(find('axe'), { point: new Vector3(10, 2, 21) }); // the test value of the contract
  draw();
  expect(find('axe').placement).toEqual(at(1, 0, 2, { yaw: 180 }));
  const mesh = meshes.get('axe')!;
  expect([mesh.position.x, mesh.position.y, mesh.position.z]).toEqual([10, 2, 21].map(n => expect.closeTo(n, 9)));
  expect(mesh.scale.x).toBe(1);
  expect(Math.cos(mesh.rotation.y - player.rotation.y)).toBeCloseTo(1, 9);
  while (save.pending > 0) await new Promise(resolve => setTimeout(resolve, 0));
  expect(find('axe')).toMatchObject({ placement: at(1, 0, 2, { yaw: 180 }) });
});

describe.each([false, true])('whatever gets lost, things stand where the server has them (optimistic: %s)', optimistic => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => void vi.useRealTimers());

  it('random moves, points and trips, with random failures before and after the server acted', async () => {
    let seed = 20261229;
    const random = (n: number): number => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return Math.floor((seed / 2 ** 32) * n);
    };
    const pick = <T>(from: readonly T[]): T => from[random(from.length)];
    const seen: Record<string, number> = { lost: 0, forgotten: 0, awarded: 0, failed: 0, drop: 0, move: 0, unplace: 0, pickUp: 0, travel: 0 };

    for (let round = 0; round < 100; round++) {
      const w = await open([axe({ x: 0, y: 0, rot: 45, ...look }), wood('wood', 5, inBag), stone('stone', 4, { x: -1, y: -1, ...look }), stone('loose', 2)], { optimistic });
      const { save, world, control } = w;
      control.always = act => {
        const chance = random(10);
        if (chance < 5) return act();
        seen.lost++;
        if (chance === 5) return jsonResponse(400, { code: 'SaveBusy', message: 'Busy.' });
        const acted = chance >= 7;
        if (acted) act();
        if (chance === 9) {
          world.answered.clear(); // restarted: it does not know what it has done
          seen.forgotten++;
        }
        return pick([offline, () => jsonResponse(500, {}), () => jsonResponse(400, {})])();
      };
      const spot = (): Spot => ({ x: (random(4000) - 2000) / 1024, y: pick([0, -0.0004, 1.0005]), ...(random(2) && { z: random(900) / 700 }), ...(random(2) && { yaw: random(8000) / 7 - 400 }) });
      const errors: unknown[] = [];
      const calls: Promise<unknown>[] = [];
      for (let n = 0; n < 9; n++) {
        const things = [...save.inventory.list(), ...save.inventory.list('place')].filter(i => i.canDrop || i.canMove || i.canPickUp);
        // An id that waits for the server's is another one in each run, and lists are in that order.
        const known = new Map(things.map(i => [i, JSON.stringify([i.key, i.where, i.quantity, i.placement, i.pending ? '' : i.id])]));
        things.sort((a, b) => (known.get(a)! < known.get(b)! ? -1 : 1));
        const item = pick(things) as Item<GameContract> | undefined; // none: all is in the other place
        const part = item && item.quantity > 1 && random(2) ? { quantity: 1 } : {};
        const options = item?.where === 'player' ? ['drop', 'drop'] : ['pickUp', ...(item?.canMove ? ['move', 'move', 'unplace'] : [])];
        const what = item && random(12) ? pick(options) : 'travel';
        const call: Promise<ActionResult<GameContract>> =
          !item || what === 'travel' ? save.travel('toOverlook.travel')
          : what === 'drop' ? save.drop(item, { ...part, ...(random(4) && { at: spot() }) })
          : what === 'move' ? save.move(item, spot())
          : what === 'unplace' ? save.unplace(item)
          : save.pickUp(item, part);
        calls.push(call.then(r => {
          seen[r.status]++;
          if (r.status === 'awarded') seen[what]++;
        }, e => void errors.push(e)));
        if (random(2)) await vi.advanceTimersByTimeAsync(pick([0, 1000, 40_000]));
      }
      while (save.pending > 0) await vi.advanceTimersByTimeAsync(40_000);
      await Promise.all(calls);
      control.always = undefined;
      await save.catchUp(); // and so the save is up to date, also after a refusal

      expect(errors.filter(e => !(e instanceof BackendError))).toEqual([]);
      const things = (['player', 'place'] as const).flatMap(where => save.inventory.list(where)).filter(i => i.key !== 'toOverlook');
      expect(things.filter(i => i.pending)).toEqual([]);
      const mine = things.map(i => [i.id, i.where, i.quantity, i.placement ?? null]);
      const theirs = [...world.at(PLAYER).map(r => [r, 'player'] as const), ...world.at(world.place).map(r => [r, 'place'] as const)]
        .filter(([r]) => r.quantity > 0 && r.rscType !== 24)
        .map(([r, where]) => [r.inventoryGuid, where, r.quantity, where === 'player' || r.x === null ? null : { x: r.x, y: r.y, z: r.z ?? 0, yaw: r.rot ?? 0, scale: r.sc ?? 1, mirror: !!r.fx }]);
      const sorted = (rows: unknown[]) => rows.map(r => JSON.stringify(r)).sort();
      expect([round, save.place?.id, sorted(mine)]).toEqual([round, String(NODES[world.place as typeof LOC]), sorted(theirs)]);
      // Nothing is made or lost, wherever it is.
      const total = (level: number): number => [...world.rows.values()].reduce((sum, r) => sum + (r.resourceLevelId === level ? r.quantity : 0), 0);
      expect([total(L579.wood), total(L579.stone), total(L579.axe1)]).toEqual([5, 6, 1]);
      expect(world.rounded).toBe(0);
    }
    // Enough of everything happened for this to mean something.
    expect(Math.min(...Object.values(seen))).toBeGreaterThan(30);
  });
});
