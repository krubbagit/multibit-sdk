import { describe, expect, it } from 'vitest';
import { runCli } from '../cli';
import { generateContract } from '../contract/generate';
import { renderJson } from '../contract/render';
import { game579Raw, game579Scenes } from '../testing/config-fixtures';
import { fakeFetch, jsonResponse, type FakeResponse } from '../testing/fake-fetch';

const cli = (args: string[], ...responses: FakeResponse[]) => cliWith({}, args, ...responses);

async function cliWith(env: Record<string, string>, args: string[], ...responses: FakeResponse[]) {
  const f = fakeFetch(...responses);
  const seen = { out: '', err: '', files: {} as Record<string, string> };
  const code = await runCli(args, {
    out: t => void (seen.out += t),
    err: t => void (seen.err += t),
    fetch: f.impl,
    env,
    write: async (file, text) => void (seen.files[file] = text),
  });
  return { code, calls: f.calls, ...seen };
}

const config = () => jsonResponse(200, { data: game579Raw });
const overlook = () => jsonResponse(200, { data: game579Scenes[0] });

describe('multibit contract', () => {
  it('reads the config without credentials and prints a TypeScript module', async () => {
    const r = await cli(['contract', '579', '--api', 'https://localhost:7182/api/'], config(), overlook());
    expect(r.code).toBe(0);
    expect(r.calls).toMatchObject([
      { method: 'GET', url: 'https://localhost:7182/api/GameConfig/579' },
      { method: 'GET', url: 'https://localhost:7182/api/LocationNodes/sceneSnapshot/579/5342' },
    ]);
    for (const call of r.calls) expect(call.headers).not.toHaveProperty('authorization');
    expect(r.out).toContain('as const;');
  });

  it('writes JSON to a file', async () => {
    const r = await cli(['contract', '579', '--format', 'json', '--out', 'c.json'], config(), overlook());
    expect(r.files['c.json']).toBe(renderJson(generateContract(game579Raw, game579Scenes)));
    expect(r.out).toBe('');
  });

  it('goes on without a destination that was deleted, and says which places it could not read', async () => {
    const r = await cli(['contract', '579', '--out', 'c.ts'], config(), jsonResponse(404, { message: 'Not found.' }));
    expect(r.code).toBe(0);
    expect(r.files['c.ts']).toContain('"toName": "Overlook"');
    expect(r.err).toMatch(/Not known.*startLocation, overlook/s);
  });

  it('stops when a scene read fails for another reason', async () => {
    const r = await cli(['contract', '579', '--out', 'c.ts'], config(), jsonResponse(500, { message: 'Broken.' }));
    expect(r.code).toBe(1);
    expect(r.files).toEqual({});
  });

  it('explains a game that cannot be read, and writes nothing', async () => {
    const r = await cli(['contract', '579', '--out', 'c.ts'], jsonResponse(400, { message: 'Not available.' }));
    expect(r.code).toBe(1);
    expect(r.err).toMatch(/Direct Link/);
    expect(r.files).toEqual({});
  });

  it('refuses bad arguments with the usage text and no request', async () => {
    for (const args of [[], ['build'], ['contract'], ['contract', '0'], ['contract', '5', '--format', 'xml'], ['contract', '5', '--out']]) {
      const r = await cli(args);
      expect(r.code).toBe(1);
      expect(r.err).toContain('Usage:');
      expect(r.calls).toEqual([]);
    }
  });
});

describe('multibit contract with a token', () => {
  const API = 'https://localhost:7182/api';
  const TOKEN = 'secret-token';
  const START = 5341;
  const ok = (body: unknown) => jsonResponse(200, { data: body });
  const args = ['contract', '579', '--api', API, '--out', 'c.json', '--format', 'json'];
  const start = {
    ...(game579Scenes[0] as object),
    locationNodeId: START,
    nodeName: 'Start',
    resourceId: 29604,
    items: [{ resourceId: 29611, rscType: 24 }],
  };
  /** Two maps; the start place is one nothing leads to. */
  const world = () => [
    config(),
    ok([{ locationMapId: 7 }, { locationMapId: 8 }]),
    ok([{ locationNodeId: 5342, locationMapId: 7, nodeType: 2 }, { locationNodeId: START, locationMapId: 7, nodeType: 2 }]),
    ok([]),
    ok(start),
    overlook(),
  ];

  it('reads every place of every map, so the start place has its navs too', async () => {
    const r = await cliWith({ MULTIBIT_TOKEN: TOKEN }, args, ...world());
    expect(r.code).toBe(0);
    expect(r.calls.map(c => c.url.replace(API, ''))).toEqual([
      '/GameConfig/579',
      '/LocationMaps/forGame/579',
      '/LocationNodes/forMap/7',
      '/LocationNodes/forMap/8',
      '/LocationNodes/sceneSnapshot/579/5341',
      '/LocationNodes/sceneSnapshot/579/5342',
    ]);
    for (const call of r.calls) expect(call).toMatchObject({ method: 'GET', headers: { authorization: `Bearer ${TOKEN}` } });
    const { places } = JSON.parse(r.files['c.json']);
    expect(places.startLocation.navs).toEqual(['toOverlook.travel']);
    expect(places.overlook.navs).toEqual([]);
    expect(r.err).not.toMatch(/Not known/);
  });

  it('takes the token as a flag, before the environment, and never shows or writes it', async () => {
    const r = await cliWith({ MULTIBIT_TOKEN: 'other' }, [...args, '--token', TOKEN], ...world());
    expect(r.calls[0].headers.authorization).toBe(`Bearer ${TOKEN}`);
    const failures = [
      await cli([...args, '--token', TOKEN], jsonResponse(401, {})),
      await cli([...args, '--tokn', TOKEN]),
      await cli([...args, '--token', TOKEN], new Error(TOKEN)),
    ];
    for (const seen of [r, ...failures]) expect(seen.out + seen.err + JSON.stringify(seen.files)).not.toContain(TOKEN);
    for (const seen of failures) expect(seen.code).toBe(1);
    expect(failures[0].err).toMatch(/token/i);
  });

  it('without one, a single plain warning names the places it could not read', async () => {
    const r = await cli(args, config(), overlook());
    expect(r.err.match(/startLocation/g)).toHaveLength(1);
    expect(r.err).toMatch(/MULTIBIT_TOKEN/);
  });
});
