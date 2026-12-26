// the server serialises DB-sourced `DateTime` values (EF kind Unspecified) without a `Z`, and
// `new Date('2026-10-24T12:30:15')` would read that as LOCAL time. Server clocks are UTC, so a
// string with no offset is treated as UTC. (Inferred from EF behaviour, not verified against a
// live response; parsing defensively costs nothing when the suffix is present.)

const HAS_OFFSET = /(?:[zZ]|[+-]\d{2}(?::?\d{2})?)$/;
const DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/** Epoch ms for a server timestamp. Throws RangeError (never returns NaN) on unparseable input. */
export function parseServerTime(iso: string): number {
  const text = typeof iso === 'string' ? iso.trim() : '';
  const normalised = DATE_TIME.test(text) && !HAS_OFFSET.test(text) ? `${text}Z` : text;
  const ms = Date.parse(normalised);
  if (!text || Number.isNaN(ms)) {
    throw new RangeError(`Invalid server time: "${String(iso)}"`);
  }
  return ms;
}
