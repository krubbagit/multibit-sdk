// @vitest-environment happy-dom
// `playStory` with an element that fires the events of the real one, and a save that answers what the test says.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { GameContract } from '../contract/types';
import type { StoryDoc } from '../domain';
import { BackendError } from '../errors';
import type { Save, Story, StoryPick } from '../save';
import { playStory, type StoryOptions } from '../story';
import { storyPlayer } from '../story/host';
import { deferred, type Deferred } from '../testing/deferred';
import { defineFakePlayer, type FakePlayer } from '../testing/fake-story-player';

type C = GameContract;
type Any = Record<string, any>;

let log: string[] = [];
defineFakePlayer(line => log.push(line));

const PLACE = { id: '40', key: undefined, name: 'Cave' };
const SPOT = { x: 1, y: 2, z: 0, yaw: 90 };
const gold = { key: 'gold', name: 'Gold', delta: 5 };
const done = { status: 'awarded', quantity: 1, changes: [], stats: [], finished: [], stories: [] };
const chosen = (more: Any = {}): Any => ({ ...done, awarded: true, replay: false, ...more });
const refused = (code: string): Any => ({ ...done, status: 'failed', awarded: false, replay: false, reason: { code, message: `No: ${code}` } });
const story = (resourceId: number, more: Any = {}): Story<C> => ({ key: undefined, name: `Story ${resourceId}`, resourceId, ...more });
const nextStory = (resourceId: number, more: Any = {}): Any => story(resourceId, { empty: false, granted: true, ...more });

const text = (actionsType?: number, ...actions: Any[]): Any => ({ type: 2, text: { actionsType }, actions });
const plain = (): Any => ({ v: 1, layers: [text()] });
const [AWARD, NEXT, TRAVEL] = [0, 1, 2];
const withCards = (): Any => ({ v: 1, layers: [{ type: 1 }, text(1, { resourceLvlId: 11 }, { kind: 1, resourceLvlId: 12 }, { kind: 2, locationNodeId: 40 })] });
const goingOn = (): Any => ({ v: 1, layers: [text(4, { kind: 1, resourceLvlId: 12 })] });

/** Lets everything run that does not wait for the test. */
const settle = async (): Promise<void> => {
  for (let i = 0; i < 40; i++) await undefined;
};

function world(docs: Record<number, Any | undefined | Error>, metas: Record<number, StoryDoc['meta']> = {}) {
  const answers: (Any | Error | Promise<Any>)[] = [];
  const picks: StoryPick[] = [];
  const over: Partial<Record<'beginStory' | 'markStorySeen' | 'travelTo', () => Promise<Any>>> = {};
  const call = (name: keyof typeof over, line: string): Promise<Any> => (log.push(line), over[name]?.() ?? Promise.resolve(done));
  const save = {
    storyHost: vi.fn((): Any => ({ apiBase: 'https://api.test/api', screen: { width: 1536, height: 1024 }, actionCatalog: () => ({ 11: { name: 'Gold', rscType: 1 } }), nodeCatalog: () => ({ 40: { name: 'Cave' } }) })),
    storyDocument: vi.fn(async ({ resourceId }: Any) => {
      const doc = docs[resourceId];
      if (doc instanceof Error) throw doc;
      return doc && { resourceId, doc, meta: metas[resourceId] ?? {} };
    }),
    beginStory: ({ resourceId }: Any) => call('beginStory', `begin ${resourceId}`),
    markStorySeen: ({ resourceId }: Any) => call('markStorySeen', `seen ${resourceId}`),
    chooseStory: async ({ resourceId }: Any, pick: StoryPick) => {
      log.push(`choose ${resourceId}`);
      picks.push(pick);
      const answer = await answers.shift();
      if (answer instanceof Error) throw answer;
      return answer;
    },
    travelTo: ({ id }: Any) => call('travelTo', `travel ${id}`),
    arrivalSpot: vi.fn((): Any | undefined => SPOT),
    placeRead: vi.fn(() => true),
  };
  const mount = document.body.appendChild(document.createElement('div'));
  const abort = new AbortController();
  const elements = () => [...mount.querySelectorAll('mb-timeline-player')] as FakePlayer[];
  const play = async (first: Story<C> = story(1), options: Partial<StoryOptions> = {}) => {
    const outcome = playStory(save as unknown as Save<C>, first, { mount, signal: abort.signal, ...options });
    let isOver = false;
    void outcome.then(() => (isOver = true));
    await settle();
    return { outcome, isOver: () => isOver };
  };
  /** The one on the stage that shows this story. */
  const el = (id: number): FakePlayer => elements().find(e => e.getAttribute('resource-id') === String(id))!;
  const act = async (id: number, what: (e: FakePlayer) => void): Promise<void> => {
    what(el(id));
    await settle();
  };
  return { save: save as unknown as Save<C>, fake: save, mount, abort, answers, picks, over, elements, el, play, act };
}
/** On the stage with its cards up. */
const toCards = (e: FakePlayer): void => (e.start(), e.cards());

beforeEach(() => {
  log = [];
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  const left = [vi.getTimerCount(), document.querySelectorAll('mb-timeline-player').length];
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
  expect(left).toEqual([0, 0]); // timers and elements, in any test
});

describe('one story', () => {
  it('is begun before it is on the stage, and recorded after it', async () => {
    const w = world({ 1: plain() });
    w.over.beginStory = async () => ({ ...done, changes: [gold] });
    const { outcome, isOver } = await w.play();
    expect(log).toEqual(['begin 1', 'mount 1']);
    await w.act(1, e => e.start());
    expect(isOver()).toBe(false);
    await w.act(1, e => e.end());
    expect(await outcome).toEqual({ ended: 'complete', played: [story(1)], changes: [gold] });
    expect(log).toEqual(['begin 1', 'mount 1', 'start 1', 'complete 1', 'remove 1', 'seen 1']);
    expect(w.mount.childNodes).toHaveLength(0);
  });

  it.each<[string, () => Promise<Any>]>([
    ['is refused', async () => refused('SaveBusy')],
    ['throws', () => Promise.reject(new BackendError('server', 'down'))],
  ])('is shown also when its beginning %s', async (_, begin) => {
    const w = world({ 1: plain() });
    w.over.beginStory = begin;
    const { outcome } = await w.play();
    await w.act(1, e => (e.start(), e.end()));
    expect(await outcome).toMatchObject({ ended: 'complete', changes: [] });
  });

  it.each<[string, () => Promise<Any>]>([
    ['is refused', async () => refused('story_not_finished')],
    ['throws', () => Promise.reject(new BackendError('server', 'down', { code: 'unconfirmed' }))],
  ])('is complete also when recording it %s', async (_, seen) => {
    const w = world({ 1: plain() });
    w.over.markStorySeen = seen;
    const { outcome } = await w.play();
    await w.act(1, e => (e.start(), e.end()));
    expect(await outcome).toEqual({ ended: 'complete', played: [story(1)], changes: [] });
    expect(console.warn).toHaveBeenCalledOnce();
  });

  it('hands the element all it needs, in the shape it reads, and never the token', async () => {
    const doc = plain();
    const meta: Required<StoryDoc['meta']> = {
      storyAspectRatio: 1.5, stageFit: 1, blockTaps: true, addBg: true, overlayBg: '#000', hSkip: 1, hTime: 1, layer: 0,
      sceneAnchored: false, loopMode: 0, loopCount: 1, exclusive: true,
    };
    const w = world({ 1: doc }, { 1: meta });
    const { outcome } = await w.play(story(1), { volume: 0.25, showSkip: false });
    const e = w.el(1);
    expect(Object.fromEntries([...e.attributes].filter(a => a.name !== 'style').map(a => [a.name, a.value]))).toEqual({
      'resource-id': '1', 'api-base': 'https://api.test/api', volume: '0.25', 'show-skip': 'false',
      'screen-width': '1536', 'screen-height': '1024', // as the built-in client sets them
    });
    expect('token' in e).toBe(false);
    expect(e.sequence).toEqual({ v: 1, layers: [text()], audioTracks: [], assets: {} });
    expect(e.sequence.layers).not.toBe(doc.layers); // the save keeps its own
    expect(doc).toEqual(plain());
    expect(e.meta).toEqual(meta);
    expect(e.meta).not.toBe(meta);
    expect(e.actionCatalog).toEqual({ 11: { name: 'Gold', rscType: 1 } });
    expect(e.nodeCatalog).toEqual({ 40: { name: 'Cave' } });
    await w.act(1, p => p.end());
    await outcome;
  });

  it('leaves the skip button and the volume to the story when the page says nothing', async () => {
    const w = world({ 1: plain() });
    const { outcome } = await w.play();
    expect(w.el(1).hasAttribute('show-skip')).toBe(false);
    expect(w.el(1).hasAttribute('volume')).toBe(false);
    await w.act(1, e => e.end());
    await outcome;
  });

  it('fills the mount when the game has no screen size', async () => {
    const w = world({ 1: plain() });
    const { screen: _, ...rest } = w.fake.storyHost();
    w.fake.storyHost.mockReturnValue(rest);
    const { outcome } = await w.play();
    expect(['screen-width', 'screen-height'].map(name => w.el(1).hasAttribute(name))).toEqual([false, false]);
    await w.act(1, e => e.end());
    await outcome;
  });

  it('that is skipped is recorded all the same', async () => {
    const w = world({ 1: plain() });
    const { outcome } = await w.play();
    await w.act(1, e => (e.start(), e.skip()));
    expect((await outcome).ended).toBe('skip');
    expect(log.slice(-4)).toEqual(['complete 1', 'skip 1', 'remove 1', 'seen 1']);
  });

  it.each<[string, Any | undefined]>([
    ['nobody wrote', undefined],
    ['has nothing in it', { v: 1, layers: [] }],
  ])('that %s is not shown, and is closed', async (_, doc) => {
    const w = world({ 1: doc });
    expect(await (await w.play()).outcome).toEqual({ ended: 'complete', played: [], changes: [] });
    expect(log).toEqual(['seen 1']);
  });

  it.each<[string, Any]>([
    ['an older version', { layers: [{ type: 2 }] }],
    ['a newer version', { v: 2, layers: [{ type: 2 }] }],
    ['no version it can read', 'broken' as unknown as Any],
  ])('of %s is an error, and is not begun', async (_, doc) => {
    const w = world({ 1: doc });
    expect(await (await w.play()).outcome).toMatchObject({ ended: 'error', played: [], error: { code: 'story_not_supported' } });
    expect(log).toEqual([]);
  });

  it('that cannot be read is an error with the code of the call', async () => {
    const w = world({ 1: new BackendError('unreachable', 'offline') });
    expect(await (await w.play()).outcome).toEqual({ ended: 'error', played: [], changes: [], error: { code: 'unreachable', message: 'offline' } });
  });

  it('that breaks is an error and is not recorded', async () => {
    const w = world({ 1: plain() });
    const { outcome } = await w.play();
    await w.act(1, e => (e.start(), e.break('no picture')));
    expect(await outcome).toMatchObject({ ended: 'error', error: { code: 'story_failed', message: 'no picture' } });
    expect(log).not.toContain('seen 1');
  });

  it('that never starts does not hold the game for ever', async () => {
    const w = world({ 1: plain() });
    const { outcome } = await w.play();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await outcome).toMatchObject({ ended: 'error', error: { code: 'story_not_started' } });
  });

  it('can take as long as it likes once it has started', async () => {
    const w = world({ 1: plain() });
    const { outcome, isOver } = await w.play();
    await w.act(1, e => e.start());
    await vi.advanceTimersByTimeAsync(600_000);
    expect(isOver()).toBe(false);
    await w.act(1, e => e.end());
    expect((await outcome).ended).toBe('complete');
  });
});

describe('a choice that gives something', () => {
  it('goes on with the story, whose end is not recorded', async () => {
    const w = world({ 1: withCards() });
    w.answers.push(chosen({ changes: [gold] }));
    w.over.beginStory = async () => ({ ...done, changes: [{ ...gold, delta: 1 }], changesUnknown: true });
    const { outcome, isOver } = await w.play();
    await w.act(1, e => (toCards(e), e.pick(1, AWARD)));
    expect(w.picks).toEqual([{ layerIndex: 1, actionIndex: 0, kind: 'award', targetId: 11 }]);
    expect(w.el(1).picture).toBe('playing');
    expect(isOver()).toBe(false);
    await w.act(1, e => e.end());
    expect(await outcome).toEqual({ ended: 'complete', played: [story(1)], changes: [{ ...gold, delta: 1 }, gold], changesUnknown: true });
    expect(log).not.toContain('seen 1');
  });

  it('is only told to the element when the save has answered', async () => {
    const w = world({ 1: withCards() });
    const answer = deferred<Any>();
    w.answers.push(answer.promise);
    const { outcome } = await w.play();
    await w.act(1, e => (toCards(e), e.pick(1, AWARD)));
    expect(w.el(1).picture).toBe('cards');
    answer.resolve(chosen());
    await settle();
    expect(w.el(1).picture).toBe('playing');
    await w.act(1, e => e.end());
    await outcome;
  });

  it('is not marked as seen when the player leaves without one', async () => {
    const w = world({ 1: withCards() });
    const { outcome } = await w.play();
    await w.act(1, e => (e.start(), e.end())); // all cards were hidden
    expect((await outcome).ended).toBe('complete');
    expect(log).not.toContain('seen 1');
  });

  it.each<[string, Any | Error, string]>([
    ['finds the save busy', refused('SaveBusy'), 'SaveBusy'],
    ['gets no answer', new BackendError('unreachable', 'lost', { code: 'unconfirmed' }), 'unconfirmed'],
    ['finds nobody', new BackendError('unreachable', 'offline'), 'unreachable'],
    ['breaks the server', new BackendError('server', 'down'), 'server'],
    ['gets a broken answer', new BackendError('invalid-response', 'text'), 'invalid-response'],
  ])('can be made again when it %s, and the page is told', async (_, first, code) => {
    const w = world({ 1: withCards() });
    w.answers.push(first, chosen({ changes: [gold] }));
    const onChoiceFailed = vi.fn();
    const { outcome } = await w.play(story(1), { onChoiceFailed });
    await w.act(1, e => (toCards(e), e.pick(1, AWARD)));
    expect(w.el(1).picture).toBe('cards');
    expect(onChoiceFailed.mock.calls).toEqual([[{ code, message: expect.any(String) }, story(1)]]);
    await w.act(1, e => e.pick(1, AWARD));
    expect(w.el(1).picture).toBe('playing');
    await w.act(1, e => e.end());
    expect(await outcome).toEqual({ ended: 'complete', played: [story(1)], changes: [gold] });
    expect(onChoiceFailed).toHaveBeenCalledOnce();
  });

  it.each<[string, Any | Error, string]>([
    ['leads to something that was deleted', { ...refused('rejected'), reason: { code: 'rejected', message: 'What this choice leads to no longer exists.' } }, 'rejected'],
    ['may not be made', refused('WriteRefused'), 'WriteRefused'],
    ['comes after the session ended', new BackendError('auth', 'sign in'), 'auth'],
    ['is of a story that is gone', new BackendError('not-found', 'gone'), 'not-found'],
    ['comes after another save was opened', new BackendError('precondition', 'closed'), 'precondition'],
  ])('that %s ends the story with the reason', async (_, answer, code) => {
    const w = world({ 1: withCards() });
    w.answers.push(answer);
    const onChoiceFailed = vi.fn();
    const { outcome } = await w.play(story(1), { onChoiceFailed });
    await w.act(1, e => (toCards(e), e.pick(1, AWARD)));
    expect(w.elements()).toEqual([]);
    expect(await outcome).toMatchObject({ ended: 'error', error: { code, message: expect.any(String) } });
    expect(onChoiceFailed).not.toHaveBeenCalled();
  });

  it('that fails lets the page close the story', async () => {
    const w = world({ 1: withCards() });
    w.answers.push(refused('SaveBusy'));
    const { outcome } = await w.play(story(1), { onChoiceFailed: () => w.abort.abort() });
    await w.act(1, e => (toCards(e), e.pick(1, AWARD)));
    expect((await outcome).ended).toBe('aborted');
  });

  it('that fails does not break the story when the page does', async () => {
    const w = world({ 1: withCards() });
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    w.answers.push(refused('SaveBusy'), chosen());
    const { outcome } = await w.play(story(1), { onChoiceFailed: () => { throw new Error('of the page'); } });
    await w.act(1, e => (toCards(e), e.pick(1, AWARD)));
    await w.act(1, e => e.pick(1, AWARD));
    await w.act(1, e => e.end());
    expect((await outcome).ended).toBe('complete');
    expect(error).toHaveBeenCalledOnce();
  });

  it('in a story that is not open gives nothing, and the outcome says so', async () => {
    const w = world({ 1: withCards() });
    w.answers.push(chosen({ awarded: false, replay: true }));
    const { outcome } = await w.play();
    await w.act(1, e => (toCards(e), e.pick(1, AWARD)));
    await w.act(1, e => e.end());
    expect(await outcome).toEqual({
      ended: 'complete', played: [story(1)], changes: [],
      ungranted: [{ story: story(1), pick: { layerIndex: 1, actionIndex: 0, kind: 'award', targetId: 11 } }],
    });
  });

  it('in a story that was changed meanwhile ends it', async () => {
    const w = world({ 1: withCards() });
    w.answers.push(refused('story_changed'));
    const { outcome } = await w.play();
    await w.act(1, e => (toCards(e), e.pick(1, AWARD)));
    expect(await outcome).toMatchObject({ ended: 'error', error: { code: 'story_changed' } });
  });

  it('is where a skip stops, and the story goes on from there', async () => {
    const w = world({ 1: withCards() });
    w.answers.push(chosen());
    const { outcome, isOver } = await w.play();
    await w.act(1, e => (e.start(), e.skip('choice')));
    expect(isOver()).toBe(false);
    expect(w.elements()).toHaveLength(1);
    await w.act(1, e => e.pick(1, AWARD));
    await w.act(1, e => e.end());
    expect((await outcome).ended).toBe('complete');
  });
});

describe('a choice that goes on to another story', () => {
  const picked = async (docs: Record<number, Any | undefined | Error>, next: Any, more: Any = {}) => {
    const w = world({ 1: withCards(), ...docs });
    w.answers.push(chosen({ next, stories: next.granted ? [story(next.resourceId)] : [], ...more }));
    const run = await w.play();
    await w.act(1, e => (toCards(e), e.pick(1, NEXT)));
    return { ...w, ...run };
  };

  it('has the next one ready before the first is told to end', async () => {
    const w = await picked({ 2: plain() }, nextStory(2));
    expect(w.picks).toEqual([{ layerIndex: 1, actionIndex: 1, kind: 'nextStory', targetId: 12 }]);
    expect(w.elements()).toHaveLength(2);
    expect(w.el(1).picture).toBe('cards');
    expect(w.el(2).style.visibility).toBe('hidden');
    await w.act(2, e => e.start());
    expect(w.elements()).toEqual([w.el(2)]);
    expect(w.el(2).style.visibility).toBe('');
    await w.act(2, e => e.end());
    expect(await w.outcome).toMatchObject({ ended: 'complete', played: [{ resourceId: 1 }, { resourceId: 2 }] });
    expect(log).toEqual([
      'begin 1', 'mount 1', 'start 1', 'choose 1', 'begin 2', 'mount 2', 'start 2', 'complete 1', 'remove 1', 'complete 2', 'remove 2', 'seen 2',
    ]);
  });

  it('does not wait for ever for one that is slow to load', async () => {
    const w = await picked({ 2: plain() }, nextStory(2));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(w.elements()).toEqual([w.el(2)]);
    expect(w.el(2).style.visibility).toBe('');
    await w.act(2, e => (e.start(), e.end()));
    expect((await w.outcome).ended).toBe('complete');
  });

  it('can be over before the first one is gone', async () => {
    const w = await picked({ 2: plain() }, nextStory(2));
    await w.act(2, e => (e.start(), e.end()));
    expect(await w.outcome).toMatchObject({ ended: 'complete', played: [{ resourceId: 1 }, { resourceId: 2 }] });
    expect(log.filter(l => l.startsWith('seen'))).toEqual(['seen 2']);
  });

  it('skips an empty one, and closes it', async () => {
    const w = await picked({}, nextStory(2, { empty: true }));
    expect(await w.outcome).toMatchObject({ ended: 'complete', played: [{ resourceId: 1 }] });
    expect(log.slice(-3)).toEqual(['seen 2', 'complete 1', 'remove 1']);
  });

  it('skips an empty one of an older version', async () => {
    const w = await picked({ 2: { layers: [] } }, nextStory(2, { empty: true }));
    expect(await w.outcome).toMatchObject({ ended: 'complete', played: [{ resourceId: 1 }] });
    expect(log).toContain('seen 2');
  });

  it('plays one that has only sound, though the server counts nothing in it', async () => {
    const w = await picked({ 2: { v: 1, layers: [], audioTracks: [{}] } }, nextStory(2, { empty: true }));
    await w.act(2, e => (e.start(), e.end()));
    expect(await w.outcome).toMatchObject({ ended: 'complete', played: [{ resourceId: 1 }, { resourceId: 2 }] });
    expect(log.at(-1)).toBe('seen 2');
  });

  it('skips one that nobody wrote', async () => {
    const w = await picked({ 2: undefined }, nextStory(2));
    expect(await w.outcome).toMatchObject({ ended: 'complete', played: [{ resourceId: 1 }] });
    expect(log).toContain('seen 2');
  });

  it('leaves it to the save whether one that was not given is to be finished', async () => {
    const w = await picked({ 2: plain() }, nextStory(2, { granted: false }));
    await w.act(2, e => (e.start(), e.end()));
    expect(await w.outcome).toMatchObject({ ended: 'complete', played: [{ resourceId: 1 }, { resourceId: 2 }] });
    expect(log.at(-1)).toBe('seen 2'); // no request when it is not open: see story-play.test.ts
  });

  it.each<[string, Any | Error, string]>([
    ['cannot be read', new BackendError('server', 'down'), 'server'],
    ['is of another version', { v: 2, layers: [{}] }, 'story_not_supported'],
  ])('is an error when that one %s, and what was given stays', async (_, doc, code) => {
    const w = await picked({ 2: doc }, nextStory(2), { changes: [gold] });
    expect(await w.outcome).toMatchObject({ ended: 'error', error: { code }, played: [{ resourceId: 1 }], changes: [gold] });
  });

  it.each([[false], [true]])('is an error when that one breaks (started: %s)', async isStarted => {
    const w = await picked({ 2: plain() }, nextStory(2));
    await w.act(2, e => (isStarted && e.start(), e.break('no sound')));
    expect(await w.outcome).toMatchObject({ ended: 'error', error: { message: 'no sound' }, played: [{ resourceId: 1 }, { resourceId: 2 }] });
    expect(log).not.toContain('seen 2');
  });

  it('is skipped by the last story, not by one before it', async () => {
    const w = await picked({ 2: plain() }, nextStory(2));
    await w.act(2, e => e.start());
    await w.act(2, e => e.skip());
    expect((await w.outcome).ended).toBe('skip');
  });
});

describe('a story that goes on by itself', () => {
  it('holds its last picture until the next one is there', async () => {
    const w = world({ 1: goingOn(), 2: plain() });
    w.answers.push(chosen({ next: nextStory(2) }));
    const { outcome } = await w.play();
    await w.act(1, e => (e.start(), e.goOn(0, 0)));
    expect(w.picks).toEqual([{ layerIndex: 0, actionIndex: 0, kind: 'nextStory', targetId: 12 }]);
    expect(w.el(1).picture).toBe('last');
    expect(log.slice(-4)).toEqual(['choose 1', 'complete 1', 'begin 2', 'mount 2']);
    await w.act(2, e => e.start());
    expect(w.elements()).toEqual([w.el(2)]);
    await w.act(2, e => e.end());
    expect(await outcome).toMatchObject({ ended: 'complete', played: [{ resourceId: 1 }, { resourceId: 2 }] });
    expect(log.filter(l => l.startsWith('seen'))).toEqual(['seen 2']);
  });

  it('waits for the answer also when the element gives up on it', async () => {
    const w = world({ 1: goingOn(), 2: plain() });
    const answer = deferred<Any>();
    w.answers.push(answer.promise);
    const { outcome, isOver } = await w.play();
    await w.act(1, e => (e.start(), e.goOn(0, 0)));
    await w.act(1, e => e.giveUp());
    expect(log.at(-1)).toBe('complete 1');
    expect(isOver()).toBe(false);
    answer.resolve(chosen({ next: nextStory(2) }));
    await settle();
    await w.act(2, e => (e.start(), e.end()));
    expect(await outcome).toMatchObject({ ended: 'complete', played: [{ resourceId: 1 }, { resourceId: 2 }] });
  });

  it('is an error when it cannot', async () => {
    const w = world({ 1: goingOn() });
    w.answers.push(refused('SaveBusy'));
    const { outcome } = await w.play();
    await w.act(1, e => (e.start(), e.goOn(0, 0)));
    expect(await outcome).toMatchObject({ ended: 'error', error: { code: 'SaveBusy' } });
    expect(log).not.toContain('seen 1');
  });

  /** Goes round until it stops, and tells how many stories were shown. */
  const round = async (each: (w: ReturnType<typeof world>, id: number) => void = () => undefined): Promise<number> => {
    const w = world(Object.fromEntries(Array.from({ length: 40 }, (_, i) => [i + 1, goingOn()])));
    const { outcome, isOver } = await w.play();
    for (let id = 1; id <= 30 && !isOver(); id++) {
      w.answers.push(chosen({ next: nextStory(id + 1) }));
      await w.act(id, e => e.start());
      each(w, id);
      await w.act(id, e => e.goOn(0, 0));
    }
    if (!isOver()) w.abort.abort();
    return (await outcome).played.length;
  };

  it('does so 12 times in a row at most', async () => {
    expect(await round()).toBe(13);
    expect(console.warn).toHaveBeenCalledOnce();
  });

  it.each<[string, (w: ReturnType<typeof world>) => void]>([
    ['a press', w => w.mount.querySelector('mb-timeline-player')!.dispatchEvent(new Event('pointerdown', { bubbles: true, composed: true }))],
    ['a key', () => document.dispatchEvent(new Event('keydown'))],
  ])('counts anew after %s', async (_, press) => {
    expect(await round((w, id) => id === 10 && press(w))).toBe(22);
  });
});

describe('a choice that leads to another place', () => {
  const travelled = async (answer: Any = {}, over?: () => Promise<Any>) => {
    const w = world({ 1: withCards() });
    w.answers.push(chosen({ travelTo: PLACE, ...answer }));
    if (over) w.over.travelTo = over;
    const run = await w.play();
    await w.act(1, e => (toCards(e), e.pick(1, TRAVEL)));
    return { ...w, ...run };
  };

  it('takes the player there after the story', async () => {
    const there = { ...PLACE, key: 'cave' };
    const w = await travelled({}, async () => ({ ...done, place: there }));
    expect(w.picks).toEqual([{ layerIndex: 1, actionIndex: 2, kind: 'travel', targetId: 40 }]);
    expect(await w.outcome).toEqual({ ended: 'complete', played: [story(1)], changes: [], travel: { place: there, spot: SPOT, placeRead: true, stories: [] } });
    expect(log.slice(-4)).toEqual(['choose 1', 'complete 1', 'remove 1', 'travel 40']);
  });

  it('says so when it is not known what stands there', async () => {
    const w = world({ 1: withCards() });
    w.fake.arrivalSpot.mockReturnValue(undefined);
    w.fake.placeRead.mockReturnValue(false);
    w.answers.push(chosen({ travelTo: PLACE }));
    const { outcome } = await w.play();
    await w.act(1, e => (toCards(e), e.pick(1, TRAVEL)));
    expect((await outcome).travel).toEqual({ place: PLACE, placeRead: false, stories: [] });
  });

  it('tells what the trip gave, and which stories came with it', async () => {
    const w = await travelled({ changes: [gold] }, async () => ({ ...done, place: PLACE, changes: [{ ...gold, delta: -2 }], stories: [story(7)], changesUnknown: true }));
    expect(await w.outcome).toMatchObject({ changes: [gold, { ...gold, delta: -2 }], changesUnknown: true, travel: { stories: [story(7)] } });
  });

  it('stays when the story is not open, and says so', async () => {
    const w = await travelled({ awarded: false, replay: true });
    const outcome = await w.outcome;
    expect(outcome).not.toHaveProperty('travel');
    expect(outcome.ungranted).toEqual([{ story: story(1), pick: { layerIndex: 1, actionIndex: 2, kind: 'travel', targetId: 40 } }]);
    expect(log.some(l => l.startsWith('travel'))).toBe(false);
  });

  it('goes when only the call was repeated', async () => {
    const w = await travelled({ replay: true, resent: true, changesUnknown: true });
    const outcome = await w.outcome;
    expect(outcome).toMatchObject({ travel: { place: PLACE, spot: SPOT }, changesUnknown: true });
    expect(outcome).not.toHaveProperty('ungranted');
  });

  it.each<[string, () => Promise<Any>, string]>([
    ['refuses', async () => refused('not_connected'), 'not_connected'],
    ['does not answer', () => Promise.reject(new BackendError('unreachable', 'lost', { code: 'unconfirmed' })), 'unconfirmed'],
  ])('tells the reason when the game %s', async (_, over, code) => {
    const w = await travelled({}, over);
    const { ended, travel } = await w.outcome;
    expect(ended).toBe('complete');
    expect(travel).toMatchObject({ place: PLACE, reason: { code } });
    expect(travel).not.toHaveProperty('spot');
  });

  it('happens after the last of several stories', async () => {
    const w = world({ 1: withCards(), 2: withCards() });
    w.answers.push(chosen({ next: nextStory(2) }), chosen({ travelTo: PLACE }));
    const { outcome } = await w.play();
    await w.act(1, e => (toCards(e), e.pick(1, NEXT)));
    await w.act(2, toCards);
    await w.act(2, e => e.pick(1, TRAVEL));
    expect(await outcome).toMatchObject({ ended: 'complete', played: [{ resourceId: 1 }, { resourceId: 2 }], travel: { place: PLACE } });
    expect(log.at(-1)).toBe('travel 40');
  });
});

describe('a story that the page closes', () => {
  it('before it begins is not begun', async () => {
    const w = world({ 1: plain() });
    w.abort.abort();
    expect(await (await w.play()).outcome).toEqual({ ended: 'aborted', played: [], changes: [] });
    expect(log).toEqual([]);
  });

  it('while it is read is not begun', async () => {
    const w = world({ 1: plain() });
    w.fake.storyDocument.mockReturnValue(new Promise(() => undefined));
    const { outcome } = await w.play();
    w.abort.abort();
    expect(await outcome).toEqual({ ended: 'aborted', played: [], changes: [] });
    expect(log).toEqual([]);
  });

  it('while it plays is gone at once, and not recorded', async () => {
    const w = world({ 1: plain() });
    const { outcome } = await w.play();
    await w.act(1, e => e.start());
    w.abort.abort();
    expect(w.mount.childNodes).toHaveLength(0);
    expect(await outcome).toEqual({ ended: 'aborted', played: [story(1)], changes: [] });
    expect(log.at(-1)).toBe('remove 1');
  });

  const midChoice = async (action: number): Promise<ReturnType<typeof world> & Any & { answer: Deferred<Any> }> => {
    const w = world({ 1: withCards(), 2: plain() });
    const answer = deferred<Any>();
    w.answers.push(answer.promise);
    const run = await w.play();
    await w.act(1, e => (toCards(e), e.pick(1, action)));
    w.abort.abort();
    await settle();
    return { ...w, ...run, answer };
  };

  it('during a choice keeps what that gives, and does not go on', async () => {
    const w = await midChoice(NEXT);
    expect(w.elements()).toEqual([]);
    expect(w.isOver()).toBe(false);
    w.answer.resolve(chosen({ next: nextStory(2), changes: [gold] }));
    expect(await w.outcome).toEqual({ ended: 'aborted', played: [story(1)], changes: [gold] });
    expect(log.at(-1)).toBe('remove 1');
  });

  it('during a choice to travel leaves the trip to the page', async () => {
    const w = await midChoice(TRAVEL);
    w.answer.resolve(chosen({ travelTo: PLACE }));
    expect(await w.outcome).toMatchObject({ ended: 'aborted', travel: { place: PLACE, reason: { code: 'aborted' } } });
    expect(log.some(l => l.startsWith('travel'))).toBe(false);
  });

  it('while the next one loads takes both away', async () => {
    const w = world({ 1: withCards(), 2: plain() });
    w.answers.push(chosen({ next: nextStory(2) }));
    const { outcome } = await w.play();
    await w.act(1, e => (toCards(e), e.pick(1, NEXT)));
    w.abort.abort();
    expect(w.elements()).toEqual([]);
    expect(await outcome).toMatchObject({ ended: 'aborted', played: [{ resourceId: 1 }, { resourceId: 2 }] });
  });

  it('when it is over already was played', async () => {
    const w = world({ 1: plain() });
    const seen = deferred<Any>();
    w.over.markStorySeen = () => seen.promise;
    const { outcome } = await w.play();
    await w.act(1, e => (e.start(), e.end()));
    w.abort.abort();
    seen.resolve(done);
    expect((await outcome).ended).toBe('complete');
  });
});

describe('a mount that leaves the page', () => {
  const removed = { ended: 'aborted', reason: { code: 'mount_removed', message: expect.any(String) } };

  it.each<[string, (w: ReturnType<typeof world>) => void]>([
    ['the mount', w => w.mount.remove()],
    ['what is in it', w => w.mount.replaceChildren()],
    ['the element', w => w.el(1).remove()],
  ])('closes the story, and is free again: %s', async (_, remove) => {
    const w = world({ 1: plain() });
    const { outcome } = await w.play();
    await w.act(1, e => e.start());
    remove(w);
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await outcome).toEqual({ ...removed, played: [story(1)], changes: [] });
    expect(log).not.toContain('seen 1');
    document.body.append(w.mount);
    const again = await w.play();
    await w.act(1, e => (e.start(), e.end()));
    expect((await again.outcome).ended).toBe('complete');
  });

  it('closes it also at a choice, and while the story is read', async () => {
    const w = world({ 1: withCards() });
    const { outcome } = await w.play();
    await w.act(1, toCards);
    w.mount.remove();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await outcome).toMatchObject(removed);
    document.body.append(w.mount);
    w.fake.storyDocument.mockReturnValue(new Promise(() => undefined));
    const reading = await w.play();
    w.mount.remove();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(await reading.outcome).toMatchObject({ ...removed, played: [] });
  });

  it('can move, or come later', async () => {
    const w = world({ 1: plain() });
    w.mount.remove();
    const { outcome, isOver } = await w.play();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(isOver()).toBe(false);
    const other = document.body.appendChild(document.createElement('div'));
    document.body.append(w.mount);
    await vi.advanceTimersByTimeAsync(5_000);
    expect(isOver()).toBe(false);
    await w.act(1, e => e.start());
    other.append(w.mount); // in one go, so it is never found missing
    await vi.advanceTimersByTimeAsync(5_000);
    expect(isOver()).toBe(false);
    w.abort.abort();
    expect(await outcome).not.toHaveProperty('reason');
  });

  it('when it is over already was played', async () => {
    const w = world({ 1: plain() });
    const seen = deferred<Any>();
    w.over.markStorySeen = () => seen.promise;
    const { outcome } = await w.play();
    await w.act(1, e => (e.start(), e.end()));
    w.mount.remove();
    await vi.advanceTimersByTimeAsync(5_000);
    seen.resolve(done);
    expect((await outcome).ended).toBe('complete');
  });
});

describe('a story that repeats', () => {
  it.each<[string, StoryDoc['meta']]>([
    ['without end', { loopMode: 1 }],
    ['a few times', { loopMode: 2, loopCount: 3 }],
  ])('%s is recorded when it begins', async (_, meta) => {
    const w = world({ 1: plain() }, { 1: meta });
    const { outcome, isOver } = await w.play();
    expect(log).toEqual(['begin 1', 'mount 1', 'seen 1']);
    await w.act(1, e => e.start());
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(isOver()).toBe(false);
    w.abort.abort();
    expect((await outcome).ended).toBe('aborted');
    expect(log.filter(l => l === 'seen 1')).toHaveLength(1);
  });

  it('a few times ends by itself, and is not recorded twice', async () => {
    const w = world({ 1: plain() }, { 1: { loopMode: 2, loopCount: 2 } });
    const { outcome } = await w.play();
    await w.act(1, e => (e.start(), e.end()));
    expect((await outcome).ended).toBe('complete');
    expect(log.filter(l => l === 'seen 1')).toHaveLength(1);
  });

  it('and has a choice is left to the server', async () => {
    const w = world({ 1: withCards() }, { 1: { loopMode: 2, loopCount: 2 } });
    const { outcome } = await w.play();
    await w.act(1, e => (e.start(), e.end()));
    await outcome;
    expect(log).not.toContain('seen 1');
  });
});

describe('where it plays', () => {
  it('has room for one at a time, and for the next one after it', async () => {
    const w = world({ 1: plain(), 2: plain() });
    const { outcome } = await w.play();
    expect(await playStory(w.save, story(2), { mount: w.mount })).toMatchObject({ ended: 'error', played: [], error: { code: 'story_playing' } });
    expect(w.elements()).toHaveLength(1);
    await w.act(1, e => (e.start(), e.end()));
    await outcome;
    const again = await w.play(story(2));
    await w.act(2, e => (e.start(), e.end()));
    expect((await again.outcome).ended).toBe('complete');
  });

  it('is not needed by one that plays elsewhere', async () => {
    const [a, b] = [world({ 1: plain() }), world({ 2: plain() })];
    const [one, two] = [await a.play(), await b.play(story(2))];
    await b.act(2, e => (e.start(), e.end()));
    await a.act(1, e => (e.start(), e.end()));
    expect([(await one.outcome).ended, (await two.outcome).ended]).toEqual(['complete', 'complete']);
  });

  it('leaves alone what the page has there', async () => {
    const w = world({ 1: plain() });
    const own = w.mount.appendChild(document.createElement('p'));
    const { outcome } = await w.play();
    await w.act(1, e => (e.start(), e.end()));
    await outcome;
    expect([...w.mount.childNodes]).toEqual([own]);
  });
});

describe('the file of the player', () => {
  const defined = customElements.get.bind(customElements);
  const without = (load: () => Promise<unknown>, isDefined = () => false) => {
    vi.stubGlobal('customElements', { get: (tag: string) => (isDefined() ? defined(tag) : undefined) });
    return storyPlayer({ load, create: () => document.createElement('mb-timeline-player') });
  };
  afterEach(() => void vi.unstubAllGlobals());

  it('is loaded once it is needed', async () => {
    const w = world({ 1: plain() });
    const load = vi.fn(async () => undefined);
    const outcome = without(load)(w.save, story(1), { mount: w.mount });
    await settle();
    expect(load).toHaveBeenCalledOnce();
    await w.act(1, e => (e.start(), e.end()));
    expect((await outcome).ended).toBe('complete');
  });

  it('is not loaded when the page has defined the element', async () => {
    const w = world({ 1: plain() });
    const load = vi.fn(async () => undefined);
    const outcome = without(load, () => true)(w.save, story(1), { mount: w.mount });
    await settle();
    await w.act(1, e => (e.start(), e.end()));
    await outcome;
    expect(load).not.toHaveBeenCalled();
  });

  it('that cannot be loaded is an error, and the story is not begun', async () => {
    const w = world({ 1: plain() });
    const outcome = await without(() => Promise.reject(new TypeError('404')))(w.save, story(1), { mount: w.mount });
    expect(outcome).toMatchObject({ ended: 'error', error: { code: 'player_not_loaded', message: expect.stringContaining('404') } });
    expect(log).toEqual([]);
  });

  it('that fails because the page was faster does no harm', async () => {
    const w = world({ 1: plain() });
    let isDefined = false;
    const load = async () => ((isDefined = true), Promise.reject(new Error('already defined')));
    const outcome = without(load, () => isDefined)(w.save, story(1), { mount: w.mount });
    await settle();
    await w.act(1, e => (e.start(), e.end()));
    expect((await outcome).ended).toBe('complete');
  });

  it('is of no use outside a browser', async () => {
    const w = world({ 1: plain() });
    vi.stubGlobal('customElements', undefined);
    expect(await playStory(w.save, story(1), { mount: w.mount })).toMatchObject({ ended: 'error', error: { code: 'no_browser' } });
    expect(log).toEqual([]);
  });
});
