// Player identity. A guest is an account the server makes with no email; its GUID is the only way back
// in, so it is kept in storage beside the token. A guest who proves an email address (a 6-digit code
// sent to it) becomes an email account with the same saves, and can then sign in from any browser.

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
  /**
   * Emails a 6-digit code to this address. Draw your own form: one field for the address, then one for the code.
   * Resolves the same way whether or not anyone has the address. Throws `rejected` with code `invalidEmail`
   * for something that is not an address, and with status 429 when asked too often.
   */
  requestEmailCode(email: string): Promise<void>;
  /**
   * Exchanges the emailed code. True: this browser is now signed in with that address. If nobody had the
   * address, it now belongs to the guest who asked, saves and all. If it already had an account, that account
   * is signed in and the guest is left behind. Either way, open the save again (`saves.latestOrNew()`).
   * False: the code is wrong or has expired (it lasts about 15 minutes and allows 5 tries).
   */
  signInWithCode(email: string, code: string): Promise<boolean>;
  /** The address this browser signed in with, or undefined for a guest or nobody. */
  email(): string | undefined;
  /** Forgets this browser's player. A guest's saves are lost with it; an email account can sign in again. */
  signOut(): void;
}

const INVALID_EMAIL_CODE = 'invalidEmailCode';

export function createPlayers(
  http: RemoteHttp,
  storage: StorageAdapter,
  guestKey: string,
  emailKey = `${guestKey}:email`,
): Players {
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
    storage.removeItem(emailKey); // a new guest is nobody's email account
    http.tokens.set(token);
  }

  const hasSession = (): boolean => checkToken(http.tokens.get(), Date.now()).ok;

  async function signInAgain(): Promise<boolean> {
    if (hasSession()) return true;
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
    // A session that began in the meantime is newer, and can be that of an open save.
    if (!hasSession()) http.tokens.set(token);
    return true;
  }

  let resuming: Promise<boolean> | undefined;
  /** One at a time: the token of a second one would come late and replace that of a save opened since. */
  const resume = (): Promise<boolean> =>
    (resuming ??= signInAgain().finally(() => {
      resuming = undefined;
    }));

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
    async requestEmailCode(email) {
      // The token goes along when there is one: it is what lets the server offer a guest a new address.
      await http.send<unknown>({ method: 'POST', path: '/Authentication/emailCode', body: { email }, auth: 'optional' });
    },
    async signInWithCode(email, code) {
      let token: unknown;
      try {
        token = await http.sendRequired<unknown>({
          method: 'POST',
          path: '/Authentication/emailCode/login',
          body: { email, code: code.trim() },
          auth: 'optional',
        });
      } catch (e) {
        if (e instanceof BackendError && e.code === INVALID_EMAIL_CODE) return false;
        throw e;
      }
      if (typeof token !== 'string' || !token) {
        throw new BackendError('invalid-response', 'The API did not return a session token.');
      }
      http.tokens.set(token);
      // The GUID no longer signs anyone in: the guest either became this account or was left behind.
      storage.removeItem(guestKey);
      storage.setItem(emailKey, email.trim().toLowerCase());
      return true;
    },
    email() {
      return hasSession() ? (storage.getItem(emailKey) ?? undefined) : undefined;
    },
    signOut() {
      http.tokens.clear();
      storage.removeItem(guestKey);
      storage.removeItem(emailKey);
    },
  };
}
