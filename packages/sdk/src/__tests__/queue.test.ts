import { describe, expect, it } from 'vitest';
import { CommandQueue, type Command } from '../queue';
import { deferred, settle } from '../testing/deferred';

/** A save that is only a list of what was applied to it. */
function host() {
  const h = { log: [] as string[], confirmed: [] as string[], open: true, behind: undefined as Promise<void> | undefined };
  const queue = new CommandQueue<readonly string[]>({
    assertOpen: () => {
      if (!h.open) throw new Error('closed');
    },
    refresh: () => h.behind,
    confirmed: () => h.confirmed,
    publish: () => void h.log.push('publish'),
  });
  /** Sends `name`, waits for the answer the test gives, and applies it. */
  const command = (name: string, answer: Promise<unknown> = Promise.resolve()) => ({
    plan: () => ({
      send: () => (h.log.push(`send ${name}`), answer),
      apply: () => {
        h.log.push(`apply ${name}`);
        h.confirmed = [...h.confirmed, name];
        return name;
      },
    }),
  });
  return { ...h, h, queue, command };
}

describe('CommandQueue', () => {
  it('sends in the order of the calls, each after the one before is applied', async () => {
    const { h, queue, command } = host();
    const [a, b] = [deferred<void>(), deferred<void>()];
    const calls = [queue.add(command('a', a.promise)), queue.add(command('b', b.promise))];
    b.resolve();
    await settle();
    expect(h.log).toEqual(['send a']);
    a.resolve();
    expect(await Promise.all(calls)).toEqual(['a', 'b']);
    expect(h.log).toEqual(['send a', 'apply a', 'publish', 'send b', 'apply b', 'publish']);
  });

  it('sends in the same step as the call when nothing waits', async () => {
    const { h, queue, command } = host();
    const call = queue.add(command('a'));
    expect(h.log).toEqual(['send a']);
    await call;
  });

  it('a call that throws anywhere does not stop the next', async () => {
    const { queue, command } = host();
    const boom = (): never => {
      throw new Error('boom');
    };
    const ok = command('x').plan();
    const broken: Command<unknown, string>[] = [
      { plan: boom },
      { plan: () => ({ ...ok, send: boom }) },
      { plan: () => ({ ...ok, send: async () => boom() }) },
      { plan: () => ({ ...ok, apply: boom }) },
      { plan: () => ({ ...ok, send: async () => boom(), failed: boom }) },
    ];
    const outcomes = await Promise.allSettled([...broken, command('last')].map(c => queue.add(c)));
    expect(outcomes.map(o => (o.status === 'fulfilled' ? o.value : o.reason.message))).toEqual([...broken.map(() => 'boom'), 'last']);
  });

  it('plans at the turn, on what the calls before have left', async () => {
    const { h, queue, command } = host();
    const once = (name: string): Command<readonly string[], string, { code: string; message: string }> => ({
      plan: at => (at.includes(name) ? { code: 'done', message: '' } : command(name).plan()),
    });
    expect(await Promise.all([queue.add(once('a')), queue.add(once('a')), queue.add(once('b'))])).toEqual(['a', { code: 'done', message: '' }, 'b']);
    expect(h.log.filter(l => l.startsWith('send'))).toEqual(['send a', 'send b']);
  });

  it('a failed send can still give a result', async () => {
    const { queue, command } = host();
    const failed = async (e: unknown): Promise<string> => `made of ${String(e)}`;
    const send = (): Promise<never> => Promise.reject('nothing');
    expect(await queue.add({ plan: () => ({ ...command('a').plan(), send, failed }) })).toBe('made of nothing');
  });

  it('sends nothing any more once it is closed, also when that happens while it reads', async () => {
    const { h, queue, command } = host();
    const read = deferred<void>();
    h.behind = read.promise;
    const calls = Promise.allSettled([queue.add(command('a')), queue.add(command('b'))]);
    h.open = false;
    read.resolve();
    expect((await calls).map(c => c.status)).toEqual(['rejected', 'rejected']);
    expect(h.log).not.toContain('send a');
  });

  it('a call made while an answer is applied waits like any other', async () => {
    const { h, queue, command } = host();
    let inner: Promise<unknown> | undefined;
    const outer = command('a').plan();
    await queue.add({
      plan: () => ({
        ...outer,
        apply: () => {
          inner = queue.add(command('b'));
          return outer.apply();
        },
      }),
    });
    await inner;
    expect(h.log).toEqual(['send a', 'apply a', 'publish', 'send b', 'apply b', 'publish']);
  });

  it('knows how many wait, and holds a lock until its call is over', async () => {
    const { queue, command } = host();
    const answer = deferred<void>();
    const calls = [queue.add({ ...command('a', answer.promise), lock: 'x' }), queue.add(command('b'))];
    expect([queue.size, queue.holds('x'), queue.holds('y')]).toEqual([2, true, false]);
    answer.resolve();
    await calls[0];
    expect([queue.size, queue.holds('x')]).toEqual([1, false]);
    await calls[1];
    expect(queue.size).toBe(0);
  });
});
