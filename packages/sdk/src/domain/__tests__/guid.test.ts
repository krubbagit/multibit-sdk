import { describe, expect, it } from 'vitest';
import { NULL_GUID, newGuid } from '../guid';

const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('guid helpers', () => {
  it('NULL_GUID is the all-zero GUID the server treats as "none"', () => {
    expect(NULL_GUID).toBe('00000000-0000-0000-0000-000000000000');
  });

  it('newGuid returns a lower-case v4 GUID', () => {
    expect(newGuid()).toMatch(V4);
  });

  it('newGuid does not repeat', () => {
    const seen = new Set(Array.from({ length: 200 }, () => newGuid()));
    expect(seen.size).toBe(200);
  });

  it('newGuid still works when crypto.randomUUID is unavailable', () => {
    const original = globalThis.crypto.randomUUID;
    Object.defineProperty(globalThis.crypto, 'randomUUID', { value: undefined, configurable: true });
    try {
      expect(newGuid()).toMatch(V4);
    } finally {
      Object.defineProperty(globalThis.crypto, 'randomUUID', { value: original, configurable: true });
    }
  });
});
