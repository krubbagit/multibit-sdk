/** Why a call failed. `kind` is what code should branch on; `message` is for people. */
export type BackendErrorKind =
  | 'auth' // 401/403, or an auth-required call with no token
  | 'rejected' // the authority refused the request (the server: HTTP 400 with a message)
  | 'not-found'
  | 'unreachable' // the network call itself failed (API down, CORS, untrusted dev cert)
  | 'server' // 5xx, or a non-2xx whose body is not the expected envelope
  | 'invalid-response' // 2xx but a required `data` is missing
  | 'precondition'; // refused client-side before any request

export interface BackendErrorOptions {
  status?: number;
  code?: string;
}

/**
 * The one error type the SDK throws. A Failed process is NOT an error: it is returned as
 * data and classified by `classifyProcess` (the server sends it inside a 200).
 */
export class BackendError extends Error {
  readonly kind: BackendErrorKind;
  readonly status?: number;
  readonly code?: string;

  constructor(kind: BackendErrorKind, message: string, options: BackendErrorOptions = {}) {
    super(message);
    this.name = 'BackendError';
    this.kind = kind;
    this.status = options.status;
    this.code = options.code;
  }
}
