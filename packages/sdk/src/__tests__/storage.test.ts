import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTokenStore, defaultStorage, memoryStorage } from '../storage';

afterEach(() => vi.unstubAllGlobals());

describe('defaultStorage', () => {
  it('uses localStorage when it works', () => {
    const local = memoryStorage();
    vi.stubGlobal('localStorage', local);
    expect(defaultStorage()).toBe(local);
  });

  it('falls back to memory when localStorage is blocked', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      removeItem: () => undefined,
      setItem: () => {
        throw new Error('blocked');
      },
    });
    const storage = defaultStorage();
    storage.setItem('a', '1');
    expect(storage.getItem('a')).toBe('1');
  });
});

describe('createTokenStore', () => {
  it('another tab writing the same key does not swap the token of this one', () => {
    const shared = memoryStorage();
    const here = createTokenStore(shared, 'k');
    const there = createTokenStore(shared, 'k');
    here.set('mine');
    there.set('theirs');
    expect(here.get()).toBe('mine');
    expect(createTokenStore(shared, 'k').get()).toBe('theirs');
    here.clear();
    expect(here.get()).toBeNull();
  });
});
