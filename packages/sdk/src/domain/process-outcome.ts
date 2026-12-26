import { EntityStatus } from './enums.generated';
import type { Process } from './types';

export const FAILED_PROCESS_FALLBACK_MESSAGE = 'The action failed.';

export type ProcessOutcome =
  | { kind: 'ok'; status: EntityStatus }
  | { kind: 'failed'; message: string };

/**
 * A Failed process arrives inside an HTTP 200 with `status: Failed` and an `errMsg`
 *; it is data, not a transport error. Every backend and the UI
 * classify it the same way through this function.
 */
export function classifyProcess(p: Pick<Process, 'status' | 'errMsg'>): ProcessOutcome {
  if (p.status === EntityStatus.Failed) {
    const message = p.errMsg?.trim();
    return { kind: 'failed', message: message ? message : FAILED_PROCESS_FALLBACK_MESSAGE };
  }
  return { kind: 'ok', status: p.status };
}
