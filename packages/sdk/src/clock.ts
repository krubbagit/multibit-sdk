import type { BackendClock } from './port';

/**
 * Server-skew-corrected clock. `now()` is the server's idea of "now" so progress timers agree
 * with what `updateProcesses` will settle. The request round trip is ignored. `nowFn` is injectable for tests.
 */
export function createRemoteClock(nowFn: () => number = Date.now): BackendClock {
  let skewMs = 0;
  return {
    now: () => nowFn() + skewMs,
    observe(serverNowMs) {
      if (typeof serverNowMs !== 'number' || !Number.isFinite(serverNowMs)) return;
      skewMs = serverNowMs - nowFn();
    },
  };
}
