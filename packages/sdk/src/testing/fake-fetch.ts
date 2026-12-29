// Test helpers for the remote backend: a recording fake `fetch` and response builders.
import { vi } from 'vitest';
import type { TokenStore } from '../http';
import { createTokenStore, memoryStorage } from '../storage';

export interface RecordedCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | undefined;
  /** Only there when it was asked for. */
  keepalive?: true;
}

export type FakeResponse = Response | Error | ((call: RecordedCall) => Response | Error);

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export function textResponse(status: number, body: string, contentType = 'text/html'): Response {
  return new Response(body, { status, headers: { 'Content-Type': contentType } });
}

export function emptyResponse(status: number): Response {
  return new Response(null, { status });
}

/** Responses are consumed in order; an `Error` makes fetch reject. */
export function fakeFetch(...responses: FakeResponse[]) {
  const calls: RecordedCall[] = [];
  const queue = [...responses];
  const impl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((v, k) => {
      headers[k.toLowerCase()] = v;
    });
    const call: RecordedCall = {
      url: String(input),
      method: init?.method ?? 'GET',
      headers,
      body: typeof init?.body === 'string' ? init.body : undefined,
      ...(init?.keepalive && { keepalive: true }),
    };
    calls.push(call);
    const next = queue.shift();
    if (next === undefined) throw new Error(`fakeFetch: no response queued for ${call.method} ${call.url}`);
    const resolved = typeof next === 'function' ? next(call) : next;
    if (resolved instanceof Error) throw resolved;
    return resolved;
  });
  return { impl: impl as unknown as typeof fetch, calls, mock: impl };
}

const TOKEN_KEY = 'token';

/** An in-memory stand-in for the browser's localStorage, shared by the tests of one file. */
export const localStorage = memoryStorage();

/** The token store the lifted transport tests use, over the storage above. */
export const testTokens = (): TokenStore => createTokenStore(localStorage, TOKEN_KEY);

export function setToken(token: string | null): void {
  if (token === null) localStorage.removeItem(TOKEN_KEY);
  else localStorage.setItem(TOKEN_KEY, token);
}

function b64url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** A structurally valid (unsigned) JWT for tests. `tag` makes two tokens distinguishable. */
export function makeJwt(payload: Record<string, unknown> = {}, tag = 'sig'): string {
  const enc = new TextEncoder();
  const header = b64url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body = b64url(enc.encode(JSON.stringify({ sub: 'u1', exp: 4_102_444_800, ...payload })));
  return `${header}.${body}.${tag}`;
}
