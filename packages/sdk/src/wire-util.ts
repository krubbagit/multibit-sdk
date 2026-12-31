// Defensive readers shared by the wire mappers. Nulls are omitted on the wire, so every field is
// read as possibly absent and a wrong-typed value falls back instead of throwing.

import { parseServerTime } from './domain';
import { BackendError } from './errors';

export type Wire = Record<string, unknown>;

export function isWire(value: unknown): value is Wire {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export const num = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;
export const optNum = (v: unknown): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) ? v : undefined;
export const optStr = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);
export const optBool = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined);
export const bool = (v: unknown): boolean => v === true;
export const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);

/**
 * Earliest server timestamp treated as real. The API's `DateTime` fields are non-nullable, so an
 * unset one arrives as .NET `DateTime.MinValue` ("0001-01-01T00:00:00"); anything before this is
 * "not set", never a time (a timer started in year 1 looks 2000 years old).
 */
const EARLIEST_REAL_SERVER_MS = Date.UTC(2000, 0, 1);

/** Epoch ms for a server timestamp; `undefined` when absent, unparseable, or an unset .NET DateTime. */
export function optServerTime(v: unknown): number | undefined {
  if (typeof v !== 'string') return undefined;
  let ms: number;
  try {
    ms = parseServerTime(v);
  } catch {
    return undefined; // a bad timestamp must not fail an otherwise valid response
  }
  return ms < EARLIEST_REAL_SERVER_MS ? undefined : ms;
}

/** The same value, which nobody can change any more: it is shared between reads. */
export function frozen<T>(value: T): T {
  if (typeof value === 'object' && value !== null) Object.values(Object.freeze(value)).forEach(frozen);
  return value;
}

/** Drops keys whose value is `undefined`, so absent wire fields stay absent in the domain object. */
export function compact<T extends object>(obj: T): T {
  for (const key of Object.keys(obj) as (keyof T)[]) {
    if (obj[key] === undefined) delete obj[key];
  }
  return obj;
}

export function requireWire(value: unknown, what: string): Wire {
  if (!isWire(value)) throw new BackendError('invalid-response', `The API returned an invalid ${what}.`);
  return value;
}

export function requireNumber(w: Wire, field: string, what: string): number {
  const v = w[field];
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    throw new BackendError('invalid-response', `The API returned an invalid ${what} (missing ${field}).`);
  }
  return v;
}
