// What the example slice3d does by itself, without a server: its check of the contract, its counting, and when it calls something saved.
import { describe, expect, it, vi } from 'vitest';
import { jsonResponse } from '../testing/fake-fetch';

// In a variable, so that the type checker does not follow it into plain JavaScript.
const file = '../../../../examples/slice3d/tools.mjs';
const { countRequests, isSame, missingPieces, quietTime, readOptions, savedSoFar, withoutSecrets } = await import(file);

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

  it.each([[{ kind: 'GET GameState' }, 0, 1], [{ kind: 'PUT GameState/position' }, 1, 0]])('quiet time with %o in one of 720 frames', async (request, saves, problems) => {
    const log: unknown[] = [];
    let n = 0;
    const quiet = await quietTime({ seconds: 12, log, mostSaves: 3, frame: () => ++n === 400 && log.push(request), wait: async () => undefined });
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
    expect([isSame({ x: 1.0004 }, { x: 1 }), isSame({ x: 1.001 }, { x: 1 }), isSame({ x: 1, y: 2 }, { x: 1 }), isSame([], {}), isSame(null, 0)]).toEqual([true, false, false, false, false]);
    expect(withoutSecrets(`a eyJh.eyJi.c-d ${GUID} me@example.com my-login`, ['my-login'])).toBe('a [hidden] [id] [address] [hidden]');
  });
});
