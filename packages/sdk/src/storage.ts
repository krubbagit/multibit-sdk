import type { TokenStore } from './http';

/** The part of the browser's `localStorage` the SDK uses. Pass your own to keep a guest somewhere else. */
export interface StorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Keeps values for the life of the process: Node scripts, tests, and browsers that block storage. */
export function memoryStorage(): StorageAdapter {
  const values = new Map<string, string>();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => void values.set(key, value),
    removeItem: key => void values.delete(key),
  };
}

/** `localStorage` where it exists and works, else memory. */
export function defaultStorage(): StorageAdapter {
  try {
    // Reading the property alone throws in a sandboxed iframe, and a write throws when storage is blocked.
    const candidate = (globalThis as { localStorage?: StorageAdapter }).localStorage;
    if (candidate) {
      const probe = 'multibit:probe';
      candidate.setItem(probe, '1');
      candidate.removeItem(probe);
      return candidate;
    }
  } catch {
    // fall through
  }
  return memoryStorage();
}

/**
 * The player token, held in memory and mirrored to storage. Memory wins after the first read: the
 * token names the open save, so another tab that opens a different save must not redirect this one.
 */
export function createTokenStore(storage: StorageAdapter, key: string): TokenStore {
  let current: string | null | undefined;
  return {
    get: () => (current === undefined ? (current = storage.getItem(key)) : current),
    set(token) {
      current = token;
      storage.setItem(key, token);
    },
    clear() {
      current = null;
      storage.removeItem(key);
    },
  };
}
