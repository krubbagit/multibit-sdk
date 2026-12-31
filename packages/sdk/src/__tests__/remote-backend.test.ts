import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RemoteBackend } from '../remote-backend';
import { BackendError } from '../errors';
import { EntityStatus, ProcessType, WorkflowType } from '../domain';
import { NULL_GUID } from '../domain';
import type { Inventory } from '../domain';
import { deferred } from '../testing/deferred';
import { emptyResponse, fakeFetch, jsonResponse, localStorage, makeJwt, setToken, testTokens } from '../testing/fake-fetch';

const BASE = 'https://api.test/api';
const OLD_TOKEN = makeJwt({}, 'old');
const NEW_TOKEN = makeJwt({}, 'new');

function make(...responses: Parameters<typeof fakeFetch>) {
  const f = fakeFetch(...responses);
  const backend = new RemoteBackend({ baseUrl: BASE, tokens: testTokens(), fetchImpl: f.impl, nowFn: () => 1_000_000 });
  return { backend, ...f };
}

/**
 * A backend that has already loaded game 42 (response without a JWT swap, so the token stays
 * OLD_TOKEN). The load's own request is removed from `calls`/`mock`, so tests index from 0.
 */
async function makeLoaded(...responses: Parameters<typeof fakeFetch>) {
  const made = make(jsonResponse(200, { data: { ...wireState, jwtToken: undefined } }), ...responses);
  await made.backend.loadGame(42);
  made.calls.length = 0;
  made.mock.mockClear();
  return made;
}

const wireState = {
  gameStateId: 42,
  gameConfigId: 7,
  name: 'Save',
  currentTurn: 3,
  playerCharInvGuid: 'pc-guid',
  startLocInvGuid: 'sl-guid',
  startLocNodeId: 9,
  jwtToken: NEW_TOKEN,
  inventory: [
    { inventoryGuid: 'i1', resourceLevelId: 1, quantity: 2, rscType: 1, rscId: 4, lvl: 1, x: 0, y: 0, ord: 1 },
  ],
  processes: [],
};

const wireConfig = {
  gameConfigId: 7,
  organizationId: 19,
  name: 'Cfg',
  isTurnBased: false,
  hoursPerTurn: 1,
  secPerHour: 60,
  screenWidth: 100,
  screenHeight: 50,
  isPublic: false,
  pubLvl: 1,
  playerRscLvlId: 100,
  resources: [{ resourceId: 1, name: 'Ore', rscType: 20, resourceLevels: [] }],
};

async function errorOf(p: Promise<unknown>): Promise<BackendError> {
  const e = await p.then(
    () => null,
    (x: unknown) => x,
  );
  expect(e).toBeInstanceOf(BackendError);
  return e as BackendError;
}

beforeEach(() => {
  localStorage.removeItem('token');
  setToken(OLD_TOKEN);
});

describe('RemoteBackend identity', () => {
  it('reports its id and credentials', () => {
    const { backend } = make();
    expect(backend.id).toBe('remote');
    expect(backend.auth.hasCredentials()).toBe(true);
    backend.auth.clear();
    expect(backend.auth.hasCredentials()).toBe(false);
  });
});

describe('loadGame', () => {
  it('GETs GameState/{id}, persists the swapped JWT and strips it from the result', async () => {
    const { backend, calls } = make(jsonResponse(200, { data: wireState }));
    const state = await backend.loadGame(42);
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe('GET');
    expect(calls[0].url).toBe(`${BASE}/GameState/42`);
    expect(calls[0].headers.authorization).toBe(`Bearer ${OLD_TOKEN}`);
    expect(localStorage.getItem('token')).toBe(NEW_TOKEN);
    expect('jwtToken' in state).toBe(false);
    expect(state).toMatchObject({
      gameStateId: 42,
      gameConfigId: 7,
      currentTurn: 3,
      playerCharInvGuid: 'pc-guid',
      startLocInvGuid: 'sl-guid',
      startLocNodeId: 9,
    });
    expect(state.inventory).toHaveLength(1);
    expect(state.processes).toEqual([]);
  });

  it('leaves the token alone when the response carries no jwtToken', async () => {
    const { jwtToken: _omit, ...noJwt } = wireState;
    const { backend } = make(jsonResponse(200, { data: noJwt }));
    await backend.loadGame(42);
    expect(localStorage.getItem('token')).toBe(OLD_TOKEN);
  });

  it('a 400 "Game state not found or unauthorized" is rejected, token untouched', async () => {
    const { backend } = make(jsonResponse(400, { message: 'Game state not found or unauthorized' }));
    const e = await errorOf(backend.loadGame(42));
    expect(e.kind).toBe('rejected');
    expect(e.message).toBe('Game state not found or unauthorized');
    expect(localStorage.getItem('token')).toBe(OLD_TOKEN);
  });

  it('200 without data is invalid-response and does not touch the token', async () => {
    const { backend } = make(jsonResponse(200, { message: 'ok' }));
    expect((await errorOf(backend.loadGame(42))).kind).toBe('invalid-response');
    expect(localStorage.getItem('token')).toBe(OLD_TOKEN);
  });
});

describe('the position and the client data of a save', () => {
  const load = async (more: object) => {
    const { backend } = make(jsonResponse(200, { data: { ...wireState, ...more } }));
    return backend.loadGame(42);
  };

  it('are read with the save', async () => {
    const more = { position: { nodeId: 9, x: 1.5, y: -3, z: 2, yaw: 90 }, clientData: { flags: [1] } };
    expect(await load(more)).toMatchObject(more);
    const { position, clientData } = await load({});
    expect([position, clientData]).toEqual([undefined, undefined]);
  });

  it('are sent as they are, in the same step', async () => {
    const { backend, calls, mock } = make(...[1, 2].map(() => jsonResponse(200, { data: { clientDataSaved: true } })));
    const body = '{"clientData":{"b":1,"a":"\u00e9"}}';
    const answer = backend.saveState(42, body, true);
    expect(calls).toEqual([{ url: `${BASE}/GameState/42/position`, method: 'PUT', headers: expect.objectContaining({ authorization: `Bearer ${OLD_TOKEN}`, 'content-type': 'application/json' }), body, keepalive: true }]);
    expect(await answer).toEqual({ clientDataSaved: true });
    await backend.saveState(42, body, false);
    expect(mock.mock.calls[1][1]).not.toHaveProperty('keepalive');
  });
});

describe('the client data of items', () => {
  it('is sent as it is, in the same step, and the answer tells what was refused', async () => {
    const refused = [{ inventoryGuid: 'a', code: 'item_stacks' }];
    const { backend, calls } = make(jsonResponse(200, { data: { saved: [], refused } }));
    const body = '{"items":[{"inventoryGuid":"a","clientData":{"b":1}}]}';
    const answer = backend.saveItems(42, body, true);
    expect(calls).toMatchObject([{ url: `${BASE}/GameState/42/itemClientData`, method: 'PUT', body, keepalive: true }]);
    expect(await answer).toEqual({ saved: [], refused });
  });

  it('is read with a row and frozen; null and nothing are the same', async () => {
    const values = [{ lamp: { on: true } }, null, undefined, 0, false];
    const { backend } = make(jsonResponse(200, { data: values.map((clientData, i) => ({ inventoryGuid: `i${i}`, resourceLevelId: 1, quantity: 1, clientData })) }));
    const rows = await backend.inventoryForLocation('loc');
    expect(rows.map(r => r.clientData)).toEqual([{ lamp: { on: true } }, undefined, undefined, 0, false]);
    expect(rows[1]).not.toHaveProperty('clientData');
    expect(() => ((rows[0].clientData as any).lamp.on = false)).toThrow(TypeError);
  });
});

describe('two states asked for at once', () => {
  /** Answers each request when the test says so, in any order. */
  function byHand() {
    const answers: ((saveId: number) => void)[] = [];
    const bodies: unknown[] = [];
    const fetchImpl = ((_url: RequestInfo | URL, init?: RequestInit) => {
      if (init?.body) bodies.push(JSON.parse(String(init.body)));
      const answer = deferred<Response>();
      answers.push(gameStateId =>
        answer.resolve(jsonResponse(200, { data: { ...wireState, gameStateId, jwtToken: makeJwt({}, `save-${gameStateId}`) } })),
      );
      return answer.promise;
    }) as typeof fetch;
    return { answers, bodies, backend: new RemoteBackend({ baseUrl: BASE, tokens: testTokens(), fetchImpl, nowFn: () => 1_000_000 }) };
  }

  it.each(['loadGame', 'resetGame', 'newGame'] as const)('the answer to an older %s changes nothing in the session', async older => {
    const { backend, answers, bodies } = byHand();
    const first = older === 'newGame' ? backend.newGame(7, { playerRscLvlId: 1 }) : backend[older](1);
    const second = backend.loadGame(2);
    answers[1](2);
    await second;
    answers[0](1);
    expect((await first).gameStateId).toBe(1);
    expect(localStorage.getItem('token')).toBe(makeJwt({}, 'save-2'));
    void backend.startProcess({ processGuid: 'p', targetInvGuid: 't', quantity: 1 } as never);
    expect(bodies.at(-1)).toMatchObject({ gameStateId: 2 });
  });

  it('nor when it comes first', async () => {
    const { backend, answers } = byHand();
    const first = backend.loadGame(1);
    void backend.loadGame(2);
    answers[0](1);
    await first;
    expect(localStorage.getItem('token')).toBe(OLD_TOKEN);
  });
});

describe('getGameConfig', () => {
  it('GETs GameConfig/{id} and maps the header fields and collections', async () => {
    const { backend, calls } = make(jsonResponse(200, { data: { ...wireConfig, jwtToken: 'ignored' } }));
    const config = await backend.getGameConfig(7);
    expect(calls[0].url).toBe(`${BASE}/GameConfig/7`);
    expect(config).toMatchObject({ gameConfigId: 7, name: 'Cfg', playerRscLvlId: 100, isTurnBased: false });
    expect(config.resources).toEqual([
      { resourceId: 1, name: 'Ore', rscType: 20, isUnique: false, levels: [] },
    ]);
    expect(config.startResources).toEqual([]);
    expect('jwtToken' in config).toBe(false);
  });

  it('works without a token (anonymous read)', async () => {
    setToken(null);
    const { backend, calls } = make(jsonResponse(200, { data: wireConfig }));
    await backend.getGameConfig(7);
    expect(calls[0].headers.authorization).toBeUndefined();
  });
});

describe('newGame', () => {
  it('POSTs exactly {gameConfigId, name?, playerRscLvlId?} with absent keys omitted', async () => {
    const { backend, calls } = make(
      jsonResponse(200, { data: wireConfig }),
      jsonResponse(200, { data: wireState }),
    );
    await backend.getGameConfig(7);
    const state = await backend.newGame(7);
    const post = calls[1];
    expect(post.method).toBe('POST');
    expect(post.url).toBe(`${BASE}/GameState`);
    expect(JSON.parse(post.body ?? '')).toEqual({ gameConfigId: 7 });
    expect(localStorage.getItem('token')).toBe(NEW_TOKEN);
    expect('jwtToken' in state).toBe(false);
  });

  it('includes name and playerRscLvlId when given, without fetching the config', async () => {
    const { backend, calls } = make(jsonResponse(200, { data: wireState }));
    await backend.newGame(7, { name: 'Mine', playerRscLvlId: 55 });
    expect(calls).toHaveLength(1);
    expect(JSON.parse(calls[0].body ?? '')).toEqual({ gameConfigId: 7, name: 'Mine', playerRscLvlId: 55 });
  });

  it('refuses with precondition before any POST when the config has no player and none is given', async () => {
    const { playerRscLvlId: _drop, ...noPlayer } = wireConfig;
    const { backend, calls } = make(jsonResponse(200, { data: noPlayer }));
    const e = await errorOf(backend.newGame(7));
    expect(e.kind).toBe('precondition');
    expect(e.message).toMatch(/character|playerRscLvlId/i);
    expect(calls.map(c => c.method)).toEqual(['GET']);
  });

  it('fetches the config itself when it has not been read yet', async () => {
    const { backend, calls } = make(
      jsonResponse(200, { data: wireConfig }),
      jsonResponse(200, { data: wireState }),
    );
    await backend.newGame(7);
    expect(calls.map(c => `${c.method} ${c.url.replace(BASE, '')}`)).toEqual(['GET /GameConfig/7', 'POST /GameState']);
  });

  it('maps a 400 "Game not found" to rejected', async () => {
    const { backend } = make(jsonResponse(400, { message: 'Game not found' }));
    const e = await errorOf(backend.newGame(7, { playerRscLvlId: 1 }));
    expect(e.kind).toBe('rejected');
    expect(e.message).toBe('Game not found');
  });

  it('200 without data is invalid-response and leaves the token alone', async () => {
    const { backend } = make(jsonResponse(200, {}));
    expect((await errorOf(backend.newGame(7, { playerRscLvlId: 1 }))).kind).toBe('invalid-response');
    expect(localStorage.getItem('token')).toBe(OLD_TOKEN);
  });
});

describe('catchUp', () => {
  const failedProc = {
    processGuid: 'p2',
    status: 6,
    procType: 5,
    errMsg: 'Not enough wood',
    targetInvGuid: 't',
    playerInvGuid: 'pl',
    locationInvGuid: 'lo',
    quantity: 1,
    serverNow: '2026-10-24T12:00:05',
  };
  const doneProc = {
    processGuid: 'p1',
    status: 5,
    procType: 5,
    workflowType: 3,
    targetInvGuid: 't',
    playerInvGuid: 'pl',
    locationInvGuid: 'lo',
    quantity: 2,
    completedSeconds: 10,
    totalSeconds: 10,
    startTurn: 0,
    totalTurns: 0,
    requiresUnpack: false,
    buffedQuantity: 2,
    buffedChance: 100,
    serverNow: '2026-10-24T12:00:00Z',
    resumedAt: '2026-10-24T11:59:00',
    affectedInventory: [
      { inventoryGuid: 'i9', resourceLevelId: 3, quantity: 5, rscType: 1, rscId: 1, lvl: 1, x: 0, y: 0, ord: 2, qtyChg: 2, leveledUpTo: 2 },
    ],
    modifiedProcesses: [{ ...failedProc, processGuid: 'child', modifiedProcesses: [] }],
  };

  it('GETs Processes/updateProcesses and maps wire affectedInventory to changes', async () => {
    const { backend, calls } = make(jsonResponse(200, { data: [doneProc] }));
    const processes = await backend.catchUp();
    expect(calls[0].method).toBe('GET');
    expect(calls[0].url).toBe(`${BASE}/Processes/updateProcesses`);
    expect(processes).toHaveLength(1);
    const p = processes[0];
    expect(p.status).toBe(EntityStatus.Awarded);
    expect(p.changes).toHaveLength(1);
    expect(p.changes[0]).toMatchObject({ inventoryGuid: 'i9', qtyChg: 2, leveledUpTo: 2 });
    expect('affectedInventory' in p).toBe(false);
  });

  it('maps modifiedProcesses recursively', async () => {
    const { backend } = make(jsonResponse(200, { data: [doneProc] }));
    const [p] = await backend.catchUp();
    expect(p.modifiedProcesses).toHaveLength(1);
    expect(p.modifiedProcesses[0].processGuid).toBe('child');
    expect(p.modifiedProcesses[0].changes).toEqual([]);
    expect(p.modifiedProcesses[0].modifiedProcesses).toEqual([]);
  });

  it('parses serverNow (offset-less as UTC) and resumedAt to epoch ms', async () => {
    const { backend } = make(jsonResponse(200, { data: [doneProc] }));
    const [p] = await backend.catchUp();
    expect(p.serverNowMs).toBe(Date.UTC(2026, 9, 24, 12, 0, 0));
    expect(p.resumedAtMs).toBe(Date.UTC(2026, 9, 24, 11, 59, 0));
  });

  it('feeds the largest serverNow to the clock', async () => {
    const { backend } = make(jsonResponse(200, { data: [doneProc, failedProc] }));
    await backend.catchUp();
    // nowFn is fixed at 1_000_000, so now() === largest serverNow after observe.
    expect(backend.clock.now()).toBe(Date.UTC(2026, 9, 24, 12, 0, 5));
  });

  it('returns a Failed process as data rather than throwing', async () => {
    const { backend } = make(jsonResponse(200, { data: [failedProc] }));
    const [p] = await backend.catchUp();
    expect(p.status).toBe(EntityStatus.Failed);
    expect(p.errMsg).toBe('Not enough wood');
  });

  it('treats a 200 without data as an empty list', async () => {
    const { backend } = make(emptyResponse(200));
    expect(await backend.catchUp()).toEqual([]);
  });

  it('fails as auth with no token and does not call fetch', async () => {
    setToken(null);
    const { backend, mock } = make();
    expect((await errorOf(backend.catchUp())).kind).toBe('auth');
    expect(mock).not.toHaveBeenCalled();
  });

  it('survives an unparseable serverNow by leaving serverNowMs undefined', async () => {
    const { backend } = make(jsonResponse(200, { data: [{ ...failedProc, serverNow: 'garbage' }] }));
    const [p] = await backend.catchUp();
    expect(p.serverNowMs).toBeUndefined();
  });
});


// ---- process calls, world read, token check -------------------------------------

const wireProc = {
  processGuid: 'proc-1',
  status: 5,
  procType: 0,
  workflowType: 1,
  workflowGuid: 'wf-1',
  targetInvGuid: 'tgt',
  playerInvGuid: 'pl',
  locationInvGuid: 'loc',
  quantity: 1,
  completedSeconds: 0,
  totalSeconds: 0,
  startTurn: 0,
  totalTurns: 0,
  buffedQuantity: 1,
  buffedChance: 100,
  createdOn: '2026-10-25T10:00:00',
  serverNow: '2026-10-25T10:00:01',
  affectedInventory: [
    { inventoryGuid: 'i1', resourceLevelId: 9, quantity: 1, rscType: 16, rscId: 3, lvl: 1, x: 0, y: 0, ord: 1, qtyChg: 1 },
  ],
};

describe('startProcess', () => {
  const req = {
    processGuid: 'proc-1',
    workflowGuid: 'wf-1',
    workflowType: 1,
    procType: 0,
    targetInvGuid: 'tgt',
    playerInvGuid: 'pl',
    locationInvGuid: 'loc',
    quantity: 2,
  } as const;

  it('POSTs Processes with the client-minted guid and the loaded gameStateId', async () => {
    const { backend, calls } = await makeLoaded(jsonResponse(200, { data: wireProc }));
    const p = await backend.startProcess(req);
    expect(calls).toHaveLength(1);
    expect(calls[0].method).toBe('POST');
    expect(calls[0].url).toBe(`${BASE}/Processes`);
    expect(calls[0].headers.authorization).toBe(`Bearer ${OLD_TOKEN}`);
    const body = JSON.parse(calls[0].body ?? '');
    expect(body).toEqual({
      processGuid: 'proc-1',
      workflowGuid: 'wf-1',
      workflowType: 1,
      procType: 0,
      targetInvGuid: 'tgt',
      playerInvGuid: 'pl',
      locationInvGuid: 'loc',
      quantity: 2,
      gameStateId: 42,
    });
    expect(p.processGuid).toBe('proc-1');
    expect(p.status).toBe(EntityStatus.Awarded);
    expect(p.changes).toHaveLength(1);
  });

  const axeRow = {
    inventoryGuid: 'axe',
    resourceLevelId: 43582,
    quantity: 1,
    rscType: 3,
    rscId: 11,
    lvl: 1,
    parentInvGuid: 'pl',
    name: 'Axe',
    x: 4,
    y: 5,
    ord: 2,
    status: 1,
    inShop: false,
    slotTagId: 8,
    tags: [{ resourceTagId: 3, tagId: 21, value: 1, max: 1, name: 'Wood Cutting', group: 'Capability' }],
  } as const;

  it('sends inputs as FULL affectedInventory rows with qtyChg 0 and batchGuids joined by comma', async () => {
    const { backend, calls } = await makeLoaded(jsonResponse(200, { data: wireProc }));
    await backend.startProcess({
      ...req,
      inputs: [{ ...axeRow, tags: [...axeRow.tags] }],
      batchGuids: ['a', 'b', 'c'],
      locX: 10,
      locY: 20,
    });
    const body = JSON.parse(calls[0].body ?? '');
    expect(body).toMatchObject({ batchGuids: 'a,b,c', locX: 10, locY: 20 });
    expect(body.affectedInventory).toEqual([{ ...axeRow, qtyChg: 0 }]);
  });

  it('sends a point with its height and turn, 0 included, and the wish to have none', async () => {
    const { backend, calls } = await makeLoaded(jsonResponse(200, { data: wireProc }), jsonResponse(200, { data: wireProc }));
    await backend.startProcess({ ...req, locX: 0, locY: -1.5, locZ: 0, locRot: 0 });
    await backend.startProcess({ ...req, unplace: true });
    const [placed, unplaced] = calls.map(c => JSON.parse(c.body ?? ''));
    expect(placed).toMatchObject({ locX: 0, locY: -1.5, locZ: 0, locRot: 0 });
    expect(placed).not.toHaveProperty('unplace');
    expect(unplaced).toMatchObject({ unplace: true });
    expect(Object.keys(unplaced).filter(key => key.startsWith('loc'))).toEqual(['locationInvGuid']);
  });

  it('an input without a position is sent without x and y: a server can refuse null there', async () => {
    const { backend, calls } = await makeLoaded(jsonResponse(200, { data: wireProc }));
    const { x: _x, y: _y, ...unplaced } = axeRow;
    await backend.startProcess({ ...req, inputs: [{ ...unplaced, x: null, y: null, tags: [...axeRow.tags] }] });
    expect(JSON.parse(calls[0].body ?? '').affectedInventory).toStrictEqual([{ ...unplaced, qtyChg: 0 }]);
  });

  it('an input carries its position, its look and its client data as they are held, 0 and -1 included', async () => {
    const { backend, calls } = await makeLoaded(jsonResponse(200, { data: wireProc }));
    const placed = { ...axeRow, x: 0, y: -1, z: 0.9, rot: 90, sc: 2, fx: true, clientData: { seed: 1 } };
    await backend.startProcess({ ...req, inputs: [{ ...placed, tags: [...axeRow.tags] }] });
    expect(JSON.parse(calls[0].body ?? '').affectedInventory).toStrictEqual([{ ...placed, qtyChg: 0 }]);
  });

  it('an unmodified echo of a sent input (qtyChg 0, no parent) is dropped from the response changes', async () => {
    const echo = { inventoryGuid: 'axe', resourceLevelId: 43582, quantity: 0, qtyChg: 0, rscType: 3, rscId: 11, lvl: 1, x: 0, y: 0, ord: 0 };
    const modified = { ...axeRow, qtyChg: 0, quantity: 1, assignedToProcessGuid: 'proc-1' };
    const other = { inventoryGuid: 'i9', resourceLevelId: 9, quantity: 3, qtyChg: 3, rscType: 16, rscId: 3, lvl: 1, x: 0, y: 0, ord: 1 };
    const { backend } = await makeLoaded(jsonResponse(200, { data: { ...wireProc, affectedInventory: [echo, other] } }));
    const p = await backend.startProcess({ ...req, inputs: [{ ...axeRow, tags: [...axeRow.tags] }] });
    expect(p.changes.map(c => c.inventoryGuid)).toEqual(['i9']);

    const kept = await makeLoaded(jsonResponse(200, { data: { ...wireProc, affectedInventory: [modified] } }));
    const q = await kept.backend.startProcess({ ...req, inputs: [{ ...axeRow, tags: [...axeRow.tags] }] });
    expect(q.changes.map(c => c.inventoryGuid)).toEqual(['axe']); // has a parent: a real change row
  });

  it('a row that is not one of the request inputs is never dropped, whatever its quantity', async () => {
    const zero = { inventoryGuid: 'gold', resourceLevelId: 5, quantity: 0, qtyChg: -5, rscType: 1, rscId: 2, lvl: 1, x: 0, y: 0, ord: 1 };
    const { backend } = await makeLoaded(jsonResponse(200, { data: { ...wireProc, affectedInventory: [zero] } }));
    const p = await backend.startProcess(req);
    expect(p.changes.map(c => c.inventoryGuid)).toEqual(['gold']);
  });

  it('passes the null GUID target through untouched (Build has no target row)', async () => {
    const { backend, calls } = await makeLoaded(jsonResponse(200, { data: wireProc }));
    await backend.startProcess({ ...req, targetInvGuid: NULL_GUID });
    expect(JSON.parse(calls[0].body ?? '').targetInvGuid).toBe(NULL_GUID);
  });

  it('sends the display hints totalSeconds, totalTurns and startTurn when the request has them', async () => {
    const { backend, calls } = await makeLoaded(jsonResponse(200, { data: wireProc }));
    await backend.startProcess({ ...req, totalSeconds: 30, totalTurns: 2, startTurn: 4 });
    const body = JSON.parse(calls[0].body ?? '');
    expect(body).toMatchObject({ totalSeconds: 30, totalTurns: 2, startTurn: 4 });
  });

  it('never sends completedSeconds or status, and no hints when the request has none', async () => {
    const { backend, calls } = await makeLoaded(jsonResponse(200, { data: wireProc }));
    await backend.startProcess(req);
    const body = JSON.parse(calls[0].body ?? '');
    for (const k of ['totalSeconds', 'totalTurns', 'startTurn', 'completedSeconds', 'status']) {
      expect(k in body, k).toBe(false);
    }
  });

  it('.NET MinValue timestamps in the response map to absent, a real createdOn survives', async () => {
    const { backend } = await makeLoaded(
      jsonResponse(200, { data: { ...wireProc, resumedAt: '0001-01-01T00:00:00', serverNow: '0001-01-01T00:00:00Z', createdOn: '2026-10-25T10:00:00' } }),
    );
    const p = await backend.startProcess(req);
    expect(p.resumedAtMs).toBeUndefined();
    expect(p.serverNowMs).toBeUndefined();
    expect(p.createdOnMs).toBe(Date.UTC(2026, 9, 25, 10, 0, 0));
  });

  it('a MinValue createdOn is absent too', async () => {
    const { backend } = await makeLoaded(jsonResponse(200, { data: { ...wireProc, createdOn: '0001-01-01T00:00:00' } }));
    expect((await backend.startProcess(req)).createdOnMs).toBeUndefined();
  });

  it('observes the response serverNow on the clock', async () => {
    const { backend } = await makeLoaded(jsonResponse(200, { data: wireProc }));
    await backend.startProcess(req);
    expect(backend.clock.now()).toBe(Date.UTC(2026, 9, 25, 10, 0, 1));
  });

  it('returns a Failed process inside a 200 as data', async () => {
    const { backend } = await makeLoaded(jsonResponse(200, { data: { ...wireProc, status: 6, errMsg: 'Missing required item', affectedInventory: [] } }));
    const p = await backend.startProcess(req);
    expect(p.status).toBe(EntityStatus.Failed);
    expect(p.errMsg).toBe('Missing required item');
  });

  it('sends a move into a chest without a status and without batchGuids', async () => {
    const { backend, calls } = await makeLoaded(jsonResponse(200, { data: wireProc }));
    const move = {
      processGuid: 'proc-1',
      procType: ProcessType.IsTransfer,
      workflowType: WorkflowType.Manage,
      targetInvGuid: 'tgt',
      destParentInvGuid: 'crate',
      playerInvGuid: 'pl',
      locationInvGuid: 'loc',
      quantity: 1,
    };
    await backend.startProcess(move);
    expect(JSON.parse(calls[0].body ?? '')).toEqual({ ...move, gameStateId: 42 });
  });

  it('maps the code of a refused transfer', async () => {
    const refused = { ...wireProc, status: 6, errCode: 'no_space', errMsg: 'Destination has no space.', affectedInventory: [] };
    const { backend } = await makeLoaded(jsonResponse(200, { data: refused }));
    expect((await backend.startProcess(req)).errCode).toBe('no_space');
  });

  it('maps that the server has forgotten what a request changed', async () => {
    const { backend } = await makeLoaded(jsonResponse(200, { data: wireProc }), jsonResponse(200, { data: { ...wireProc, replayed: true } }));
    expect(await backend.startProcess(req)).not.toHaveProperty('replayed');
    expect((await backend.startProcess(req)).replayed).toBe(true);
  });

  it('maps a 400 (cooldown) to rejected with the server message', async () => {
    const { backend } = await makeLoaded(jsonResponse(400, { message: 'On cooldown for 12 more seconds' }));
    const e = await errorOf(backend.startProcess(req));
    expect(e.kind).toBe('rejected');
    expect(e.message).toBe('On cooldown for 12 more seconds');
  });

  it('maps an unreachable API to unreachable', async () => {
    const { backend } = await makeLoaded(new TypeError('Failed to fetch'));
    expect((await errorOf(backend.startProcess(req))).kind).toBe('unreachable');
  });

  it('a 200 without data is invalid-response', async () => {
    const { backend } = await makeLoaded(jsonResponse(200, {}));
    expect((await errorOf(backend.startProcess(req))).kind).toBe('invalid-response');
  });

  it('refuses with precondition and sends nothing when no game has been loaded', async () => {
    const { backend, mock } = make();
    const e = await errorOf(backend.startProcess(req));
    expect(e.kind).toBe('precondition');
    expect(e.message).toBe('No game loaded');
    expect(mock).not.toHaveBeenCalled();
  });

  it('a failed loadGame does not count as a loaded game', async () => {
    const { backend, mock } = make(jsonResponse(400, { message: 'Game state not found or unauthorized' }));
    await errorOf(backend.loadGame(42));
    mock.mockClear();
    const e = await errorOf(backend.startProcess(req));
    expect(e.kind).toBe('precondition');
    expect(mock).not.toHaveBeenCalled();
  });

  it('newGame then startProcess uses the new game id', async () => {
    const { backend, calls } = make(
      jsonResponse(200, { data: { ...wireState, gameStateId: 77, jwtToken: undefined } }),
      jsonResponse(200, { data: wireProc }),
    );
    await backend.newGame(7, { playerRscLvlId: 1 });
    await backend.startProcess(req);
    expect(JSON.parse(calls[1].body ?? '').gameStateId).toBe(77);
  });

  it('a second loadGame of a different id switches the id', async () => {
    const { backend, calls } = make(
      jsonResponse(200, { data: { ...wireState, gameStateId: 42, jwtToken: undefined } }),
      jsonResponse(200, { data: { ...wireState, gameStateId: 43, jwtToken: undefined } }),
      jsonResponse(200, { data: wireProc }),
    );
    await backend.loadGame(42);
    await backend.loadGame(43);
    await backend.startProcess(req);
    expect(JSON.parse(calls[2].body ?? '').gameStateId).toBe(43);
  });
});

describe('advanceProcess', () => {
  const timed = {
    ...wireProc,
    status: 2,
    procType: 5,
    totalSeconds: 5,
    completedSeconds: 0,
    resumedAt: '2026-10-25T10:00:00',
    affectedInventory: [],
    infoMsg: 'old info',
    warnMsg: 'old warn',
    errMsg: 'old err',
    errCode: 'old_code',
    replayed: true,
  };
  const startReq = {
    processGuid: 'proc-1',
    procType: 0,
    targetInvGuid: 'tgt',
    playerInvGuid: 'pl',
    locationInvGuid: 'loc',
    quantity: 1,
  } as const;

  it('refuses an unknown process with precondition and sends nothing', async () => {
    const { backend, mock } = make();
    const e = await errorOf(backend.advanceProcess('nope', { completedSeconds: 5, userUnpacking: true }));
    expect(e.kind).toBe('precondition');
    expect(e.message).toContain('nope');
    expect(mock).not.toHaveBeenCalled();
  });

  it('PUTs the cached process with rounded seconds, cleared messages and empty affectedInventory', async () => {
    const { backend, calls } = await makeLoaded(
      jsonResponse(200, { data: timed }),
      jsonResponse(200, { data: { ...timed, status: 5, completedSeconds: 5 } }),
    );
    await backend.startProcess(startReq);
    const done = await backend.advanceProcess('proc-1', { completedSeconds: 4.6, userUnpacking: true });
    const put = calls[1];
    expect(put.method).toBe('PUT');
    expect(put.url).toBe(`${BASE}/Processes/proc-1`);
    const body = JSON.parse(put.body ?? '');
    expect(body).toMatchObject({
      processGuid: 'proc-1',
      workflowGuid: 'wf-1',
      targetInvGuid: 'tgt',
      playerInvGuid: 'pl',
      locationInvGuid: 'loc',
      status: 2,
      completedSeconds: 5,
      userUnpacking: true,
      affectedInventory: [],
    });
    for (const k of ['errMsg', 'errCode', 'replayed', 'warnMsg', 'infoMsg', 'serverNow']) expect(k in body, k).toBe(false);
    expect(done.status).toBe(EntityStatus.Awarded);
  });

  it('fills gameStateId from the remembered game when the cached process lacks it', async () => {
    const { backend, calls } = await makeLoaded(
      jsonResponse(200, { data: timed }),
      jsonResponse(200, { data: { ...timed, status: 5 } }),
    );
    await backend.startProcess(startReq);
    await backend.advanceProcess('proc-1', { completedSeconds: 5, userUnpacking: true });
    expect(JSON.parse(calls[1].body ?? '').gameStateId).toBe(42);
  });

  it("keeps the cached process's own gameStateId when the server supplied one", async () => {
    const { backend, calls } = await makeLoaded(
      jsonResponse(200, { data: { ...timed, gameStateId: 42 } }),
      jsonResponse(200, { data: { ...timed, status: 5 } }),
    );
    await backend.startProcess(startReq);
    await backend.advanceProcess('proc-1', { completedSeconds: 5, userUnpacking: true });
    expect(JSON.parse(calls[1].body ?? '').gameStateId).toBe(42);
  });

  it('stores Reactivated as Active so the next PUT carries Active', async () => {
    const { backend, calls } = await makeLoaded(
      jsonResponse(200, { data: timed }),
      jsonResponse(200, { data: { ...timed, status: 9, completedSeconds: 5 } }),
      jsonResponse(200, { data: { ...timed, status: 9 } }),
    );
    await backend.startProcess(startReq);
    const first = await backend.advanceProcess('proc-1', { completedSeconds: 5, userUnpacking: true });
    expect(first.status).toBe(EntityStatus.Reactivated); // reported as received
    await backend.advanceProcess('proc-1', { completedSeconds: 5, userUnpacking: true });
    expect(JSON.parse(calls[2].body ?? '').status).toBe(2);
  });

  it('knows processes that arrived with loadGame', async () => {
    const { backend, calls } = await makeLoaded(
      jsonResponse(200, { data: { ...wireState, processes: [{ ...timed, processGuid: 'from-load' }] } }),
      jsonResponse(200, { data: { ...timed, processGuid: 'from-load', status: 5 } }),
    );
    await backend.loadGame(42);
    await backend.advanceProcess('from-load', { completedSeconds: 5, userUnpacking: false });
    expect(calls[1].url).toBe(`${BASE}/Processes/from-load`);
  });

  it('knows processes that arrived with catchUp and with endTurn', async () => {
    const { backend, calls } = await makeLoaded(
      jsonResponse(200, { data: [{ ...timed, processGuid: 'from-catch' }] }),
      jsonResponse(200, { data: { currentTurn: 3, processes: [{ ...timed, processGuid: 'from-turn' }] } }),
      jsonResponse(200, { data: { ...timed, status: 5 } }),
      jsonResponse(200, { data: { ...timed, status: 5 } }),
    );
    await backend.catchUp();
    await backend.endTurn();
    await backend.advanceProcess('from-catch', { completedSeconds: 1, userUnpacking: false });
    await backend.advanceProcess('from-turn', { completedSeconds: 1, userUnpacking: false });
    expect(calls.slice(2).map(c => c.url.replace(BASE, ''))).toEqual(['/Processes/from-catch', '/Processes/from-turn']);
  });

  it('observes the clock from the response', async () => {
    const { backend } = await makeLoaded(
      jsonResponse(200, { data: timed }),
      jsonResponse(200, { data: { ...timed, status: 5, serverNow: '2026-10-25T10:00:09' } }),
    );
    await backend.startProcess(startReq);
    await backend.advanceProcess('proc-1', { completedSeconds: 5, userUnpacking: true });
    expect(backend.clock.now()).toBe(Date.UTC(2026, 9, 25, 10, 0, 9));
  });

  it('a still-Active reply is returned as data (the ticker retries)', async () => {
    const { backend } = await makeLoaded(jsonResponse(200, { data: timed }), jsonResponse(200, { data: timed }));
    await backend.startProcess(startReq);
    const p = await backend.advanceProcess('proc-1', { completedSeconds: 3, userUnpacking: false });
    expect(p.status).toBe(EntityStatus.Active);
  });
});

describe('setSlot', () => {
  const tag = { resourceTagId: 1, tagId: 9, value: 1, max: 1 };
  const wire = { inventoryGuid: 'a/b', resourceLevelId: 501, quantity: 1, parentInvGuid: 'pc-guid', status: 6 };
  const tank = { ...wire, rscType: 3, rscId: 5, lvl: 1, x: 1, y: 2, ord: 3, inShop: false, slotTagId: 8, name: 'Tank', tags: [tag] } as Inventory;
  const player = { inventoryGuid: 'pc-guid', parentInvGuid: 'loc', quantity: 1, tags: [{ resourceTagId: 2, tagId: 7, value: 90, max: 150, base: 90 }] };
  const put = async (slotTagId: number | undefined, response: Response) => {
    const { backend, calls } = await makeLoaded(response);
    const outcome = await backend.setSlot(tank, slotTagId).catch((e: unknown) => e as BackendError);
    return { outcome, calls };
  };

  it('PUTs what the server reads, with the present status, and gives the row and those it changed', async () => {
    const { outcome, calls } = await put(9, jsonResponse(200, { data: { ...wire, slotTagId: 9, name: 'Tank', affectedInventory: [player] } }));
    expect(calls.map(c => [c.method, c.url])).toEqual([['PUT', `${BASE}/Inventories/a%2Fb`]]);
    expect(JSON.parse(calls[0].body!)).toEqual({ ...wire, gameStateId: 42, slotTagId: 9 });
    expect(outcome).toMatchObject([
      { inventoryGuid: 'a/b', slotTagId: 9, name: 'Tank' },
      { inventoryGuid: 'pc-guid', parentInvGuid: 'loc', tags: [{ value: 90, max: 150, base: 90 }] },
    ]);
  });

  it('takes off without the key, and reads an answer without other rows', async () => {
    const { outcome, calls } = await put(undefined, jsonResponse(200, { data: wire }));
    expect(JSON.parse(calls[0].body!)).toStrictEqual({ ...wire, gameStateId: 42 });
    expect(outcome).toHaveLength(1);
    expect((outcome as object[])[0]).not.toHaveProperty('slotTagId');
  });

  it.each<[string, Response, object]>([
    ['a refusal with its code', jsonResponse(400, { message: 'That slot is full.', code: 'slot_full' }), { kind: 'rejected', status: 400, code: 'slot_full', message: 'That slot is full.' }],
    ['an answer without the row', jsonResponse(200, { data: { affectedInventory: [player] } }), { kind: 'invalid-response' }],
    ['a wearer without an id', jsonResponse(200, { data: { ...wire, affectedInventory: [{}] } }), { kind: 'invalid-response' }],
    ['an empty answer', emptyResponse(200), { kind: 'invalid-response' }],
  ])('throws for %s', async (_, response, error) => {
    expect((await put(9, response)).outcome).toMatchObject(error);
  });

  it('sends nothing without an open save', async () => {
    const { backend, mock } = make();
    expect((await errorOf(backend.setSlot(tank, 9))).kind).toBe('precondition');
    expect(mock).not.toHaveBeenCalled();
  });
});

describe('endTurn', () => {
  it('GETs Processes/endTurn and maps currentTurn and processes', async () => {
    const { backend, calls } = make(
      jsonResponse(200, { data: { currentTurn: 4, processes: [wireProc, { ...wireProc, processGuid: 'p2' }] } }),
    );
    const r = await backend.endTurn();
    expect(calls[0].method).toBe('GET');
    expect(calls[0].url).toBe(`${BASE}/Processes/endTurn`);
    expect(r.currentTurn).toBe(4);
    expect(r.processes.map(p => p.processGuid)).toEqual(['proc-1', 'p2']);
    expect(backend.clock.now()).toBe(Date.UTC(2026, 9, 25, 10, 0, 1));
  });

  it('a malformed envelope is invalid-response', async () => {
    const { backend } = make(jsonResponse(200, { data: { processes: 'x' } }));
    expect((await errorOf(backend.endTurn())).kind).toBe('invalid-response');
  });
});

describe('inventoryForLocation', () => {
  it('keeps the position and the look as the server wrote them; a missing axis is null', async () => {
    const at = [{ x: null, y: null }, {}, { x: -1, y: -1 }, { x: 0, y: 0 }, { x: 7 }, { x: 12.5, y: -0.5, z: 0.9, rot: 90, sc: 2, fx: true }];
    const { backend } = make(jsonResponse(200, { data: at.map((xy, i) => ({ inventoryGuid: `i${i}`, resourceLevelId: 1, quantity: 1, ...xy })) }));
    const rows = await backend.inventoryForLocation('loc');
    expect(rows.map(r => [r.x, r.y])).toEqual([[null, null], [null, null], [-1, -1], [0, 0], [7, null], [12.5, -0.5]]);
    expect(rows[5]).toMatchObject({ z: 0.9, rot: 90, sc: 2, fx: true });
    for (const key of ['z', 'rot', 'sc', 'fx']) expect(rows[0]).not.toHaveProperty(key);
  });

  it('GETs Inventories/forLocation/{guid} and maps the rows', async () => {
    const rows = [
      { inventoryGuid: 'a', resourceLevelId: 1, quantity: 0, status: 2, inShop: false },
      { inventoryGuid: 'b', resourceLevelId: 2, quantity: 3, status: 2, inShop: true },
    ];
    const { backend, calls } = make(jsonResponse(200, { data: rows }));
    const items = await backend.inventoryForLocation('loc-guid');
    expect(calls[0].url).toBe(`${BASE}/Inventories/forLocation/loc-guid`);
    expect(items.map(i => [i.inventoryGuid, i.quantity, i.inShop])).toEqual([
      ['a', 0, false],
      ['b', 3, true],
    ]);
  });

  it('treats an empty success as no rows and a non-array as invalid-response', async () => {
    expect(await make(emptyResponse(200)).backend.inventoryForLocation('l')).toEqual([]);
    const { backend } = make(jsonResponse(200, { data: { x: 1 } }));
    expect((await errorOf(backend.inventoryForLocation('l'))).kind).toBe('invalid-response');
  });

  it('refuses an empty location guid without a request', async () => {
    const { backend, mock } = make();
    expect((await errorOf(backend.inventoryForLocation(''))).kind).toBe('precondition');
    expect(mock).not.toHaveBeenCalled();
  });
});

describe('latestGame and resetGame', () => {
  it('GETs latestForGame and returns the id, or undefined when the envelope has no data', async () => {
    const { backend, calls } = make(jsonResponse(200, { data: 42 }), jsonResponse(200, {}));
    expect(await backend.latestGame(7)).toBe(42);
    expect(calls[0].url).toBe(`${BASE}/GameState/latestForGame/7`);
    expect(await backend.latestGame(7)).toBeUndefined();
  });

  it('a latestForGame answer that is not a number is invalid-response', async () => {
    const { backend } = make(jsonResponse(200, { data: { id: 1 } }));
    expect((await errorOf(backend.latestGame(7))).kind).toBe('invalid-response');
  });

  it('GETs reset, swaps the token, and later starts carry the NEW save id', async () => {
    const { backend, calls } = make(
      jsonResponse(200, { data: { ...wireState, gameStateId: 99 } }),
      jsonResponse(200, { data: wireProc }),
    );
    const state = await backend.resetGame(42);
    expect(calls[0].url).toBe(`${BASE}/GameState/reset/42`);
    expect(state.gameStateId).toBe(99);
    expect(localStorage.getItem('token')).toBe(NEW_TOKEN);
    await backend.startProcess({ processGuid: 'p', procType: 0, targetInvGuid: 't', playerInvGuid: 'p', locationInvGuid: 'l', quantity: 1 });
    expect(JSON.parse(calls[1].body ?? '').gameStateId).toBe(99);
  });
});

describe('autoProcesses', () => {
  it('maps them, caches them for a later advance, and never echoes them in a PUT', async () => {
    const auto = { ...wireProc, processGuid: 'auto-1', status: 2, affectedInventory: [] };
    const { backend, calls } = await makeLoaded(
      jsonResponse(200, { data: { ...wireProc, status: 2, autoProcesses: [auto] } }),
      jsonResponse(200, { data: { ...auto, status: 9 } }),
      jsonResponse(200, { data: wireProc }),
    );
    const p = await backend.startProcess({ processGuid: 'proc-1', procType: 0, targetInvGuid: 't', playerInvGuid: 'p', locationInvGuid: 'l', quantity: 1 });
    expect(p.autoProcesses?.map(a => a.processGuid)).toEqual(['auto-1']);
    await backend.advanceProcess('auto-1', { completedSeconds: 1, userUnpacking: true });
    expect(calls[1].url).toBe(`${BASE}/Processes/auto-1`);
    await backend.advanceProcess('proc-1', { completedSeconds: 1, userUnpacking: true });
    expect('autoProcesses' in JSON.parse(calls[2].body ?? '')).toBe(false);
  });
});

describe('token check before calls that need identity', () => {
  const EXPIRED = makeJwt({ exp: 1_000 }); // 1970; the test clock is 1_000_000 ms = 1000 s, so exp == now
  const bad: [string, string | null][] = [
    ['garbage', 'not-a-jwt'],
    ['two parts', 'aaa.bbb'],
    ['bad base64', 'aaa.!!!.ccc'],
    ['bad JSON', `aaa.${btoa('hello').replace(/=+$/, '')}.ccc`],
    ['expired', EXPIRED],
  ];
  const identityCalls: [string, (b: RemoteBackend) => Promise<unknown>][] = [
    ['loadGame', b => b.loadGame(42)],
    ['newGame', b => b.newGame(7, { playerRscLvlId: 1 })],
    ['catchUp', b => b.catchUp()],
    [
      'startProcess',
      b => b.startProcess({ processGuid: 'g', procType: 0, targetInvGuid: 't', playerInvGuid: 'p', locationInvGuid: 'l', quantity: 1 }),
    ],
    ['advanceProcess', b => b.advanceProcess('g', { completedSeconds: 1, userUnpacking: false })],
    ['endTurn', b => b.endTurn()],
    ['inventoryForLocation', b => b.inventoryForLocation('loc')],
    ['setSlot', b => b.setSlot({} as never, 9)],
    ['story', b => b.story(5)],
    ['addOnceStory', b => b.addOnceStory('player', 5)],
    ['chooseStory', b => b.chooseStory({} as never)],
  ];

  for (const [name, call] of identityCalls) {
    it.each(bad)(`${name}: %s token -> auth error and no request`, async (_label, token) => {
      setToken(token);
      const { backend, mock } = make();
      const e = await errorOf(call(backend));
      expect(e.kind).toBe('auth');
      expect(mock).not.toHaveBeenCalled();
      expect(e.message).not.toContain(token ?? '\u0000');
    });
  }

  it('a missing token is an auth error with no request (including newGame, which would fetch the config first)', async () => {
    setToken(null);
    const { backend, mock } = make();
    expect((await errorOf(backend.newGame(7))).kind).toBe('auth');
    expect(mock).not.toHaveBeenCalled();
  });

  it('getGameConfig stays anonymous-capable and ignores a bad token check', async () => {
    setToken('garbage');
    const { backend, calls } = make(jsonResponse(200, { data: wireConfig }));
    await backend.getGameConfig(7);
    expect(calls).toHaveLength(1);
  });

  it('a well-formed unexpired token for another user still goes to the server and is rejected', async () => {
    setToken(makeJwt({ sub: 'someone-else' }, 'other'));
    const { backend, calls } = make(jsonResponse(400, { message: 'Game state not found or unauthorized' }));
    const e = await errorOf(backend.loadGame(42));
    expect(e.kind).toBe('rejected');
    expect(calls).toHaveLength(1);
  });

  it('uses the backend clock (server skew) for expiry', async () => {
    // The server says it is 2026-10-25; a token that expired in March 2026 is expired even though
    // the local test clock (1970) says otherwise.
    setToken(makeJwt({ exp: Math.floor(Date.UTC(2026, 2, 1) / 1000) }));
    const { backend, mock } = make(jsonResponse(200, { data: [wireProc] }));
    backend.clock.observe(Date.UTC(2026, 9, 25));
    expect((await errorOf(backend.catchUp())).kind).toBe('auth');
    expect(mock).not.toHaveBeenCalled();
  });

  it('the swapped token returned by loadGame is used (and checked) for the next call', async () => {
    const { backend, calls } = make(jsonResponse(200, { data: wireState }), jsonResponse(200, { data: [] }));
    await backend.loadGame(42);
    await backend.catchUp();
    expect(calls[1].headers.authorization).toBe(`Bearer ${NEW_TOKEN}`);
  });
});

describe('a request that hangs', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  /** A loaded backend that knows process `p`, whose server has stopped answering. */
  async function stuck() {
    let answers = true;
    const state = { ...wireState, jwtToken: undefined, processes: [{ processGuid: 'p', status: 9, quantity: 1 }] };
    const fetchImpl = (() => (answers ? Promise.resolve(jsonResponse(200, { data: state })) : new Promise(() => undefined))) as typeof fetch;
    const backend = new RemoteBackend({ baseUrl: BASE, tokens: testTokens(), fetchImpl, nowFn: () => 1_000_000 });
    await backend.loadGame(42);
    answers = false;
    return backend;
  }
  const req = { processGuid: 'p2', procType: ProcessType.IsWorkflow, targetInvGuid: 't', quantity: 1 } as never;

  it.each<[string, (b: RemoteBackend) => Promise<unknown>]>([
    ['loadGame', b => b.loadGame(42)],
    ['catchUp', b => b.catchUp()],
    ['startProcess', b => b.startProcess(req)],
    ['advanceProcess', b => b.advanceProcess('p', {} as never)],
    ['endTurn', b => b.endTurn()],
    ['inventoryForLocation', b => b.inventoryForLocation('loc')],
    ['storiesForLocation', b => b.storiesForLocation('loc')],
    ['story', b => b.story(5)],
    ['addOnceStory', b => b.addOnceStory('player', 5)],
    ['chooseStory', b => b.chooseStory({} as never)],
    ['locationStories', b => b.locationStories('loc')],
    ['setSlot', b => b.setSlot({} as never, 9)],
    ['saveState', b => b.saveState(42, '{}', true)],
  ])('%s gives up after 30 seconds', async (_, call) => {
    const outcome = call(await stuck()).then(() => 'answered', (e: BackendError) => e.kind);
    await vi.advanceTimersByTimeAsync(29_999);
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(await Promise.race([outcome, 'still waiting'])).toBe('unreachable');
  });

  it('getGameConfig may take as long as it needs', async () => {
    const backend = await stuck();
    void backend.getGameConfig(7);
    expect(vi.getTimerCount()).toBe(0);
  });
});
