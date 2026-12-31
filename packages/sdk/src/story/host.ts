// Plays a story and what its choices lead to. The element draws; this asks the save, and decides what is on the stage.
import type { GameContract } from '../contract/types';
import type { StoryDoc } from '../domain';
import type { Placement } from '../placement';
import type { ActionResult, Change, NextStory, Place, Reason, Save, Story, StoryPick } from '../save';
import { storyHasChoices, storyHasContent, storyLoops } from '../story-doc';

export interface StoryOptions {
  /** The stories fill it, so give it a size. With `pointer-events: none` it lets taps through where a story does not stop them. */
  readonly mount: HTMLElement;
  /** From 0 to 1, for all sound of the stories. Default: 1. */
  readonly volume?: number;
  /** Shows the skip button, or hides it. Default: as the designer set it for each story. */
  readonly showSkip?: boolean;
  /** Closes the story. Its choices so far stand; nothing else is recorded, so an open story stays in `save.openStories()`. */
  readonly signal?: AbortSignal;
  /**
   * Is told when a choice did not get through and the player can make it again: the save is busy (`SaveBusy`), or no proper answer
   * came (`unconfirmed`, `unreachable`, `server`, `invalid-response`). The cards are there again, so tell the player why, and
   * abort `signal` when the page wants to go on without the story: a player cannot skip a choice. After any other failure, such
   * as `auth` or something that was deleted, trying again is of no use: the story ends with that `error`, and this is not called.
   */
  readonly onChoiceFailed?: (reason: Reason, story: Story<any>) => void;
}

export interface StoryOutcome<C extends GameContract> {
  /**
   * `complete`: played to its end. `skip`: the player ended the last story with the skip button. `aborted`: closed by
   * `signal`, or because its `mount` left the page: see `reason`. `error`: see `error`; the game goes on without the story.
   */
  readonly ended: 'complete' | 'skip' | 'aborted' | 'error';
  /** The stories that were shown: the first one, and each one it led to. */
  readonly played: readonly Story<C>[];
  /** With `aborted`, when it was not `signal`: `mount_removed`, as the `mount` or what is in it was taken off the page. */
  readonly reason?: Reason;
  /**
   * What the stories gave as they began, what their choices gave, and what the trip cost and gave, in order. It is in the inventory
   * already. A story that the player got is in here too, as a thing, also the next one that was played: to show a list, leave out
   * those whose `key` is in `contract.stories`.
   */
  readonly changes: readonly Change<C>[];
  /** Something was given of which the server could not tell what. Draw from `save`. */
  readonly changesUnknown?: true;
  /**
   * Choices that gave nothing, or led nowhere, as the game had no open story to finish: the player finished it before, or it plays
   * on every visit and was never given to them. That is a rule of the game, and no error.
   */
  readonly ungranted?: readonly { readonly story: Story<C>; readonly pick: StoryPick }[];
  /** Set when a choice led to another place. The player is there, unless there is a `reason`. */
  readonly travel?: {
    readonly place: Place<C>;
    /** Where to put the player: see `save.arrivalSpot`. */
    readonly spot?: Placement;
    /** False when it is not known what stands there: see `save.placeRead`. */
    readonly placeRead: boolean;
    /** Stories that the player got with the trip. Play them next, with those that play on arrival: see `save.stories()`. */
    readonly stories: readonly Story<C>[];
    /** Why the trip did not happen. `aborted`: the story was closed before it; `save.travelTo(place)` still makes it. */
    readonly reason?: Reason;
  };
  /**
   * The code is that of a failed call to the game, or `story_playing` (one plays in this `mount` already), `no_browser`,
   * `player_not_loaded`, `story_not_supported` (made for another player), `story_not_started` or `story_failed`.
   */
  readonly error?: Reason;
}

/** What differs between the builds, and in tests. */
export interface PlayerSource {
  /** Loads the file that defines the element. */
  load(): Promise<unknown>;
  create?(): HTMLElement;
}

/** `detail` of the element's `mb-choose` and `mb-auto-continue`. */
interface Choice {
  readonly action: { readonly kind?: number | null; readonly resourceLvlId?: number; readonly locationNodeId?: number };
  readonly layerIndex: number;
  readonly actionIndex: number;
  complete(ok: boolean): void;
}

/** One story on the stage. */
interface Scene<C extends GameContract> {
  readonly story: Story<C>;
  readonly el: HTMLElement;
  /** Its first picture is there, or it is over. */
  readonly started: Promise<void>;
  readonly over: Promise<void>;
  end(): void;
  isOver: boolean;
  /** To be recorded as seen when it is over. */
  readonly records: boolean;
  skipped?: boolean;
  /** The last choice, until the save has answered and the next story is on the stage. */
  choosing?: Promise<void>;
  next?: Scene<C>;
}

const TAG = 'mb-timeline-player';
const KINDS = ['award', 'nextStory', 'travel'] as const;
/** How many stories can follow each other by themselves, without anything from the player: as in the built-in client. */
const MAX_CHAIN = 12;
/** How long a story stays when the next one is slow to load. Then the next one shows how far it is. */
const HAND_OVER_MS = 5_000;
/** A story that has not begun by then never will. */
const START_MS = 60_000;
/** How often to look whether the page took the story away. An observer would miss it when `mount` is in a shadow tree. */
const LOOK_MS = 500;
/** Failures of a choice that can pass. After any other the same choice fails again. */
const PASSING: readonly string[] = ['SaveBusy', 'unconfirmed', 'unreachable', 'server', 'invalid-response'];

const busy = new WeakSet<HTMLElement>();

export function storyPlayer(source: PlayerSource) {
  return async <C extends GameContract>(save: Save<C>, story: Story<C>, options: StoryOptions): Promise<StoryOutcome<C>> => {
    const { mount, signal } = options;
    const no = (code: string, message: string): StoryOutcome<C> => ({ ended: 'error', played: [], changes: [], error: { code, message } });
    if (signal?.aborted) return { ended: 'aborted', played: [], changes: [] };
    if (typeof customElements === 'undefined') return no('no_browser', 'A story can only be shown in a browser.');
    if (busy.has(mount)) return no('story_playing', 'A story is playing here already.');
    busy.add(mount);
    const show = new Show(save, options, source);
    try {
      return await show.run(story);
    } finally {
      show.close();
      busy.delete(mount);
    }
  };
}

class Show<C extends GameContract> {
  private readonly stage: HTMLElement;
  private readonly scenes: Scene<C>[] = [];
  private readonly played: Story<C>[] = [];
  private readonly changes: Change<C>[] = [];
  private changesUnknown = false;
  private travelTo: Place<C> | undefined;
  private readonly ungranted: { story: Story<C>; pick: StoryPick }[] = [];
  private error: Reason | undefined;
  private aborted = false;
  private reason: Reason | undefined;
  private looking: ReturnType<typeof setTimeout> | undefined;
  /** A page can put `mount` in place after the call. */
  private wasThere = false;
  /** Stories in a row that went on by themselves. */
  private chain = 0;
  private readonly stopped = signalled();

  constructor(
    private readonly save: Save<C>,
    private readonly options: StoryOptions,
    private readonly source: PlayerSource,
  ) {
    const { mount, signal } = options;
    this.stage = mount.ownerDocument.createElement('div');
    this.stage.style.cssText = 'position:relative;width:100%;height:100%';
    this.stage.addEventListener('pointerdown', this.onInput);
    mount.ownerDocument.addEventListener('keydown', this.onInput);
    signal?.addEventListener('abort', this.onAbort);
    mount.append(this.stage);
    this.look();
  }

  close(): void {
    this.unwatch();
    this.stage.remove();
    this.options.mount.ownerDocument.removeEventListener('keydown', this.onInput);
  }

  /** From here on the page cannot close the story any more. */
  private unwatch(): void {
    clearTimeout(this.looking);
    this.options.signal?.removeEventListener('abort', this.onAbort);
  }

  /** The element says nothing when it is taken off the page, and would never end. */
  private look(): void {
    const isThere = this.stage.isConnected && this.scenes.every(s => s.isOver || s.el.isConnected);
    if (this.wasThere && !isThere) {
      this.reason = { code: 'mount_removed', message: 'The place where the story played was taken off the page.' };
      return this.onAbort();
    }
    this.wasThere ||= isThere;
    this.looking = setTimeout(() => this.look(), LOOK_MS);
  }

  private readonly onInput = (): void => void (this.chain = 0);

  private readonly onAbort = (): void => {
    this.aborted = true;
    this.stop();
  };

  private fail(reason: Reason): void {
    this.error ??= reason;
    this.stop();
  }

  private stop(): void {
    clearTimeout(this.looking);
    this.stage.remove();
    this.stopped.set();
    for (const scene of this.scenes) scene.end();
  }

  private get isStopped(): boolean {
    return this.aborted || !!this.error;
  }

  async run(first: Story<C>): Promise<StoryOutcome<C>> {
    await this.loadPlayer();
    let ended: StoryOutcome<C>['ended'] = 'complete';
    let scene = await this.open(first);
    while (scene && !this.isStopped) {
      await scene.over;
      // The element gives up on an answer sooner than the save does.
      await scene.choosing;
      if (this.isStopped) break;
      scene.el.remove();
      ended = scene.skipped ? 'skip' : 'complete';
      if (!scene.next) {
        this.unwatch(); // it is played, so this is no longer about the story
        if (scene.records) await this.markSeen(scene.story);
      }
      scene = scene.next;
    }
    if (this.isStopped) ended = this.error ? 'error' : 'aborted';
    this.close();
    const { played, changes, error, ungranted } = this;
    const reason = ended === 'aborted' && this.reason;
    const travel = this.travelTo && (await this.travel(this.travelTo));
    return {
      ended,
      played,
      changes,
      ...(reason ? { reason } : {}),
      ...(this.changesUnknown ? { changesUnknown: true } : {}),
      ...(ungranted.length ? { ungranted } : {}),
      ...(travel ? { travel } : {}),
      ...(error ? { error } : {}),
    };
  }

  private async loadPlayer(): Promise<void> {
    if (customElements.get(TAG)) return;
    try {
      await Promise.race([this.source.load(), this.stopped.promise]);
    } catch (e) {
      // The page can have defined it meanwhile, and then the file could not.
      if (!customElements.get(TAG)) this.fail({ code: 'player_not_loaded', message: `The story player could not be loaded: ${reasonOf(e).message}` });
    }
  }

  /** Reads a story, begins it and puts it on the stage. Undefined when there is nothing to show, or everything stopped. */
  private async open(story: Story<C> & Partial<NextStory<C>>, isNext = false): Promise<Scene<C> | undefined> {
    if (this.isStopped) return undefined;
    let read: StoryDoc | undefined | void;
    try {
      read = await Promise.race([this.save.storyDocument(story), this.stopped.promise]);
    } catch (e) {
      this.fail(reasonOf(e));
    }
    if (this.isStopped) return undefined;
    const doc = read?.doc as { v?: unknown } | undefined;
    if (!read || ((doc?.v === 1 || story.empty) && !storyHasContent(doc))) {
      await this.markSeen(story);
      return undefined;
    }
    if (doc?.v !== 1) {
      this.fail({ code: 'story_not_supported', message: `"${story.name}" was not made for this story player.` });
      return undefined;
    }
    await this.call(() => this.save.beginStory(story));
    if (this.isStopped) return undefined;
    try {
      return this.show(story, read, isNext);
    } catch (e) {
      this.fail({ code: 'story_failed', message: reasonOf(e).message });
      return undefined;
    }
  }

  private show(story: Story<C>, { doc, meta }: StoryDoc, hidden: boolean): Scene<C> {
    const { volume, showSkip } = this.options;
    const { apiBase, screen, actionCatalog, nodeCatalog } = this.save.storyHost();
    const el = this.source.create?.() ?? this.stage.ownerDocument.createElement(TAG);
    el.style.cssText = `position:absolute;inset:0;${hidden ? 'visibility:hidden' : ''}`;
    el.setAttribute('resource-id', String(story.resourceId));
    el.setAttribute('api-base', apiBase);
    if (screen) {
      el.setAttribute('screen-width', String(screen.width));
      el.setAttribute('screen-height', String(screen.height));
    }
    if (volume !== undefined) el.setAttribute('volume', String(volume));
    if (showSkip !== undefined) el.setAttribute('show-skip', String(showSkip));
    const sequence = structuredClone(doc) as Record<string, unknown>; // the player keeps what it is given
    sequence.layers ??= [];
    sequence.audioTracks ??= [];
    sequence.assets ??= {};
    Object.assign(el, { sequence, meta: { ...meta }, actionCatalog: actionCatalog(), nodeCatalog: nodeCatalog() });

    const started = signalled();
    const over = signalled();
    const late = setTimeout(() => this.fail({ code: 'story_not_started', message: `"${story.name}" did not start.` }), START_MS);
    started.promise.then(() => clearTimeout(late));
    // One that repeats need not end, so for it "was begun" is all there is to record. The server finishes one with choices.
    // Also for one that the player was not given: `beginStory` can have recorded it, and else the save asks nothing.
    const isRecorded = !storyHasChoices(doc);
    const loops = storyLoops(meta);
    const scene: Scene<C> = {
      story,
      el,
      started: started.promise,
      over: over.promise,
      isOver: false,
      end: () => ((scene.isOver = true), started.set(), over.set()),
      records: isRecorded && !loops,
    };
    let isComplete = false;
    el.addEventListener('mb-start', started.set);
    el.addEventListener('mb-complete', () => {
      isComplete = true;
      queueMicrotask(scene.end); // the `mb-skip` that caused it comes right after it
    });
    // It comes with every press of the button, also when that only jumped to a choice.
    el.addEventListener('mb-skip', () => void (scene.skipped = isComplete));
    el.addEventListener('mb-error', e => this.fail({ code: 'story_failed', message: (e as CustomEvent).detail?.message ?? 'The story could not be shown.' }));
    const onChoice = (e: Event): void => {
      e.preventDefault(); // at once, or the element goes on by itself
      scene.choosing = this.choose(scene, (e as CustomEvent<Choice>).detail, e.type === 'mb-auto-continue');
    };
    el.addEventListener('mb-choose', onChoice);
    el.addEventListener('mb-auto-continue', onChoice);

    this.scenes.push(scene);
    this.played.push(story);
    this.stage.append(el);
    if (isRecorded && loops) void this.markSeen(story);
    return scene;
  }

  /** Never fails. All that a choice leads to is noted before the element is told, as that can end its story at once. */
  private async choose(scene: Scene<C>, { action, layerIndex, actionIndex, complete }: Choice, isAuto: boolean): Promise<void> {
    if (!isAuto) this.chain = 0;
    const kind = KINDS[action.kind ?? 0];
    const pick = { layerIndex, actionIndex, kind, targetId: kind === 'travel' ? action.locationNodeId : action.resourceLvlId } as StoryPick;
    const result = await this.call(() => this.save.chooseStory(scene.story, pick));
    // Not on a repeat: the player was there already. One that only the SDK repeated counts as the first.
    const counts = !result.replay || result.resent;
    if (result.travelTo && counts) this.travelTo = result.travelTo;
    if (!counts && kind !== 'nextStory') this.ungranted.push({ story: scene.story, pick });
    if (this.isStopped) return;
    if (result.status === 'failed') {
      const reason = result.reason ?? { code: 'rejected', message: 'The game refused this choice.' };
      // One that goes on by itself has no cards to try again with.
      if (isAuto || !PASSING.includes(reason.code)) return this.fail(reason);
      console.warn(`MultiBit: a choice in "${scene.story.name}" failed, and can be made again. ${reason.message}`);
      complete(false);
      try {
        this.options.onChoiceFailed?.(reason, scene.story);
      } catch (e) {
        console.error(e); // the page's own mistake
      }
      return;
    }
    const { next } = result;
    const isEnd = !next || (isAuto && ++this.chain > MAX_CHAIN);
    // After this one that goes on by itself holds its last picture. One with a pick clears the stage, so it has to wait.
    if (isAuto || isEnd) complete(true);
    if (next && isEnd) {
      console.warn(`MultiBit: ${MAX_CHAIN} stories went on by themselves. Not showing "${next.name}": do they go round in a circle?`);
    } else if (next) {
      scene.next = await this.open(next, true);
      if (scene.next) {
        await within(scene.next.started, HAND_OVER_MS);
        scene.next.el.style.visibility = '';
      }
      if (isAuto) scene.el.remove();
      else complete(true);
    }
  }

  private async travel(to: Place<C>): Promise<StoryOutcome<C>['travel']> {
    if (this.aborted) return { place: to, placeRead: this.save.placeRead(to), stories: [], reason: { code: 'aborted', message: 'The story was closed before the trip.' } };
    const { status, place = to, reason, stories = [] } = await this.call(() => this.save.travelTo(to));
    if (status === 'failed') return { place, placeRead: this.save.placeRead(to), stories, ...(reason ? { reason } : {}) };
    const spot = this.save.arrivalSpot();
    return { place, ...(spot ? { spot } : {}), placeRead: this.save.placeRead(), stories };
  }

  /** A story that could not be recorded is told again another time, which is no reason to stop. */
  private async markSeen(story: Story<C>): Promise<void> {
    const { status, reason } = await settled(() => this.save.markStorySeen(story));
    if (status === 'failed') console.warn(`MultiBit: "${story.name}" was not recorded as seen. ${reason?.message}`);
  }

  /** Makes a call and keeps what it gave. */
  private async call<R extends ActionResult<C>>(make: () => Promise<R>): Promise<Partial<R> & Pick<R, 'status'>> {
    const result = await settled(make);
    this.changes.push(...(result.changes ?? []));
    this.changesUnknown ||= !!result.changesUnknown;
    return result;
  }
}

/** The result of a call, also when it throws. */
async function settled<R extends { readonly status: string; readonly reason?: Reason }>(make: () => Promise<R>): Promise<Partial<R> & Pick<R, 'status'>> {
  try {
    return await make();
  } catch (e) {
    return { status: 'failed', reason: reasonOf(e) } as Partial<R> & Pick<R, 'status'>;
  }
}

/** By its fields, as the error class of the save can be that of another file. */
function reasonOf(e: unknown): Reason {
  const { code, kind, message } = (e ?? {}) as { code?: string; kind?: string; message?: string };
  return { code: code ?? kind ?? 'story_failed', message: message ?? String(e) };
}

function signalled(): { readonly promise: Promise<void>; readonly set: () => void } {
  let set!: () => void;
  const promise = new Promise<void>(resolve => (set = () => resolve()));
  return { promise, set };
}

async function within(promise: Promise<void>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([promise, new Promise<void>(resolve => (timer = setTimeout(resolve, ms)))]);
  clearTimeout(timer);
}
