/** A promise the test settles by hand. */
export interface Deferred<T> {
  readonly promise: Promise<T>;
  resolve(value: T): void;
  reject(error: unknown): void;
}

export function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => ([resolve, reject] = [yes, no]));
  return { promise, resolve, reject };
}

/** Lets everything run that is not waiting for the test. */
export const settle = (): Promise<void> => new Promise(resolve => setTimeout(resolve, 0));

/** What `look` gives from now until the call has ended, sampled after every microtask, repeats left out. */
export async function shownDuring<T>(call: Promise<unknown>, look: () => T): Promise<T[]> {
  let running = true;
  const over = (): void => void (running = false);
  call.then(over, over);
  const seen = [look()];
  while (running) {
    await undefined;
    const now = look();
    if (JSON.stringify(now) !== JSON.stringify(seen[seen.length - 1])) seen.push(now);
  }
  return seen;
}
