// Guest identity. A guest is an account the server makes with no email; its GUID is the only way back
// in, so it is kept in storage beside the token.

import { BackendError } from './errors';
import type { RemoteHttp } from './http';
import type { StorageAdapter } from './storage';
import { checkToken } from './token-check';
import { isWire, optStr } from './wire-util';

const REGISTER_ANONYMOUS = 0; // RegisterMethod.Anonymous

export interface Players {
  /** Signs in as this browser's guest, making a new guest the first time. Safe to call on every page load. */
  guest(): Promise<void>;
  /** Signs in as the guest this browser already has. False when there is none; never makes one. */
  resume(): Promise<boolean>;
}

export function createPlayers(http: RemoteHttp, storage: StorageAdapter, guestKey: string): Players {
  async function register(): Promise<void> {
    // No email: the server mints the GUID itself. One sent from here would not be the login name.
    const raw = await http.sendRequired<unknown>({
      method: 'POST',
      path: '/Authentication/register',
      body: { registerMethod: REGISTER_ANONYMOUS },
      auth: 'optional',
    });
    const token = isWire(raw) ? optStr(raw.jwtToken) : undefined;
    const guid = isWire(raw) && isWire(raw.newUser) ? optStr(raw.newUser.anonGuid) : undefined;
    if (!token || !guid) throw new BackendError('invalid-response', 'The API did not return a guest account.');
    storage.setItem(guestKey, guid);
    http.tokens.set(token);
  }

  async function resume(): Promise<boolean> {
    if (checkToken(http.tokens.get(), Date.now()).ok) return true;
    http.tokens.clear();
    const guid = storage.getItem(guestKey);
    if (!guid) return false;
    let token: unknown;
    try {
      token = await http.sendRequired<unknown>({
        method: 'POST',
        path: '/Authentication/login',
        body: { email: guid, password: guid },
        auth: 'optional',
      });
    } catch (e) {
      // Only a verdict about the account ends it. A rate limit or an outage must not orphan a guest's saves.
      const refused = e instanceof BackendError && ['rejected', 'auth', 'not-found'].includes(e.kind) && e.status !== 429;
      if (!refused) throw e;
      storage.removeItem(guestKey);
      return false;
    }
    if (typeof token !== 'string' || !token) {
      throw new BackendError('invalid-response', 'The API did not return a session token.');
    }
    http.tokens.set(token);
    return true;
  }

  let signingIn: Promise<void> | undefined;
  return {
    resume,
    guest() {
      // Two calls at once (React runs effects twice in development) must not make two guests.
      signingIn ??= (async () => {
        if (!(await resume())) await register();
      })().finally(() => {
        signingIn = undefined;
      });
      return signingIn;
    },
  };
}
