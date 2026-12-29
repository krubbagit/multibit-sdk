// The authenticated JSON transport. It only throws BackendError; deciding what to do about an `auth`
// error belongs to the caller. Never log, echo or embed the token or an Authorization header in an error.

import { BackendError } from './errors';

export interface TokenStore {
  get(): string | null;
  set(token: string): void;
  clear(): void;
}

export interface RequestSpec {
  method: 'GET' | 'POST' | 'PUT';
  /** Path under the API base, with a leading slash, e.g. `/GameState/42`. */
  path: string;
  /** Text is sent as it is: it is JSON already. */
  body?: unknown;
  /** `required` (default): no token means an `auth` error and no request. `optional`: anonymous allowed. */
  auth?: 'required' | 'optional';
  /** Gives up after this long, body included: the call is `unreachable` then. No limit by default. */
  timeoutMs?: number;
  /** The browser finishes the request although the page is gone. */
  keepalive?: boolean;
}

/**
 * For the calls a save makes while it is played: later calls wait for them, so one that hangs would hold up the save.
 * Also for reading ahead, which goes one request after another.
 * The server itself can wait up to 15 seconds for its turn at a save.
 */
export const PLAY_TIMEOUT_MS = 30_000;

export interface RemoteHttp {
  readonly baseUrl: string;
  readonly tokens: TokenStore;
  /** Unwrapped `data`, or `undefined` for a bare/empty success. */
  send<T>(spec: RequestSpec): Promise<T | undefined>;
  /** As `send`, but a success with no `data` is an `invalid-response` error. */
  sendRequired<T>(spec: RequestSpec): Promise<T>;
}

export interface RemoteHttpOptions {
  /** The API root including `/api`, e.g. `https://localhost:7182/api`. */
  baseUrl: string;
  fetchImpl?: typeof fetch;
  tokens: TokenStore;
}

const DEFAULT_REJECTED_MESSAGE = 'The request failed.';

interface ErrorBody {
  message?: unknown;
  code?: unknown;
}

function parseBody(text: string): unknown {
  if (!text.trim()) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function stringField(body: unknown, field: keyof ErrorBody): string | undefined {
  if (body && typeof body === 'object') {
    const value = (body as ErrorBody)[field];
    if (typeof value === 'string' && value.trim()) return value;
  }
  return undefined;
}

export function createRemoteHttp(options: RemoteHttpOptions): RemoteHttp {
  const baseUrl = options.baseUrl.replace(/\/+$/, '');
  const tokens = options.tokens;
  const doFetch: typeof fetch = options.fetchImpl ?? ((...args) => fetch(...args));

  async function execute(spec: RequestSpec): Promise<{ data: unknown }> {
    const token = tokens.get();
    if (spec.auth !== 'optional' && !token) {
      throw new BackendError('auth', 'Sign-in required: no token is stored.');
    }

    const headers: Record<string, string> = { Accept: 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const init: RequestInit = { method: spec.method, headers };
    if (spec.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      init.body = typeof spec.body === 'string' ? spec.body : JSON.stringify(spec.body);
    }
    if (spec.keepalive) init.keepalive = true;

    const { status, text } = await exchange(`${baseUrl}${spec.path}`, init, spec.timeoutMs);
    const body = parseBody(text);

    if (status >= 200 && status < 300) {
      if (text.trim() && body === undefined) {
        throw new BackendError('invalid-response', 'The API returned a response that is not valid JSON.', { status });
      }
      const data =
        body && typeof body === 'object' && 'data' in body ? (body as { data: unknown }).data : undefined;
      return { data: data ?? undefined };
    }

    if (status === 401 || status === 403) {
      throw new BackendError('auth', 'Your session is not authorised (sign in again).', { status });
    }
    if (status === 404) {
      throw new BackendError('not-found', stringField(body, 'message') ?? 'Not found.', { status });
    }
    if (status >= 400 && status < 500) {
      const code = stringField(body, 'code');
      throw new BackendError('rejected', stringField(body, 'message') ?? DEFAULT_REJECTED_MESSAGE, {
        status,
        ...(code ? { code } : {}),
      });
    }
    throw new BackendError('server', `The server returned an error (HTTP ${status}).`, { status });
  }

  /** The whole answer or `unreachable`: a body that stops halfway tells nothing about what the server did. */
  async function exchange(url: string, init: RequestInit, timeoutMs: number | undefined): Promise<{ status: number; text: string }> {
    const answer = async (): Promise<{ status: number; text: string }> => {
      const response = await doFetch(url, init);
      return { status: response.status, text: await response.text() };
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      if (timeoutMs === undefined) return await answer();
      const abort = new AbortController();
      init.signal = abort.signal;
      // Raced and not only aborted: a `fetch` passed in by the page need not listen to the signal.
      const tooLate = new Promise<never>((_, reject) => {
        timer = setTimeout(() => (reject(), abort.abort()), timeoutMs);
      });
      return await Promise.race([answer(), tooLate]);
    } catch {
      throw new BackendError('unreachable', `Could not reach the API at ${baseUrl}`);
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    baseUrl,
    tokens,
    async send<T>(spec: RequestSpec): Promise<T | undefined> {
      return (await execute(spec)).data as T | undefined;
    },
    async sendRequired<T>(spec: RequestSpec): Promise<T> {
      const { data } = await execute(spec);
      if (data === undefined) {
        throw new BackendError('invalid-response', 'The API response did not contain the expected data.');
      }
      return data as T;
    },
  };
}
