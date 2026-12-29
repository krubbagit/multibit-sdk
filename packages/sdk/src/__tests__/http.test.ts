import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRemoteHttp } from '../http';
import { BackendError } from '../errors';
import { emptyResponse, fakeFetch, jsonResponse, localStorage, setToken, testTokens, textResponse } from '../testing/fake-fetch';

const BASE = 'https://api.test/api';
const SECRET = 'eyJ.secret-token.value';

function http(...responses: Parameters<typeof fakeFetch>) {
  const f = fakeFetch(...responses);
  return { ...f, http: createRemoteHttp({ baseUrl: BASE, tokens: testTokens(), fetchImpl: f.impl }) };
}

async function errorOf(p: Promise<unknown>): Promise<BackendError> {
  const e = await p.then(
    () => null,
    (x: unknown) => x,
  );
  expect(e).toBeInstanceOf(BackendError);
  return e as BackendError;
}

beforeEach(() => {
  localStorage.removeItem('token');
  setToken(SECRET);
});

describe('remote-http: success shapes', () => {
  it('unwraps data from a 200 {data,message} envelope', async () => {
    const { http: h, calls } = http(jsonResponse(200, { data: { id: 5 }, message: 'ok' }));
    expect(await h.sendRequired<{ id: number }>({ method: 'GET', path: '/Thing/5' })).toEqual({ id: 5 });
    expect(calls[0].url).toBe(`${BASE}/Thing/5`);
    expect(calls[0].method).toBe('GET');
  });

  it('treats a bare 200 with an empty body as no data', async () => {
    const { http: h } = http(emptyResponse(200));
    expect(await h.send({ method: 'GET', path: '/Thing' })).toBeUndefined();
  });

  it('sends a JSON body on POST', async () => {
    const { http: h, calls } = http(jsonResponse(200, { data: {} }));
    await h.send({ method: 'POST', path: '/Thing', body: { a: 1 } });
    expect(calls[0].method).toBe('POST');
    expect(calls[0].headers['content-type']).toContain('application/json');
    expect(JSON.parse(calls[0].body ?? '')).toEqual({ a: 1 });
  });

  it('sends Authorization: Bearer when a token exists', async () => {
    const { http: h, calls } = http(jsonResponse(200, { data: {} }));
    await h.send({ method: 'GET', path: '/Thing' });
    expect(calls[0].headers.authorization).toBe(`Bearer ${SECRET}`);
  });

  it('omits Authorization when there is no token and auth is optional', async () => {
    setToken(null);
    const { http: h, calls } = http(jsonResponse(200, { data: {} }));
    await h.send({ method: 'GET', path: '/Thing', auth: 'optional' });
    expect(calls).toHaveLength(1);
    expect(calls[0].headers.authorization).toBeUndefined();
  });
});

describe('remote-http: errors', () => {
  it('maps 400 {message} to rejected with the message verbatim', async () => {
    const { http: h } = http(jsonResponse(400, { message: 'Game not found' }));
    const e = await errorOf(h.send({ method: 'POST', path: '/GameState', body: {} }));
    expect(e.kind).toBe('rejected');
    expect(e.message).toBe('Game not found');
    expect(e.status).toBe(400);
  });

  it('keeps the code from 400 {message, code}', async () => {
    const { http: h } = http(jsonResponse(400, { message: 'Nope', code: 'E_NOPE' }));
    const e = await errorOf(h.send({ method: 'GET', path: '/x' }));
    expect(e.kind).toBe('rejected');
    expect(e.code).toBe('E_NOPE');
  });

  it('uses a default message for a 400 with no body', async () => {
    const { http: h } = http(emptyResponse(400));
    const e = await errorOf(h.send({ method: 'GET', path: '/x' }));
    expect(e.kind).toBe('rejected');
    expect(e.message).toBe('The request failed.');
  });

  it.each([401, 403])('maps %i with an empty body to auth', async status => {
    const { http: h } = http(emptyResponse(status));
    const e = await errorOf(h.send({ method: 'GET', path: '/x' }));
    expect(e.kind).toBe('auth');
    expect(e.status).toBe(status);
  });

  it('maps 404 to not-found', async () => {
    const { http: h } = http(emptyResponse(404));
    expect((await errorOf(h.send({ method: 'GET', path: '/x' }))).kind).toBe('not-found');
  });

  it('maps a 500 with an HTML body to server', async () => {
    const { http: h } = http(textResponse(500, '<html>boom</html>'));
    const e = await errorOf(h.send({ method: 'GET', path: '/x' }));
    expect(e.kind).toBe('server');
    expect(e.message).not.toContain('<html>');
  });

  it('maps a rejected fetch to unreachable naming the API base', async () => {
    const { http: h } = http(new TypeError('Failed to fetch'));
    const e = await errorOf(h.send({ method: 'GET', path: '/x' }));
    expect(e.kind).toBe('unreachable');
    expect(e.message).toBe(`Could not reach the API at ${BASE}`);
  });

  it('maps a 200 without data to invalid-response when data is required', async () => {
    const { http: h } = http(jsonResponse(200, { message: 'ok' }));
    const e = await errorOf(h.sendRequired({ method: 'GET', path: '/x' }));
    expect(e.kind).toBe('invalid-response');
  });

  it('maps a 200 with an unparseable body to invalid-response', async () => {
    const { http: h } = http(textResponse(200, 'not json'));
    expect((await errorOf(h.send({ method: 'GET', path: '/x' }))).kind).toBe('invalid-response');
  });

  it('fails an auth-required call with no token as auth without calling fetch', async () => {
    setToken(null);
    const { http: h, mock } = http(jsonResponse(200, { data: {} }));
    const e = await errorOf(h.send({ method: 'GET', path: '/x' }));
    expect(e.kind).toBe('auth');
    expect(mock).not.toHaveBeenCalled();
  });

  it.each([200, 400])('a body that stops halfway is unreachable, not an empty answer (HTTP %i)', async status => {
    const cut = new ReadableStream({
      start(body) {
        body.enqueue(new TextEncoder().encode('{"data":[{"id"'));
        body.error(new TypeError('network error'));
      },
    });
    const { http: h } = http(new Response(cut, { status }));
    expect((await errorOf(h.send({ method: 'GET', path: '/x' }))).kind).toBe('unreachable');
  });

  it('never puts the token into an error message', async () => {
    const cases = [
      jsonResponse(400, { message: 'bad' }),
      emptyResponse(401),
      textResponse(500, 'x'),
      new TypeError('Failed to fetch'),
      jsonResponse(200, {}),
    ];
    for (const response of cases) {
      const { http: h } = http(response);
      const e = await errorOf(h.sendRequired({ method: 'GET', path: '/x' }));
      expect(e.message).not.toContain(SECRET);
      expect(String(e.stack ?? '')).not.toContain(SECRET);
    }
  });
});

describe('remote-http: a time limit', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  /** How a call stands: its error kind, or that nothing came yet. */
  function watch(p: Promise<unknown>) {
    const seen: { kind?: string } = {};
    p.then(() => (seen.kind = 'answered'), (e: BackendError) => (seen.kind = e.kind));
    return seen;
  }
  const hung = <T>(): Promise<T> => new Promise<T>(() => undefined);
  const withFetch = (impl: typeof fetch) => createRemoteHttp({ baseUrl: BASE, tokens: testTokens(), fetchImpl: impl });

  it.each<[string, typeof fetch]>([
    ['no answer', () => hung()],
    ['an answer without an end', async () => new Response(new ReadableStream(), { status: 200 })],
  ])('gives up on %s as unreachable, and stops the request', async (_, impl) => {
    let signal: AbortSignal | null | undefined;
    const h = withFetch((url, init) => ((signal = init?.signal), impl(url, init)));
    const call = watch(h.send({ method: 'GET', path: '/x', timeoutMs: 1000 }));
    await vi.advanceTimersByTimeAsync(999);
    expect([call.kind, signal?.aborted]).toEqual([undefined, false]);
    await vi.advanceTimersByTimeAsync(1);
    expect([call.kind, signal?.aborted]).toEqual(['unreachable', true]);
  });

  it('waits as long as it takes without one', async () => {
    const call = watch(withFetch(() => hung()).send({ method: 'GET', path: '/x' }));
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(call.kind).toBeUndefined();
  });

  it('leaves no timer behind', async () => {
    const h = withFetch(async () => jsonResponse(200, { data: 1 }));
    expect(await h.send({ method: 'GET', path: '/x', timeoutMs: 1000 })).toBe(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});
