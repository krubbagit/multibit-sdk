// One call at a time: the next is sent when the answer to the last one has been applied, so answers can never be
// applied out of order. It knows no game rules; a command brings those.

import type { Reason } from './save';

/** A call that may go ahead: what to send, and what to make of the answer. */
export interface Step<R, A = unknown> {
  /** The state (that of the command) as it is expected to be after the call, or itself when that is not known. Pure. */
  predict?(at: any): any;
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
  /** Where the player says they walk to: see `walks`. */
  readonly to?: string;
  /** Checks the call against a state. Pure: it can be asked more than once, and only what it gives at its turn is sent. */
  plan(at: S): Step<R> | N;
  /**
   * Told once, when it is decided how the call ends: before the next `publish`, and before its caller hears of it.
   * `isShown` when a `fold` had its prediction in it.
   */
  over?(result: R | Reason | undefined, isShown: boolean, error?: unknown): void;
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

interface Entry<S> {
  readonly command: Command<S, any, Reason>;
  /** Does the call. Gives what tells its caller, and never throws. */
  readonly turn: () => Promise<() => void>;
  isShown: boolean;
  /** Decided before its turn: it is not sent. */
  refused?: Reason;
}

const NOT_SENT: Reason = { code: 'not_sent', message: 'This was not sent, because a call before it did not get through.' };

export class CommandQueue<S> {
  /** In order; the first is the one on its way. */
  private readonly entries: Entry<S>[] = [];
  private isCut = false;

  constructor(private readonly host: QueueHost<S>) {}

  /** Calls that are not over, the one on its way included. */
  get size(): number {
    return this.entries.length;
  }

  /** The calls with a `to` that are not over, in order, without those that are refused already. */
  get walks(): readonly Command<S, any, Reason>[] {
    return this.entries.filter(e => e.command.to !== undefined && !e.refused).map(e => e.command);
  }

  holds(lock: string): boolean {
    return this.entries.some(e => e.command.lock === lock);
  }

  /** The state with what the calls that are not over are expected to do, or only those from an index on. */
  fold(at: S, from = 0): S {
    for (const entry of this.entries.slice(from)) {
      if (entry.refused) continue;
      const step = entry.command.plan(at);
      if ('code' in step) {
        // What was shown and is not any more has to be told now, not at its turn. Then it must not happen later either.
        if (entry.isShown) this.refuse(entry, step);
        continue;
      }
      const next: S = step.predict?.(at) ?? at;
      if (next !== at) entry.isShown = true;
      at = next;
    }
    return at;
  }

  /** For the call under way, when it cannot get through: those behind it are not sent. */
  giveUp(): void {
    this.isCut = true;
  }

  /** Runs the command at its turn, which is at once when nothing waits. */
  add<R, N extends Reason = never>(command: Command<S, R, N>): Promise<R | N> {
    return new Promise((resolve, reject) => {
      const entry: Entry<S> = {
        command,
        isShown: false,
        turn: async () => {
          try {
            const result = (entry.refused as N | undefined) ?? (await this.run(command, entry));
            if (!entry.refused) command.over?.(result, entry.isShown); // else it has been told
            return () => resolve(result);
          } catch (e) {
            if (!entry.refused) command.over?.(undefined, entry.isShown, e);
            return () => reject(e);
          }
        },
      };
      this.entries.push(entry);
      if (this.entries.length === 1) void this.drain();
    });
  }

  private refuse(entry: Entry<S>, reason: Reason): void {
    entry.refused = reason;
    entry.command.over?.(reason, entry.isShown);
  }

  private async drain(): Promise<void> {
    for (let entry = this.entries[0]; entry; entry = this.entries[0]) {
      const tell = await entry.turn();
      this.entries.shift();
      if (this.isCut) for (const next of this.entries) if (!next.refused) this.refuse(next, NOT_SENT);
      this.isCut = false;
      this.host.publish();
      tell();
    }
  }

  private async run<R, N extends Reason>(command: Command<S, R, N>, entry: Entry<S>): Promise<R | N> {
    const reading = this.host.refresh();
    if (reading) await reading; // only then: an idle queue sends in the same step as the call
    this.host.assertOpen();
    const step = (entry.refused as N | undefined) ?? command.plan(this.host.confirmed());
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
