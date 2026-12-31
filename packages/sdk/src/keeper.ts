// Keeps the position of the player and the data of the page with the save. It is no action: it does not wait in the queue, the
// newest value wins, and nobody is told when it does not work. Only an answer of the server makes a value saved.

import { BackendError } from './errors';

type PartName = 'position' | 'clientData';

/** What the server says it saved, of what it was sent. */
export type SavedParts = { readonly [name in `${PartName}Saved`]?: boolean };

export interface KeeperHost {
  /** Sends the parts in one request. `isLast` for one that has to outlive the page. The request must go out in the same step. */
  send(body: string, isLast: boolean): Promise<SavedParts>;
  /** The node of the place where the server has the player. */
  place(): number | undefined;
  /** No call is waiting for an answer. */
  isIdle(): boolean;
  /** The player is not where the server was last known to have them: another tab moved them. */
  moved(): void;
}

export interface Keeper {
  /** What the page set last, or what was loaded. A new object each time. */
  get(name: PartName): unknown;
  /** `node` is that of the place it is about. */
  set(name: PartName, text: string, node?: number): void;
  /** Something happened in the save: the player may be at another place now. */
  look(): void;
  /** Sends what is new and ends. Gives what to wait for before the save is read again, if there is anything. */
  close(): Promise<void> | undefined;
}

/** Values are kept as text: what the page does with its object later does no harm, and texts are easy to compare. */
interface Part {
  readonly name: PartName;
  /** Codes of a refusal that is about this part alone. */
  readonly codes: RegExp;
  /** What the page set last. */
  text?: string;
  /** The node of the place it is about. */
  node?: number;
  /** What need not be sent (again): it is saved, or the server will not have it. Undefined when it is not known what the server has. */
  done?: string;
  /** The `node` of what was `done` last. */
  doneNode?: number;
  /** It is `done` only until something happens in the save: the player was not at its place. */
  isAway?: boolean;
}

/** Calls `send` when the page is hidden or left. Nothing is heard before `listen`. */
export function onPageHide(send: () => void): { listen(): void; ignore(): void } {
  /** Both events of a browser come here, one after the other. Which of them comes, and which first, is not the same everywhere. */
  const hide = ({ type }: Event): void => {
    if (type === 'pagehide' || document.visibilityState === 'hidden') send();
  };
  /** Adding a listener that is there already changes nothing. */
  const change = (how: 'addEventListener' | 'removeEventListener') => (): void => {
    if (typeof document === 'undefined') return;
    document[how]('visibilitychange', hide);
    window[how]('pagehide', hide);
  };
  return { listen: change('addEventListener'), ignore: change('removeEventListener') };
}

/** @param loaded the values as they were when the save was opened */
export function createKeeper(host: KeeperHost, loaded: { readonly [name in PartName]?: string } = {}): Keeper {
  const known: { readonly [name in PartName]: Part } = {
    position: { name: 'position', codes: /position/ },
    clientData: { name: 'clientData', codes: /client_data/ },
  };
  /** Those that can be sent. */
  let parts = Object.values(known);
  /** How many requests are on their way. */
  let flying = 0;
  /** Two that differ were on their way at once, and the order in which the server got them is not known. */
  let isOverlap = false;
  /** What was sent last. */
  let newest = '';
  /** Failures one after another. */
  let fails = 0;
  /** When the last one was sent, or failed. */
  let atMs = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isOver = false;
  /** What is on its way in a request that outlives the page. */
  let lastBody = '';
  /** After closing: is told when nothing is on its way any more. */
  let landed = (): void => undefined;

  const page = onPageHide(() => send(unsent(), true));

  function end(): void {
    isOver = true;
    clearTimeout(timer);
    page.ignore();
  }

  const isNew = ({ text, done }: Part): boolean => text !== done;
  /** For page hide, where the server decides about the place. */
  const unsent = (): Part[] => parts.filter(isNew);
  /** For a request that can wait: a position in a place that the player may not get to does. */
  const due = (): Part[] => parts.filter(part => isNew(part) && (part.node === undefined || part.node === host.place()));

  function plan(): void {
    clearTimeout(timer);
    const next = due();
    if (isOver || flying > 0 || next.length === 0) return;
    const isElsewhere = next.some(part => part.node !== part.doneNode);
    // 2 seconds after walking into another place, so that a reload does not find the player in the one before. Else 5, and
    // twice as long after each failure, up to a minute.
    const pause = isElsewhere && fails === 0 ? 2000 : Math.min(60_000, 5000 * 2 ** fails);
    // Never more than the pause: the clock of the computer can be set back.
    timer = setTimeout(() => send(due()), Math.min(pause, Math.max(0, atMs + pause - Date.now())));
    // A process that is done does not stay for a server that does not answer.
    if (fails > 0) (timer as { unref?: () => void }).unref?.();
  }

  function send(list: readonly Part[], isLast = false): void {
    const body = list.map(part => `"${part.name}":${part.text}`).join();
    if (!body || (isLast && body === lastBody)) return;
    if (isLast) lastBody = body;
    clearTimeout(timer);
    const sent = list.map(part => ({ ...part, part }));
    for (const part of list) part.done = undefined; // until the answer the server can have this or what was there before
    const wasIdle = host.isIdle();
    if (flying++ > 0 && body !== newest) isOverlap = true;
    newest = body;
    atMs = Date.now();
    /** Those to send at once: what the server refused was not about them. */
    let rest: readonly Part[] = [];

    const settle = ({ part, text, node }: (typeof sent)[number], isAway = false): void => {
      part.done = text;
      part.doneNode = node;
      part.isAway = isAway;
    };

    const saved = (answer: SavedParts): void => {
      fails = 0;
      if (isOverlap) return;
      for (const one of sent) {
        const isAway = !answer[`${one.name}Saved`];
        if (isAway && !(wasIdle && host.isIdle())) continue; // the server did not have the player there yet
        settle(one, isAway);
        if (isAway && one.node === host.place()) host.moved();
      }
    };

    const failed = ({ status, code = '' }: BackendError): void => {
      if (status === 404 || status === 405 || code === 'save_not_found') {
        parts = [];
        end();
      } else if (status !== 400 || code === 'position_not_saved') {
        fails++;
        atMs = Date.now();
      } else {
        fails = 0;
        const named = sent.filter(({ codes }) => codes.test(code));
        for (const one of named.length > 0 ? named : sent) settle(one);
        rest = list.filter(part => part.done === undefined);
      }
    };

    void host.send(`{${body}}`, isLast).then(saved, failed).then(() => {
      if (isLast && body === lastBody) lastBody = '';
      if (--flying > 0) return;
      isOverlap = false;
      if (isOver) return landed();
      send(rest);
      plan();
    });
  }

  return {
    get(name) {
      const text = known[name].text ?? loaded[name];
      return text && JSON.parse(text);
    },

    // The first value is always sent, also when it was loaded: with that the browser has asked whether it may, which page
    // hide cannot wait for.
    set(name, text, node) {
      Object.assign(known[name], { text, node }); // also when it is not saved any more: `get` gives it
      if (isOver) return;
      page.listen();
      plan();
    },

    look() {
      for (const part of parts) if (part.isAway) part.done = undefined;
      plan();
    },

    close() {
      send(unsent(), true);
      end();
      if (flying === 0) return undefined;
      return new Promise(resolve => {
        const limit = setTimeout(() => (landed = resolve)(), 3000); // the player waits for this
        landed = () => {
          landed = () => resolve(clearTimeout(limit));
          send(unsent(), true); // after an overlap, or a refusal that was about the other part
          if (flying === 0) landed();
        };
      });
    },
  };
}

/** An array or an object is a level, the outermost too. */
const isDeeper = (value: unknown, levels: number): boolean =>
  typeof value === 'object' && value !== null && (levels === 0 || Object.values(value).some(v => isDeeper(v, levels - 1)));

/**
 * The data as JSON, or throws when it is over the limits of the server: for a save 16 KB in UTF-8 and 32 levels. `NaN` would come
 * back as null, which no default of the page replaces, so it is a mistake too. The server refuses half a character, as a
 * cut in the middle of an emoji leaves one.
 */
export function clientText(data: unknown, kb = 16, levels = 32): string {
  try {
    const text = JSON.stringify(data, (_, value: unknown) => {
      if (typeof value === 'number' && !isFinite(value)) throw value;
      return value;
    });
    // JSON writes such a half as `\ud83d`; the text `\ud83d` itself has two backslashes there.
    if (text.replace(/\\\\/g, '').includes('\\ud')) throw text;
    if (new TextEncoder().encode(text).length <= kb * 1024 && !isDeeper(JSON.parse(text), levels)) return text;
  } catch {
    // said below
  }
  throw new BackendError('precondition', `Client data must be JSON of up to ${kb} KB and ${levels} levels, without NaN or half a character.`);
}
