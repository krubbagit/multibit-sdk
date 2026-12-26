// `multibit contract <gameId>`: writes a game's contract file. Kept free of process globals so tests can
// run it; bin/multibit.mjs supplies them.

import { writeFile } from 'node:fs/promises';
import { DEFAULT_BASE_URL } from './base-url';
import { generateContract } from './contract/generate';
import { renderJson, renderTypeScript } from './contract/render';
import { BackendError } from './errors';
import { createRemoteHttp } from './http';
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
    const contract = generateContract(raw);
    const text = options.format === 'json' ? renderJson(contract) : renderTypeScript(contract);
    if (options.file) {
      await (io.write ?? ((file, body) => writeFile(file, body)))(options.file, text);
      io.err(`Wrote ${options.file}: ${Object.keys(contract.actions).length} actions, ${Object.keys(contract.resources).length} resources.\n`);
    } else {
      io.out(text);
    }
    return 0;
  } catch (e) {
    const refused = e instanceof BackendError && (e.kind === 'rejected' || e.kind === 'not-found');
    io.err(`${e instanceof Error ? e.message : String(e)}\n`);
    if (refused) io.err(`Game ${options.gameId} must exist and be set to Direct Link or higher; a Draft game is not readable.\n`);
    return 1;
  }
}
