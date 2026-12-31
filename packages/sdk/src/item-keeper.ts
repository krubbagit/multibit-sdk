// Keeps the data of the page with single items. As with the keeper of the save it is no action: it does not wait in the queue
// and the newest value wins. What the page set wins over what the server sends, until the server refuses it or the item is gone.

import type { Guid, Inventory } from './domain';
import type { BackendError } from './errors';
import { onPageHide } from './keeper';
import { isLive } from './rules/view';
import { frozen } from './wire-util';

/** What the server did not save, of what it was sent. */
export interface RefusedItems {
  readonly refused?: readonly { readonly inventoryGuid: Guid; readonly code: string }[];
}

export interface ItemKeeperHost {
  /** `isLast` for a request that has to outlive the page. The request must go out in the same step. */
  send(body: string, isLast: boolean): Promise<RefusedItems>;
  /** The value of an item is that of the server again. */
  dropped(): void;
}

export interface ItemKeeper {
  /** What the page set last; undefined when it set nothing. */
  get(guid: Guid): { readonly value: unknown } | undefined;
  set(guid: Guid, text: string): void;
  /** Rows of an answer. The value of an item that is used up is forgotten: another can come back with its id. */
  look(rows: readonly Inventory[]): void;
  /** Sends what is new and ends. Gives what to wait for before the save is read again, if there is anything. */
  close(): Promise<void> | undefined;
}

interface Entry {
  readonly guid: Guid;
  text: string;
  value: unknown;
  /** The text the server has. Undefined when that is not known. */
  done?: string;
  /** Texts on their way. */
  flying: string[];
  /** That of a request on its way that outlives the page. */
  last?: string;
  /** Two that differ were on their way at once, and the order in which the server got them is not known. */
  isOverlap?: boolean;
}

/** The server takes 50 items and 32,768 bytes, the list around them included. */
const MAX_ITEMS = 50;
const MAX_BYTES = 32_000;

const wire = ({ guid, text }: Entry): string => `{"inventoryGuid":${JSON.stringify(guid)},"clientData":${text}}`;

export function createItemKeeper(host: ItemKeeperHost): ItemKeeper {
  /** The one that was set or sent longest ago comes first, so none waits for good. */
  const entries = new Map<Guid, Entry>();
  let flying = 0;
  /** Failures one after another. */
  let fails = 0;
  /** When the last one was sent, or failed. */
  let atMs = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let isOver = false;
  /** Nothing is sent any more, not even the rest. What the page set is still given back. */
  let isDead = false;
  /** After closing: is told when there is nothing more to wait for. */
  let landed = (): void => undefined;

  const page = onPageHide(() => send(true));

  function end(): void {
    isOver = true;
    clearTimeout(timer);
    page.ignore();
  }

  /** On page hide, which comes as two events, not what the first of them sent. */
  const unsent = (isLast = false): Entry[] =>
    isDead ? [] : [...entries.values()].filter(({ text, done, last }) => text !== done && !(isLast && text === last));

  /** What fits in one request. */
  function batch(waiting: readonly Entry[]): Entry[] {
    let bytes = 0;
    const found: Entry[] = [];
    for (const entry of waiting) {
      bytes += new TextEncoder().encode(wire(entry)).length + 1;
      if (found.length === MAX_ITEMS || bytes > MAX_BYTES) break;
      found.push(entry);
    }
    return found;
  }

  function plan(isMore = false): void {
    clearTimeout(timer);
    if (isOver || flying > 0 || unsent().length === 0) return;
    const pause = isMore && fails === 0 ? 1000 : Math.min(60_000, 5000 * 2 ** fails);
    // Never more than the pause: the clock of the computer can be set back.
    timer = setTimeout(() => send(false), Math.min(pause, Math.max(0, atMs + pause - Date.now())));
    // A process that is done does not stay for a server that does not answer.
    if (fails > 0) (timer as { unref?: () => void }).unref?.();
  }

  function send(isLast: boolean): void {
    const waiting = unsent(isLast);
    const sent = batch(waiting).map(entry => ({ entry, text: entry.text }));
    if (sent.length === 0) return;
    clearTimeout(timer);
    const body = `{"items":[${sent.map(({ entry }) => wire(entry)).join()}]}`;
    for (const { entry, text } of sent) {
      entry.done = undefined; // until the answer the server can have this or what was there before
      entry.isOverlap ||= entry.flying.some(other => other !== text);
      entry.flying.push(text);
      if (isLast) entry.last = text;
      entries.delete(entry.guid);
      entries.set(entry.guid, entry);
    }
    flying++;
    atMs = Date.now();
    const isMore = waiting.length > sent.length;

    const failed = (): void => {
      fails++;
      atMs = Date.now();
    };
    const drop = ({ entry, text }: (typeof sent)[number]): void => {
      if (entry.text !== text || entries.get(entry.guid) !== entry) return; // there is a newer value, or none
      entries.delete(entry.guid);
      host.dropped();
    };
    const saved = ({ refused = [] }: RefusedItems): void => {
      const codes = new Map(refused.map(r => [r.inventoryGuid, r.code]));
      fails = 0;
      for (const one of sent) {
        const code = codes.get(one.entry.guid);
        if (code === undefined) one.entry.done = one.entry.isOverlap ? undefined : one.text;
        else if (code !== 'client_data_not_saved') drop(one);
        else if (fails === 0) failed(); // the item is busy
      }
    };
    const refused = ({ status, code }: BackendError): void => {
      if (status === 404 || status === 405 || code === 'save_not_found') {
        isDead = true;
        end();
      } else if (status === 400) sent.forEach(drop);
      else failed();
    };

    void host.send(body, isLast).then(saved, refused).then(() => {
      for (const { entry, text } of sent) {
        entry.flying.splice(entry.flying.indexOf(text), 1);
        if (isLast) entry.last = undefined;
        if (entry.flying.length === 0) entry.isOverlap = false;
      }
      if (--flying > 0) return;
      if (!isOver) return plan(isMore);
      if (fails === 0) send(true);
      if (flying === 0) landed();
    });
  }

  return {
    get: guid => entries.get(guid),

    set(guid, text) {
      const entry = entries.get(guid) ?? { guid, text, value: undefined, flying: [] };
      Object.assign(entry, { text, value: frozen(JSON.parse(text)) });
      entries.set(guid, entry); // also when it is not saved any more: `get` gives it
      if (isOver) return;
      page.listen();
      plan();
    },

    look(rows) {
      // A unique thing that moved is listed twice: with quantity 0 where it was, then where it is.
      for (const row of new Map(rows.map(r => [r.inventoryGuid, r])).values()) if (!isLive(row)) entries.delete(row.inventoryGuid);
    },

    close() {
      if (isOver) return undefined;
      fails = 0;
      send(true);
      end();
      if (flying === 0) return undefined;
      return new Promise(resolve => {
        const stop = (): void => {
          clearTimeout(limit);
          isDead = true; // the save may be open again by now, with newer values
          resolve();
        };
        const limit = setTimeout(stop, 3000); // the player waits for this
        landed = stop;
      });
    },
  };
}
