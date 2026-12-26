import { describe, expect, it } from 'vitest';
import { createRemoteClock } from '../clock';

describe('remote clock', () => {
  it('starts with no skew', () => {
    const clock = createRemoteClock(() => 1_000);
    expect(clock.now()).toBe(1_000);
  });

  it('applies the skew observed from a server timestamp', () => {
    let local = 1_000;
    const clock = createRemoteClock(() => local);
    clock.observe(6_000); // server is 5s ahead
    expect(clock.now()).toBe(6_000);
    local = 1_500;
    expect(clock.now()).toBe(6_500);
  });

  it('ignores observe(undefined) and non-finite values', () => {
    const clock = createRemoteClock(() => 1_000);
    clock.observe(4_000);
    clock.observe(undefined);
    clock.observe(Number.NaN);
    expect(clock.now()).toBe(4_000);
  });

  it('replaces the skew on a later observe', () => {
    const clock = createRemoteClock(() => 1_000);
    clock.observe(4_000);
    clock.observe(500);
    expect(clock.now()).toBe(500);
  });

  it('defaults to Date.now', () => {
    const before = Date.now();
    const t = createRemoteClock().now();
    expect(t).toBeGreaterThanOrEqual(before);
    expect(t).toBeLessThanOrEqual(Date.now());
  });
});
