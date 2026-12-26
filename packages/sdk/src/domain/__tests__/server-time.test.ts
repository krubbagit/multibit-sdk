import { describe, it, expect } from 'vitest';
import { parseServerTime } from '../server-time';

const INSTANT = Date.UTC(2026, 9, 24, 12, 30, 15, 0);

describe('parseServerTime', () => {
  it('parses a Z-suffixed string', () => {
    expect(parseServerTime('2026-10-24T12:30:15Z')).toBe(INSTANT);
  });

  it('parses an explicit +00:00 offset to the same instant', () => {
    expect(parseServerTime('2026-10-24T12:30:15+00:00')).toBe(INSTANT);
  });

  it('honours a non-zero offset', () => {
    expect(parseServerTime('2026-10-24T14:30:15+02:00')).toBe(INSTANT);
  });

  it('treats a string with no offset as UTC, never local time', () => {
    expect(parseServerTime('2026-10-24T12:30:15')).toBe(INSTANT);
  });

  it('keeps fractional seconds on an offset-less string', () => {
    expect(parseServerTime('2026-10-24T12:30:15.250')).toBe(INSTANT + 250);
  });

  it('throws a RangeError on garbage instead of returning NaN', () => {
    expect(() => parseServerTime('not a date')).toThrow(RangeError);
    expect(() => parseServerTime('')).toThrow(RangeError);
  });
});
