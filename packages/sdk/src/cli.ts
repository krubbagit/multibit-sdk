// `multibit contract <gameId>`: writes a game's contract file. Kept free of process globals so tests can
// run it; bin/multibit.mjs supplies them.

import { writeFile } from 'node:fs/promises';
import { DEFAULT_BASE_URL } from './base-url';
import { destinationNodes, generateContract } from './contract/generate';
import { renderJson, renderTypeScript } from './contract/render';
import { BackendError } from './errors';
import { createRemoteHttp, type RemoteHttp } from './http';
import { createTokenStore, memoryStorage } from './storage';

export const USAGE = `Usage: multibit contract <gameId> [options]

Writes the contract of one game: every resource and action by name, with types.

  --out <file>        write to a file instead of standard output
  --format <ts|json>  TypeScript module (default) or plain JSON
  --api <url>         API root, default ${DEFAULT_BASE_URL}
`;

export interface CliIo {
  out(text: string): void;
  err(text: string): void;
  fetch?: typeof fetch;
  write?(file: string, text: string): Promise<void>;
}

interface Options {
  gameId: number;
  api: string;
  format: 'ts' | 'json';
  file?: string;
}

function parse(argv: readonly string[]): Options | string {
  const [command, id, ...rest] = argv;
  if (command !== 'contract') return command ? `Unknown command "${command}".` : 'No command given.';
  if (!id || !/^[1-9]\d{0,9}$/.test(id)) return 'gameId must be a positive whole number.';
  const options: Options = { gameId: Number(id), api: DEFAULT_BASE_URL, format: 'ts' };
  for (let i = 0; i < rest.length; i += 2) {
    const [flag, value] = [rest[i], rest[i + 1]];
    if (!value) return `${flag} needs a value.`;
    if (flag === '--out') options.file = value;
    else if (flag === '--api') options.api = value;
    else if (flag === '--format' && (value === 'ts' || value === 'json')) options.format = value;
    else return `Unknown option ${flag} ${value}.`;
  }
  return options;
}

const isRefusal = (e: unknown): boolean => e instanceof BackendError && (e.kind === 'rejected' || e.kind === 'not-found');

/** The places navigation items lead to. One that is gone or half made is left out: the game still runs. */
async function readScenes(http: RemoteHttp, gameId: number, nodes: readonly number[]): Promise<unknown[]> {
  const scenes: unknown[] = [];
  for (const node of nodes) {
    try {
      scenes.push(await http.sendRequired({ method: 'GET', path: `/LocationNodes/sceneSnapshot/${gameId}/${node}`, auth: 'optional' }));
    } catch (e) {
      if (!isRefusal(e)) throw e;
    }
  }
  return scenes;
}

/** Runs the CLI and returns the exit code. */
export async function runCli(argv: readonly string[], io: CliIo): Promise<number> {
  if (argv.includes('--help') || argv.includes('-h')) {
    io.out(USAGE);
    return 0;
  }
  const options = parse(argv);
  if (typeof options === 'string') {
    io.err(`${options}\n\n${USAGE}`);
    return 1;
  }
  try {
    const http = createRemoteHttp({
      baseUrl: options.api,
      fetchImpl: io.fetch,
      tokens: createTokenStore(memoryStorage(), 'token'),
    });
    const raw = await http.sendRequired<unknown>({ method: 'GET', path: `/GameConfig/${options.gameId}`, auth: 'optional' });
    const contract = generateContract(raw, await readScenes(http, options.gameId, destinationNodes(raw)));
    const text = options.format === 'json' ? renderJson(contract) : renderTypeScript(contract);
    if (options.file) {
      await (io.write ?? ((file, body) => writeFile(file, body)))(options.file, text);
      io.err(`Wrote ${options.file}: ${Object.keys(contract.actions).length} actions, ${Object.keys(contract.resources).length} resources.\n`);
    } else {
      io.out(text);
    }
    const unread = Object.keys(contract.places).filter(k => !contract.places[k].navs);
    if (Object.keys(contract.navs).length && unread.length) {
      io.err(`Which navigation items stand here is not known: ${unread.join(', ')}. A running game tells: save.navs().\n`);
    }
    return 0;
  } catch (e) {
    io.err(`${e instanceof Error ? e.message : String(e)}\n`);
    if (isRefusal(e)) io.err(`Game ${options.gameId} must exist and be set to Direct Link or higher; a Draft game is not readable.\n`);
    return 1;
  }
}
