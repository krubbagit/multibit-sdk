// One call at a time: the next is sent when the answer to the last one has been applied, so answers can never be
// applied out of order. It knows no game rules; a command brings those.

import type { Reason } from './save';

/** A call that may go ahead: what to send, and what to make of the answer. */
export interface Step<R, A = unknown> {
  send(): Promise<A>;
  apply(answer: A): R | Promise<R>;
  /** `send` threw: gives a result all the same, or throws what the caller gets. */
  failed?(error: unknown): Promise<R>;
}

/**
 * `S` is the state a command is checked against. `N` is `never` for one that is always sent.
 * Nothing in a command may wait for another call in the queue: that one waits for the command.
 */
export interface Command<S, R, N extends Reason = never> {
  /** The same thing must not be asked for twice at once: see `holds`. */
  readonly lock?: string;
  /** Checks the call against a state. Pure: it can be asked more than once, and only what it gives at its turn is sent. */
  plan(at: S): Step<R> | N;
}

export interface QueueHost<S> {
  /** Throws when nothing may be sent any more. */
  assertOpen(): void;
  /** Brings what is known up to date before a call is checked. Undefined when it is. */
  refresh(): Promise<void> | undefined;
  /** What the server has confirmed. */
  confirmed(): S;
  /** Called once for every call that is over, before its caller hears of it. */
  publish(): void;
}

interface Entry {
  readonly lock: string | undefined;
  /** Does the call. Gives what tells its caller, and never throws. */
  readonly turn: () => Promise<() => void>;
}

export class CommandQueue<S> {
  /** In order; the first is the one on its way. */
  private readonly entries: Entry[] = [];

  constructor(private readonly host: QueueHost<S>) {}

  /** Calls that are not over, the one on its way included. */
  get size(): number {
    return this.entries.length;
  }

  holds(lock: string): boolean {
    return this.entries.some(e => e.lock === lock);
  }

  /** Runs the command at its turn, which is at once when nothing waits. */
  add<R, N extends Reason = never>(command: Command<S, R, N>): Promise<R | N> {
    return new Promise((resolve, reject) => {
      const turn = async (): Promise<() => void> => {
        try {
          const result = await this.run(command);
          return () => resolve(result);
        } catch (e) {
          return () => reject(e);
        }
      };
      this.entries.push({ lock: command.lock, turn });
      if (this.entries.length === 1) void this.drain();
    });
  }

  private async drain(): Promise<void> {
    for (let entry = this.entries[0]; entry; entry = this.entries[0]) {
      const tell = await entry.turn();
      this.entries.shift();
      this.host.publish();
      tell();
    }
  }

  private async run<R, N extends Reason>(command: Command<S, R, N>): Promise<R | N> {
    const reading = this.host.refresh();
    if (reading) await reading; // only then: an idle queue sends in the same step as the call
    this.host.assertOpen();
    const step = command.plan(this.host.confirmed());
    if ('code' in step) return step;
    let answer: unknown;
    try {
      answer = await step.send();
    } catch (e) {
      if (step.failed) return step.failed(e);
      throw e;
    }
    return step.apply(answer);
  }
}
