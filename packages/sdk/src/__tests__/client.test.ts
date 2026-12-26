import { describe, expect, it } from 'vitest';
import { createClient } from '../client';
import { BackendError } from '../errors';
import { generateContract } from '../contract/generate';
import { PLAYER, L579 } from '../rules/__tests__/helpers';
import { memoryStorage, type StorageAdapter } from '../storage';
import { game579Raw } from '../testing/config-fixtures';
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
