import { describe, expect, it } from 'vitest';
import { checkToken } from '../token-check';
import { makeJwt } from '../testing/fake-fetch';

const NOW = Date.UTC(2026, 9, 25, 12, 0, 0);
const sec = (ms: number) => Math.floor(ms / 1000);

describe('checkToken', () => {
  it('accepts a well-formed unexpired token', () => {
    expect(checkToken(makeJwt({ exp: sec(NOW) + 3600 }), NOW)).toEqual({ ok: true });
  });

  it('accepts a token with no exp claim', () => {
    const jwt = makeJwt({});
    const noExp = jwt.split('.');
    noExp[1] = btoa(JSON.stringify({ sub: 'u1' })).replace(/=+$/, '');
    expect(checkToken(noExp.join('.'), NOW)).toEqual({ ok: true });
  });

  it('ignores a non-numeric exp', () => {
    expect(checkToken(makeJwt({ exp: 'soon' }), NOW)).toEqual({ ok: true });
  });

  it('rejects an expired token as expired', () => {
    expect(checkToken(makeJwt({ exp: sec(NOW) - 1 }), NOW)).toEqual({ ok: false, reason: 'expired' });
  });

  it('treats exp == now as expired (the claim is the first invalid second)', () => {
    expect(checkToken(makeJwt({ exp: sec(NOW) }), NOW)).toEqual({ ok: false, reason: 'expired' });
  });

  it.each([
    ['garbage', 'not-a-token'],
    ['two parts', 'aaa.bbb'],
    ['four parts', 'a.b.c.d'],
    ['empty part', 'aaa..ccc'],
    ['empty string', ''],
  ])('rejects %s as malformed', (_n, token) => {
    expect(checkToken(token, NOW)).toEqual({ ok: false, reason: 'malformed' });
  });

  it('rejects a payload that is not base64url', () => {
    expect(checkToken('aaa.!!!not*base64!!!.ccc', NOW)).toEqual({ ok: false, reason: 'malformed' });
  });

  it('rejects a payload that decodes to something that is not JSON', () => {
    const notJson = btoa('hello world').replace(/=+$/, '');
    expect(checkToken(`aaa.${notJson}.ccc`, NOW)).toEqual({ ok: false, reason: 'malformed' });
  });

  it('rejects a payload that is JSON but not an object', () => {
    const arr = btoa('[1,2]').replace(/=+$/, '');
    expect(checkToken(`aaa.${arr}.ccc`, NOW)).toEqual({ ok: false, reason: 'malformed' });
  });

  it('rejects a missing token as missing', () => {
    expect(checkToken(null, NOW)).toEqual({ ok: false, reason: 'missing' });
  });

  it('never echoes the token in its result', () => {
    const jwt = makeJwt({ exp: 1 }, 'SECRETSIG');
    expect(JSON.stringify(checkToken(jwt, NOW))).not.toContain('SECRETSIG');
  });
});
