// Pure structural check of the stored JWT, run before any call that needs identity.
//
// Why: a token that is not a JWT, or has expired, can only produce a 401 round trip and, worse,
// leave the shell half way into a game with a confusing server message. A well-formed, unexpired token that belongs to another user still goes to the server
// and comes back `rejected`; this function does not (and cannot) judge that.
//
// The signature is never verified here (the client has no key). The token is never logged and never
// appears in a result or message.

export type TokenProblem = 'missing' | 'malformed' | 'expired';
export type TokenCheck = { ok: true } | { ok: false; reason: TokenProblem };

const OK: TokenCheck = { ok: true };
const fail = (reason: TokenProblem): TokenCheck => ({ ok: false, reason });

function decodePayload(part: string): Record<string, unknown> | undefined {
  if (!/^[A-Za-z0-9_-]+$/.test(part)) return undefined;
  try {
    const padded = part.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(padded + '='.repeat((4 - (padded.length % 4)) % 4));
    const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
    const parsed: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : undefined;
  } catch {
    return undefined;
  }
}

/** @param nowMs epoch ms on the backend clock (so server skew applies). */
export function checkToken(token: string | null, nowMs: number): TokenCheck {
  if (token === null) return fail('missing');
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some(p => p.length === 0)) return fail('malformed');
  const payload = decodePayload(parts[1]);
  if (!payload) return fail('malformed');
  const exp = payload.exp;
  if (typeof exp === 'number' && Number.isFinite(exp) && exp * 1000 <= nowMs) return fail('expired');
  return OK;
}
