import { describe, expect, it } from 'vitest';
import { optServerTime } from '../wire-util';

describe('optServerTime', () => {
  it('maps .NET DateTime.MinValue (no zone) to absent', () => {
    expect(optServerTime('0001-01-01T00:00:00')).toBeUndefined();
  });

  it('maps MinValue with a Z or an offset, and fractional seconds, to absent', () => {
    expect(optServerTime('0001-01-01T00:00:00Z')).toBeUndefined();
    expect(optServerTime('0001-01-01T00:00:00.0000000')).toBeUndefined();
    expect(optServerTime('0001-01-01T00:00:00+00:00')).toBeUndefined();
  });

  it('anything before 2000-01-01Z is absent, 2000-01-01Z itself is a real time', () => {
    expect(optServerTime('1999-12-31T23:59:59Z')).toBeUndefined();
    expect(optServerTime('2000-01-01T00:00:00Z')).toBe(Date.UTC(2000, 0, 1));
  });

  it('a real date parses as UTC (a missing zone means UTC)', () => {
    expect(optServerTime('2026-10-25T10:00:01')).toBe(Date.UTC(2026, 9, 25, 10, 0, 1));
    expect(optServerTime('2026-10-25T10:00:01Z')).toBe(Date.UTC(2026, 9, 25, 10, 0, 1));
  });

  it('non-strings and garbage are absent', () => {
    expect(optServerTime(undefined)).toBeUndefined();
    expect(optServerTime(null)).toBeUndefined();
    expect(optServerTime(12)).toBeUndefined();
    expect(optServerTime('not a date')).toBeUndefined();
  });
});
