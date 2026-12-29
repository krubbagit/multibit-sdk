// What the example slice3d does by itself, without a server: its check of the contract, its counting, and when it calls something saved.
import { describe, expect, it, vi } from 'vitest';
import { jsonResponse } from '../testing/fake-fetch';

// In a variable, so that the type checker does not follow it into plain JavaScript.
const file = '../../../../examples/slice3d/tools.mjs';
const { countRequests, createStorage, isSame, missingPieces, quietTime, readOptions, savedSoFar, withoutSecrets } = await import(file);

const API = 'https://localhost:7182/api';
const GUID = '6f6b8f3e-0000-4000-8000-000000000001';
const row = (resource: string, quantity: number) => ({ resource, quantity });
const must = (resource: string, op: string) => ({ kind: 'item', ...row(resource, 1), op });
const action = (inputs: unknown[], requires: unknown[], outputs: unknown[]) => ({ inputs, requires, outputs, duration: 0, cooldown: 0 });
const keys = (...names: string[]) => Object.fromEntries(names.map(name => [name, {}]));
const contract = () => ({
  is3d: true,
  places: keys('ship', 'outside', 'cargoBay'),
  resources: keys('sprayFoam', 'scrap', 'powerCell', 'airTank', 'crate', 'foamMixer', 'breach', 'airValve', 'radio', 'breachSealed', 'cargoPressurized', 'radioWorking'),
  stats: { air: { tagId: 1, max: 90 } },
  slots: { tank: { tagId: 2, name: 'Tank' } },
  actions: {
    'foamMixer.mixFoam': action([row('scrap', 2)], [], [row('sprayFoam', 1)]),
    'breach.sealBreach': action([row('sprayFoam', 2)], [must('breachSealed', '<')], [row('breachSealed', 1)]),
    'airValve.pressurize': action([], [must('breachSealed', '>='), must('cargoPressurized', '<')], [row('cargoPressurized', 1)]),
    'radio.installPowerCell': action([row('powerCell', 1)], [], [row('radioWorking', 1)]),
  } as Record<string, any>,
});

describe('the slice example', () => {
  it('names every piece that the game lacks, and nothing for one that has them all', () => {
    expect(missingPieces(contract())).toEqual([]);
    const without = (change: (c: any) => void): string => {
      const c = contract();
      change(c);
      return missingPieces(c).join();
    };
    expect(without(c => delete c.is3d)).toContain('3D');
    expect(without(c => (c.stats.air.itemOnly = true))).toContain('"Air"');
    expect(without(c => delete c.slots)).toContain('"Tank"');
    for (const group of ['places', 'resources', 'actions'] as const) {
      for (const key of Object.keys(contract()[group])) expect(without(c => delete c[group][key])).toContain(key);
    }
    for (const [key, { inputs, requires, outputs }] of Object.entries(contract().actions)) {
      for (const [part, rows] of Object.entries({ inputs, requires, outputs })) {
        rows.forEach((_: unknown, i: number) => expect(without(c => c.actions[key][part].splice(i, 1))).toMatch(new RegExp(`^${key}: [^,]+(, and does not take it)?$`)));
      }
    }
    expect(without(c => (c.actions['breach.sealBreach'].inputs[0].at = 'place'))).toContain('from the bag');
    for (const change of [{ duration: 5 }, { needsCollect: true }]) {
      expect(without(c => Object.assign(c.actions['foamMixer.mixFoam'], change))).toBe('foamMixer.mixFoam: is done at once, with nothing to collect');
    }
    for (const change of [{ level: 2 }, { chance: 50 }, { kind: 'weighted' }]) {
      expect(without(c => Object.assign(c.actions['breach.sealBreach'].outputs[0], change))).toBe('breach.sealBreach: gives 1 Breach Sealed');
    }
    expect(missingPieces({ ...contract(), places: {}, slots: {} })).toHaveLength(4);
  });

  it('counts requests by kind and keeps no id, header, body or answer', async () => {
    const send = vi.fn(async () => jsonResponse(200, { data: { positionSaved: true, secret: 'x' } }));
    const { log, fetchOf } = countRequests(API, send);
    await fetchOf('first')(`${API}/Inventories/forLocation/${GUID}`, { headers: { Authorization: 'Bearer token' } });
    const answer = await fetchOf('second')(`${API}/GameState/42/position`, { method: 'PUT', body: '{"position":null}' });
    expect(log).toEqual([
      { who: 'first', kind: 'GET Inventories/forLocation' },
      { who: 'second', kind: 'PUT GameState/position', answer: { status: 200, positionSaved: true } },
    ]);
    expect(await answer.json()).toEqual({ data: { positionSaved: true, secret: 'x' } }); // the SDK can still read it
  });

  it.each([['GET GameState', 1, 0, 1], ['PUT GameState/position', 3, 3, 0], ['PUT GameState/position', 4, 4, 1]])('quiet time of 720 frames with %s, %i times', async (kind, times, saves, problems) => {
    const log: unknown[] = [];
    let n = 0;
    const quiet = await quietTime({ seconds: 12, log, mostSaves: 3, frame: () => ++n % (720 / times) === 0 && log.push({ kind }), wait: async () => undefined });
    expect([n, quiet.frames, quiet.saves, quiet.problems.length]).toEqual([720, 720, saves, problems]);
  });

  it('goes by the latest answer about each part, and by a position sent after the last call', () => {
    const put = (answer: unknown) => ({ who: 'first', kind: 'PUT GameState/position', answer });
    const [data, spot] = [put({ status: 200, clientDataSaved: true }), put({ status: 200, positionSaved: true })];
    expect(savedSoFar([data, spot], 1)).toBeUndefined(); // two answers, half each
    expect(savedSoFar([data, spot], 2).problem).toContain('position not saved'); // that was about an older spot
    expect(savedSoFar([data, spot, put({ status: 200, positionSaved: false })], 1).problem).toContain('position refused');
    expect(savedSoFar([data, put({ status: 400, code: 'position_not_saved' }), spot], 1)).toBeUndefined();
    expect(savedSoFar([data, put({ status: 400, code: 'position_not_saved' })], 1).problem).toContain('position_not_saved');
    expect(savedSoFar([data, spot, put(null)], 1).problem).toContain('no answer yet');
    expect(savedSoFar([data, put({})], 1).problem).toContain('had no answer');
    expect(savedSoFar([], 0).problem).toContain('nothing was sent');
    for (const status of [404, 405]) expect(savedSoFar([put({ status })], 0)).toMatchObject({ isFinal: true, problem: expect.stringContaining('does not keep position and client data') });
  });

  it('needs its options, compares to the millimetre and hides logins', () => {
    const all = ['--api', `${API}/`, '--game', '5', '--contract', 'c.json'];
    expect(readOptions(all)).toEqual({ api: API, game: 5, contract: 'c.json' });
    for (const i of [0, 2, 4]) expect(() => readOptions(all.filter((_, n) => n !== i && n !== i + 1))).toThrow(`Missing: ${all[i]}`);
    expect(() => readOptions(['--token', 'abc'])).toThrow(/^(?![^]*abc)/);
    for (const api of ['localhost:7182/api', 'ftp://localhost/api', 'https://me:abc@localhost/api']) {
      expect(() => readOptions(['--api', api, ...all.slice(2)])).toThrow(/^--api must be an address (?!.*abc)/);
    }
    expect([isSame({ x: 1.0004 }, { x: 1 }), isSame({ x: 1.001 }, { x: 1 }), isSame({ x: 1, y: 2 }, { x: 1 }), isSame([], {}), isSame(null, 0)]).toEqual([true, false, false, false, false]);
    expect(withoutSecrets(`a eyJh.eyJi.c-d ${GUID} me@example.com my-login`, ['my-login'])).toBe('a [hidden] [id] [address] [hidden]');
  });

  it('keeps what is stored as a secret, and a copy of the storage goes its own way', () => {
    const secrets = new Set<string>();
    const first = createStorage(secrets);
    first.setItem('login', 'one');
    const second = first.copy();
    expect(second.getItem('login')).toBe('one');
    second.setItem('login', 'two');
    first.setItem('more', 'three');
    expect([first.getItem('login'), second.getItem('login'), second.getItem('more')]).toEqual(['one', 'two', null]);
    second.removeItem('login');
    expect([first.getItem('login'), second.getItem('login')]).toEqual(['one', null]);
    expect([...secrets]).toEqual(['one', 'two', 'three']);
  });
});
