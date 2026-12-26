import { describe, expect, it } from 'vitest';
import { runCli } from '../cli';
import { generateContract } from '../contract/generate';
import { renderJson } from '../contract/render';
import { game579Raw, game579Scenes } from '../testing/config-fixtures';
import { fakeFetch, jsonResponse, type FakeResponse } from '../testing/fake-fetch';

async function cli(args: string[], ...responses: FakeResponse[]) {
  const f = fakeFetch(...responses);
  const seen = { out: '', err: '', files: {} as Record<string, string> };
  const code = await runCli(args, {
    out: t => void (seen.out += t),
    err: t => void (seen.err += t),
    fetch: f.impl,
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
    expect(r.err).toMatch(/not known.*startLocation, overlook/s);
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
