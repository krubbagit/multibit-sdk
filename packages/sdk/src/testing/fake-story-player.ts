// Stands for `<mb-timeline-player>`: the test says what the player does, and it fires the events in the order of the real one.

export interface FakePlayer extends HTMLElement {
  sequence: any;
  meta: any;
  actionCatalog: unknown;
  nodeCatalog: unknown;
  /** What is on the screen. A story that ends clears it, save one that went on by itself and was told so. */
  readonly picture: 'none' | 'playing' | 'cards' | 'last' | 'cleared';
  /** The first picture is up. */
  start(): void;
  /** Plays on to a choice. */
  cards(): void;
  pick(layerIndex: number, actionIndex: number): void;
  /** It ends on an action that goes on by itself. */
  goOn(layerIndex: number, actionIndex: number): void;
  /** Nobody answered `goOn` for 15 seconds. */
  giveUp(): void;
  end(): void;
  /** The skip button. With a choice ahead it goes there and no further. */
  skip(ahead?: 'choice'): void;
  break(message: string): void;
}

/** Defines the element in the document of the test. `log` gets what happens to each, by its resource id. */
export function defineFakePlayer(log: (line: string) => void): void {
  class Player extends HTMLElement implements FakePlayer {
    sequence: any;
    meta: any;
    actionCatalog: unknown;
    nodeCatalog: unknown;
    picture: FakePlayer['picture'] = 'none';
    private isBusy = false;
    private isGone = false;
    private answer?: (ok: boolean) => void;

    connectedCallback(): void {
      // The real one would fetch the story by itself then.
      if (!this.sequence || !this.meta) throw new Error('connected without a story');
      this.note('mount');
    }

    disconnectedCallback(): void {
      this.isGone = true;
      this.note('remove');
    }

    start(): void {
      this.picture = 'playing';
      this.fire('mb-start');
    }

    cards(): void {
      this.picture = 'cards';
    }

    pick(layerIndex: number, actionIndex: number): void {
      if (this.picture !== 'cards' || this.isBusy) throw new Error('no card to click');
      this.isBusy = true;
      const action = this.sequence.layers[layerIndex].actions[actionIndex];
      void this.ask('mb-choose', { action, layerIndex, actionIndex }).then(ok => {
        this.isBusy = false;
        if (!ok || this.isGone) return;
        if (action.kind) this.complete();
        else this.picture = 'playing';
      });
    }

    private ask(type: string, detail: object): Promise<boolean> {
      return new Promise(resolve => {
        const event = new CustomEvent(type, { detail: { ...detail, complete: resolve }, cancelable: true, bubbles: true, composed: true });
        this.dispatchEvent(event);
        if (!event.defaultPrevented) resolve(true);
      });
    }

    goOn(layerIndex: number, actionIndex: number): void {
      const action = this.sequence.layers[layerIndex].actions[actionIndex];
      this.picture = 'last';
      this.answer = ok => {
        this.answer = undefined;
        if (!this.isGone) this.complete(ok);
      };
      const event = new CustomEvent('mb-auto-continue', {
        detail: { action, layerIndex, actionIndex, complete: (ok: boolean) => this.answer?.(ok) },
        cancelable: true,
        bubbles: true,
        composed: true,
      });
      this.dispatchEvent(event);
      if (!event.defaultPrevented) this.answer?.(false);
    }

    giveUp(): void {
      this.answer?.(false);
    }

    end(): void {
      this.complete();
    }

    skip(ahead?: 'choice'): void {
      if (ahead) this.cards();
      else this.complete();
      this.fire('mb-skip');
    }

    break(message: string): void {
      this.fire('mb-error', { message });
    }

    private complete(holds = false): void {
      if (!holds) this.picture = 'cleared';
      this.fire('mb-complete');
    }

    private fire(type: string, detail?: unknown): void {
      if (this.isGone) throw new Error(`${type} after it was removed`);
      this.note(type.slice(3));
      this.dispatchEvent(new CustomEvent(type, { detail, bubbles: true, composed: true }));
    }

    private note(what: string): void {
      log(`${what} ${this.getAttribute('resource-id')}`);
    }
  }
  customElements.define('mb-timeline-player', Player);
}
