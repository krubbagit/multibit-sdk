import { describe, expect, it } from 'vitest';
import { createClient } from '../client';
import { BackendError } from '../errors';
import { generateContract } from '../contract/generate';
import { L579, LOC, PLAYER } from '../rules/__tests__/helpers';
import { memoryStorage, type StorageAdapter } from '../storage';
import { game579Raw } from '../testing/config-fixtures';
import { deferred, settle, type Deferred } from '../testing/deferred';
import { jsonResponse, makeJwt } from '../testing/fake-fetch';
import { BASE, GUID, data, server, wireSave } from '../testing/fake-server';

const contract = generateContract(game579Raw);
const refused = (status: number): Response => jsonResponse(status, { message: 'no' });

const connect = (s: ReturnType<typeof server>, storage: StorageAdapter = memoryStorage()) =>
  createClient({ contract, baseUrl: `${BASE}/`, storage, fetch: s.impl });

describe('players', () => {
  it('guest() registers once, without choosing the GUID, even when called twice at once', async () => {
    const s = server();
    const client = connect(s);
    await Promise.all([client.players.guest(), client.players.guest()]);
    expect(s.routes()).toEqual(['POST /Authentication/register']);
    expect(JSON.parse(s.calls[0].body ?? '')).toEqual({ registerMethod: 0 });
    await client.players.guest(); // the token is still good
    expect(s.calls).toHaveLength(1);
  });

  it('a returning guest whose token ended signs in with the stored GUID', async () => {
    const storage = memoryStorage();
    await connect(server(), storage).players.guest();
    storage.setItem(`multibit:${BASE}:579:token`, makeJwt({ exp: 1 }));
    const s = server();
    await connect(s, storage).players.guest();
    expect(s.routes()).toEqual(['POST /Authentication/login']);
    expect(JSON.parse(s.calls[0].body ?? '')).toEqual({ email: GUID, password: GUID });
  });

  it('a refused GUID is replaced; an outage or a rate limit keeps it', async () => {
    const storage = memoryStorage();
    const guestKey = `multibit:${BASE}:579:guest`;
    storage.setItem(guestKey, GUID);
    for (const status of [429, 500]) {
      const s = server({ 'POST /Authentication/login': () => refused(status) });
      await expect(connect(s, storage).players.guest()).rejects.toBeInstanceOf(BackendError);
      expect(s.routes()).toEqual(['POST /Authentication/login']);
      expect(storage.getItem(guestKey)).toBe(GUID);
    }
    const s = server({ 'POST /Authentication/login': () => refused(400) });
    await connect(s, storage).players.guest();
    expect(s.routes()).toEqual(['POST /Authentication/login', 'POST /Authentication/register']);
  });

  it('resume() never makes a guest', async () => {
    const s = server();
    expect(await connect(s).players.resume()).toBe(false);
    expect(s.calls).toEqual([]);
  });
});

describe('players: sign-in by emailed code', () => {
  const guestKey = `multibit:${BASE}:579:guest`;
  const tokenKey = `multibit:${BASE}:579:token`;
  const emailKey = `multibit:${BASE}:579:email`;
  const ACCOUNT = makeJwt({}, 'email-account');
  const codeRoutes = (login: () => Response = () => data(ACCOUNT)) => ({
    'POST /Authentication/emailCode': () => jsonResponse(200, {}),
    'POST /Authentication/emailCode/login': login,
  });
  const invalidCode = (): Response => jsonResponse(400, { message: 'That code did not work.', code: 'invalidEmailCode' });

  it('a guest asks with its token, and the right code turns it into an email player', async () => {
    const storage = memoryStorage();
    const s = server(codeRoutes());
    const client = connect(s, storage);
    await client.players.guest();
    const guestToken = storage.getItem(tokenKey);
    expect(client.players.email()).toBeUndefined();

    await client.players.requestEmailCode('Ann@Example.com');
    expect(await client.players.signInWithCode('Ann@Example.com', ' 123456 ')).toBe(true);

    expect(s.routes()).toEqual([
      'POST /Authentication/register',
      'POST /Authentication/emailCode',
      'POST /Authentication/emailCode/login',
    ]);
    expect(JSON.parse(s.calls[1].body ?? '')).toEqual({ email: 'Ann@Example.com' });
    expect(s.calls[1].headers.authorization).toBe(`Bearer ${guestToken}`);
    expect(JSON.parse(s.calls[2].body ?? '')).toEqual({ email: 'Ann@Example.com', code: '123456' });
    expect(s.calls[2].headers.authorization).toBe(`Bearer ${guestToken}`);
    expect(storage.getItem(tokenKey)).toBe(ACCOUNT);
    expect(storage.getItem(guestKey)).toBeNull(); // the GUID no longer signs anyone in
    expect(client.players.email()).toBe('ann@example.com');

    await client.players.guest(); // still signed in: no new guest
    expect(s.calls).toHaveLength(3);
  });

  it('a new browser signs in with no session at all', async () => {
    const storage = memoryStorage();
    const s = server(codeRoutes());
    const client = connect(s, storage);
    await client.players.requestEmailCode('ann@example.com');
    expect(s.calls[0].headers.authorization).toBeUndefined();
    expect(await client.players.signInWithCode('ann@example.com', '123456')).toBe(true);
    expect(storage.getItem(tokenKey)).toBe(ACCOUNT);
    expect(await client.players.resume()).toBe(true);
  });

  it('a wrong code is false and changes nothing; other failures throw', async () => {
    const storage = memoryStorage();
    const s = server(codeRoutes(invalidCode));
    const client = connect(s, storage);
    await client.players.guest();
    const before = storage.getItem(tokenKey);

    expect(await client.players.signInWithCode('ann@example.com', '000000')).toBe(false);
    expect(storage.getItem(tokenKey)).toBe(before);
    expect(storage.getItem(guestKey)).toBe(GUID);
    expect(client.players.email()).toBeUndefined();

    for (const status of [429, 500]) {
      const failing = connect(server(codeRoutes(() => refused(status))), storage);
      await expect(failing.players.signInWithCode('ann@example.com', '123456')).rejects.toBeInstanceOf(BackendError);
      expect(storage.getItem(guestKey)).toBe(GUID);
    }
    await expect(
      connect(server(codeRoutes(() => data(null))), storage).players.signInWithCode('ann@example.com', '123456'),
    ).rejects.toMatchObject({ kind: 'invalid-response' });
  });

  it('requestEmailCode passes a refusal on (not an address, asked too often)', async () => {
    const s = server({
      'POST /Authentication/emailCode': () => jsonResponse(400, { message: 'Enter a valid email address.', code: 'invalidEmail' }),
    });
    await expect(connect(s).players.requestEmailCode('nope')).rejects.toMatchObject({ kind: 'rejected', code: 'invalidEmail' });
  });

  it('signOut forgets the player; the next guest() is a new guest with no email', async () => {
    const storage = memoryStorage();
    const s = server(codeRoutes());
    const client = connect(s, storage);
    await client.players.signInWithCode('ann@example.com', '123456');

    client.players.signOut();

    expect(storage.getItem(tokenKey)).toBeNull();
    expect(storage.getItem(emailKey)).toBeNull();
    expect(client.players.email()).toBeUndefined();
    expect(await client.players.resume()).toBe(false);
    await client.players.guest();
    expect(s.routes().at(-1)).toBe('POST /Authentication/register');
    expect(client.players.email()).toBeUndefined();
  });

  it('an email player whose session ended is not reported as signed in', async () => {
    const storage = memoryStorage();
    const client = connect(server(codeRoutes()), storage);
    await client.players.signInWithCode('ann@example.com', '123456');
    storage.setItem(tokenKey, makeJwt({ exp: 1 }));
    const later = connect(server(codeRoutes()), storage); // a later page load
    expect(later.players.email()).toBeUndefined();
    expect(await later.players.resume()).toBe(false);
  });
});

describe('the first minute of a front end', () => {
  it('guest, new save, run: right requests, right token, inventory updated', async () => {
    const s = server({
      'POST /Processes': call => {
        const body = JSON.parse(call.body ?? '');
        return data({
          ...body,
          status: 9,
          affectedInventory: [
            { inventoryGuid: 'gold', resourceLevelId: L579.gold, quantity: 25, qtyChg: -5, parentInvGuid: PLAYER },
            { inventoryGuid: 'new-wood', resourceLevelId: L579.wood, quantity: 1, qtyChg: 1, parentInvGuid: PLAYER },
          ],
        });
      },
    });
    const client = connect(s);
    await client.players.guest();
    const save = await client.saves.latestOrNew();
    const result = await save.run('wood.buy');
    expect(result).toMatchObject({ status: 'awarded', changes: [{ key: 'gold', delta: -5 }, { key: 'wood', delta: 1 }] });
    expect(save.inventory.count('wood')).toBe(1);
    const start = s.calls.at(-1)!;
    expect(start.headers.authorization).toBe(`Bearer ${wireSave(1).jwtToken}`);
    expect(JSON.parse(start.body ?? '')).toMatchObject({
      gameStateId: 1,
      workflowGuid: contract.actions['wood.buy'].workflowGuid,
      targetInvGuid: 'shop-wood',
    });
  });

  it.each([
    ['a text only', { status: 0 }, 'rejected'],
    ['a code', { status: 6, errCode: 'no_space' }, 'no_space'],
  ])('a pick-up the server refuses with %s is failed', async (_, answer, code) => {
    const errMsg = 'Destination has no space. Needs 1, 0 free of 20.';
    const s = server({
      [`GET /Inventories/forLocation/${LOC}`]: () =>
        data([{ inventoryGuid: 'dream', resourceLevelId: L579.dream, quantity: 1, parentInvGuid: LOC }]),
      'POST /Processes': call => data({ ...JSON.parse(call.body ?? ''), affectedInventory: [], errMsg, ...answer }),
    });
    const client = connect(s);
    await client.players.guest();
    const save = await client.saves.latestOrNew();
    expect(await save.pickUp('dream')).toMatchObject({ status: 'failed', changes: [], reason: { code, message: errMsg } });
    expect(save.inventory.list('place').map(i => i.id)).toEqual(['dream']);
  });

  it("an engine that writes null where it wrote -1 is a 'change' once for each row, and shows nothing else", async () => {
    let none: number | null = -1;
    const save1 = () => {
      const w = wireSave(1);
      return { ...w, inventory: w.inventory.map(i => ({ ...i, x: none, y: none })) };
    };
    const s = server({
      'POST /GameState': () => data(save1()),
      'GET /GameState/1': () => data(save1()),
      'POST /Processes': () => jsonResponse(400, { message: 'No.' }),
      'GET /Processes/updateProcesses': () => {
        const gold = save1().inventory.find(i => i.inventoryGuid === 'gold');
        return data([{ processGuid: 'p', status: 9, affectedInventory: [{ ...gold, qtyChg: 0 }] }]);
      },
    });
    const client = createClient({ contract, baseUrl: BASE, storage: memoryStorage(), fetch: s.impl, optimistic: true });
    await client.players.guest();
    const save = await client.saves.latestOrNew();
    let told = 0;
    save.on('change', () => told++);
    none = null;
    const before = JSON.stringify(save.inventory.list());
    await save.catchUp(); // the row in an answer
    await new Promise(resolve => setTimeout(resolve));
    expect(told).toBe(1);
    expect((await save.run('wood.buy')).status).toBe('failed'); // so the save is read again
    await save.catchUp();
    await new Promise(resolve => setTimeout(resolve));
    expect(s.routes()).toContain('GET /GameState/1');
    expect(told).toBe(2);
    expect(JSON.stringify(save.inventory.list())).toBe(before);
  });

  it('a session the server no longer accepts is renewed once, for the same guest', async () => {
    const storage = memoryStorage();
    await connect(server(), storage).players.guest();
    let answers = 0;
    const s = server({
      'GET /GameState/latestForGame/579': () => (answers++ === 0 ? refused(401) : jsonResponse(200, {})),
    });
    const save = await connect(s, storage).saves.latestOrNew();
    expect(save.id).toBe(1);
    expect(s.routes().slice(0, 3)).toEqual([
      'GET /GameState/latestForGame/579',
      'POST /Authentication/login',
      'GET /GameState/latestForGame/579',
    ]);
  });

  it('without a guest, saves refuse with auth before any request', async () => {
    const s = server();
    const e = await connect(s).saves.latestOrNew().catch((x: unknown) => x);
    expect(e).toMatchObject({ kind: 'auth' });
    expect(s.calls).toEqual([]);
  });
});

describe('one session, one open save', () => {
  const start = (call: { body?: string }): Response => data({ ...JSON.parse(call.body ?? ''), status: 9, affectedInventory: [] });
  /** What the server would book a start on: the token names one save, the body another when they got mixed up. */
  const booked = (s: ReturnType<typeof server>) => {
    const { headers, body } = s.calls.filter(c => c.route === 'POST /Processes').at(-1)!;
    return [headers.authorization, JSON.parse(body ?? '').gameStateId];
  };
  const bookedOn = (saveId: number) => [`Bearer ${wireSave(saveId).jwtToken}`, saveId];

  it('a re-read of the save before, answered late, does not take the session back', async () => {
    const late = deferred<Response>();
    let refuse = true;
    let made = 0;
    const s = server({
      'POST /GameState': () => data(wireSave(++made)),
      'GET /GameState/1': () => late.promise,
      'POST /Processes': call => (refuse ? refused(400) : start(call)),
    });
    const client = connect(s);
    await client.players.guest();
    const old = await client.saves.new();
    expect((await old.run('wood.buy')).status).toBe('failed'); // so the next call reads the save again
    const waiting = old.run('wood.buy').catch((e: unknown) => e);
    await settle();
    const next = await client.saves.new();
    late.resolve(data(wireSave(1)));
    expect(await waiting).toMatchObject({ kind: 'precondition' });
    refuse = false;
    expect((await next.run('wood.buy')).status).toBe('awarded');
    expect(booked(s)).toEqual(bookedOn(2));
    expect(s.routes().filter(r => r === 'POST /Processes')).toHaveLength(2);
  });

  it('of two saves opened at once the later one is open, whichever answers first', async () => {
    const late = deferred<Response>();
    const s = server({
      'GET /GameState/1': () => late.promise,
      'GET /GameState/2': () => data(wireSave(2)),
      'GET /Processes/updateProcesses': () => data([]),
      'POST /Processes': start,
    });
    const client = connect(s);
    await client.players.guest();
    const first = client.saves.load(1).catch((e: unknown) => e);
    const second = await client.saves.load(2);
    late.resolve(data(wireSave(1)));
    expect(await first).toMatchObject({ kind: 'precondition' });
    expect((await second.run('wood.buy')).status).toBe('awarded');
    expect(booked(s)).toEqual(bookedOn(2));
  });

  it('a refused token of an older opening does not sign the newer one out', async () => {
    const late = deferred<Response>();
    const s = server({
      'GET /GameState/1': () => late.promise,
      'GET /GameState/2': () => data(wireSave(2)),
      'GET /Processes/updateProcesses': () => data([]),
      'POST /Processes': start,
    });
    const client = connect(s);
    await client.players.guest();
    const first = client.saves.load(1).catch((e: unknown) => e);
    const second = await client.saves.load(2);
    late.resolve(refused(401));
    expect(await first).toBeInstanceOf(BackendError);
    expect((await second.run('wood.buy')).status).toBe('awarded');
    expect(booked(s)).toEqual(bookedOn(2));
  });

  it.each([
    ['has a save', () => data(1)],
    ['has none', () => jsonResponse(200, {})],
  ])('latestOrNew() and then new() at once opens the new one, when the player %s', async (_, latest) => {
    let made = 1;
    const slow = deferred<void>();
    const s = server({
      'GET /GameState/latestForGame/579': () => slow.promise.then(latest),
      'GET /GameState/1': () => data(wireSave(1)),
      'POST /GameState': () => data(wireSave(++made)),
      'GET /Processes/updateProcesses': () => data([]),
      'POST /Processes': start,
    });
    const client = connect(s);
    await client.players.guest();
    const older = client.saves.latestOrNew().catch((e: unknown) => e);
    const newer = client.saves.new();
    await settle();
    slow.resolve();
    expect(await older).toMatchObject({ kind: 'precondition' });
    const save = await newer;
    expect(save.id).toBe(2);
    expect((await save.run('wood.buy')).status).toBe('awarded');
    expect(booked(s)).toEqual(bookedOn(2));
    expect(s.routes().filter(r => r === 'GET /GameState/1' || r === 'POST /GameState')).toEqual(['POST /GameState']);
  });

  describe('an older opening whose session the server does not accept', () => {
    async function slow(first: 'GET /GameState/1' | 'GET /GameState/latestForGame/579') {
      const refusal = deferred<Response>();
      const logins: Deferred<void>[] = [];
      const s = server({
        [first]: () => refusal.promise,
        'GET /GameState/2': () => data(wireSave(2)),
        'GET /Processes/updateProcesses': () => data([]),
        'POST /Authentication/login': async () => {
          logins.push(deferred());
          await logins.at(-1)!.promise;
          return data(makeJwt({}, 'logged-in'));
        },
        'POST /Processes': start,
      });
      const client = connect(s);
      await client.players.guest();
      return { s, client, refusal, logins };
    }

    it('shares its sign-in with the newer one, so none comes late', async () => {
      const { s, client, refusal, logins } = await slow('GET /GameState/1');
      const older = client.saves.load(1).catch((e: unknown) => e);
      await settle();
      refusal.resolve(refused(401));
      await settle();
      const newer = client.saves.load(2);
      await settle();
      const count = logins.length;
      for (const login of logins.reverse()) {
        login.resolve(); // that of the older one last, when there are two
        await settle();
      }
      expect(await older).toBeInstanceOf(BackendError);
      expect((await (await newer).run('wood.buy')).status).toBe('awarded');
      expect(booked(s)).toEqual(bookedOn(2));
      expect(count).toBe(1);
    });

    it('leaves the session of the newer one alone, also when it was looking for the latest save', async () => {
      const { s, client, refusal, logins } = await slow('GET /GameState/latestForGame/579');
      const older = client.saves.latestOrNew().catch((e: unknown) => e);
      await settle();
      const newer = await client.saves.load(2);
      refusal.resolve(refused(401));
      await settle();
      for (const login of logins) login.resolve();
      await settle();
      expect((await newer.run('wood.buy')).status).toBe('awarded');
      expect(booked(s)).toEqual(bookedOn(2));
      expect(logins).toHaveLength(0);
      expect(await older).toMatchObject({ kind: 'auth' });
    });
  });

  it('a sign-in that is answered late leaves a session alone that began in the meantime', async () => {
    const storage = memoryStorage();
    await connect(server(), storage).players.guest();
    storage.setItem(`multibit:${BASE}:579:token`, makeJwt({ exp: 1 }));
    const login = deferred<Response>();
    const account = makeJwt({}, 'email-account');
    const s = server({ 'POST /Authentication/login': () => login.promise, 'POST /Authentication/emailCode/login': () => data(account) });
    const { players } = connect(s, storage);
    const resumed = players.resume();
    expect(await players.signInWithCode('ann@example.com', '123456')).toBe(true);
    login.resolve(data(makeJwt({}, 'logged-in')));
    expect(await resumed).toBe(true);
    expect(storage.getItem(`multibit:${BASE}:579:token`)).toBe(account);
  });
});
