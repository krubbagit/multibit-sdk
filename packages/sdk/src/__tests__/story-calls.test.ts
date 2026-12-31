// Beginning a story, choosing in it and finishing it, against the server of story-server.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { storyHasChoices, type StoryPick } from '../index';
import { RemoteBackend } from '../remote-backend';
import { L579, LOC, PLAYER } from '../rules/__tests__/helpers';
import { deferred } from '../testing/deferred';
import { fakeFetch, jsonResponse, makeJwt, setToken, testTokens } from '../testing/fake-fetch';
import { BASE, data } from '../testing/fake-server';
import {
  AID, Active, CAPPED, CHOOSE, Completed, EMPTY, FAR_NODE, FORK, GOLD, GONE, NEXT, NEXT_CAPPED, NEXT_EMPTY, NEXT_SAME, NEXT_SOUND, OVERLOOK_NODE, PLAIN, PLAY_STORY, QUEST, REREAD,
  SOUND, START, STONE, TOLD, TRAVEL, TRAVEL_FAR, add, busy, codeOf, config, contract, docs, levelOf, lore, open, passed, put, world, type Fate, type Options, type Row,
} from './story-server';

beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
afterEach(() => void vi.useRealTimers());

describe('storyHasChoices()', () => {
  it.each<[string, unknown, boolean]>([
    ['a choice', { layers: [{ type: 2, text: { actionsType: 1 }, actions: [{}] }] }, true],
    ['a choice whose type is not written', { layers: [{ type: 1 }, { type: 2, actions: [{}] }] }, true],
    ['one that goes on by itself', { layers: [{ type: 2, text: { actionsType: 4 }, actions: [{}] }] }, true],
    ['given by itself, or only shown', { layers: [2, 3].map(actionsType => ({ type: 2, text: { actionsType }, actions: [{}] })) }, false],
    ['no actions', { layers: [{ type: 2, text: { actionsType: 1 }, actions: [] }, { type: 2 }] }, false],
    ['actions on a picture', { layers: [{ type: 1, actions: [{}] }] }, false],
    ['nothing in it', { layers: [] }, false],
    ['a broken one', { layers: [null, 'x'] }, false],
    ['no document', undefined, false],
    ['no layers', { v: 1 }, false],
  ])('%s', (_, doc, has) => expect(storyHasChoices(doc)).toBe(has));
});

describe('the two calls of the backend', () => {
  const backend = (...responses: Parameters<typeof fakeFetch>) => {
    setToken(makeJwt());
    const f = fakeFetch(...responses);
    return { calls: f.calls, backend: new RemoteBackend({ baseUrl: BASE, tokens: testTokens(), fetchImpl: f.impl, nowFn: () => 1_000_000 }) };
  };
  const request = { storyResourceId: 5, layerIndex: 1, actionIndex: 2, kind: 1, targetId: 9 } as const;

  it('post what the server reads, and leave out what it does not say', async () => {
    const row = { inventoryGuid: 'i', resourceLevelId: 5, quantity: 2, status: Active };
    const { backend: b, calls } = backend(
      jsonResponse(200, { data: row }),
      jsonResponse(200, { data: { kind: 1, awarded: true, replay: false, inventories: [{ ...row, qtyChg: 1, leveledUpTo: 3 }], nextStory: { resourceId: 7, resourceLevelId: 8, inventoryGuid: null, layerCount: 0 }, travelNodeId: null } }),
      jsonResponse(200, { data: { kind: 2, replay: true, travelNodeId: 4 } }),
    );
    expect(await b.addOnceStory('player', 5)).toMatchObject({ inventoryGuid: 'i', quantity: 2 });
    const answer = await b.chooseStory(request);
    expect(answer).toMatchObject({ awarded: true, replay: false, changes: [{ inventoryGuid: 'i', quantity: 2, leveledUpTo: 3 }] });
    expect(answer.next).toStrictEqual({ resourceId: 7, layerCount: 0 });
    expect(answer).not.toHaveProperty('travelNodeId');
    expect(await b.chooseStory(request)).toStrictEqual({ awarded: false, replay: true, changes: [], travelNodeId: 4 });
    expect(calls.map(c => [c.method, c.url.replace(BASE, ''), c.body])).toEqual([
      ['POST', '/Inventories/add/player/5/1', '{}'],
      ['POST', '/StoryChoices/choose', JSON.stringify(request)],
      ['POST', '/StoryChoices/choose', JSON.stringify(request)],
    ]);
  });

  it.each<[string, Response, unknown[]]>([
    ['a changed story', jsonResponse(400, { message: 'This story changed since it loaded. Reload to continue.' }), ['rejected', 'story_changed']],
    ['another refusal', jsonResponse(400, { message: 'Story not found.' }), ['rejected', undefined]],
    ['a busy save', busy(), ['rejected', 'SaveBusy']],
    ['no choice in the answer', jsonResponse(200, { data: 'text' }), ['invalid-response', undefined]],
  ])('%s', async (_, response, outcome) => {
    expect(await codeOf(backend(response).backend.chooseStory(request))).toEqual(outcome);
  });
});

describe('`loops` of a story', () => {
  const told = (loopMode: number) => ({ [`GET /Stories/forLocation/${LOC}`]: () => data([{ resourceId: PLAIN, doc: JSON.stringify(docs[PLAIN]), loopMode, loopCount: 2 }]) });

  it.each([[0, false], [1, true], [2, true]])('is known for one that was read (mode %s)', async (mode, loops) => {
    const w = await world([lore('a', PLAIN)], { routes: told(mode) });
    expect(w.save.openStories()).toMatchObject([{ resourceId: PLAIN, loops }]);
    expect(w.routes()).toEqual([]);
  });

  it('is not there for one that was not', async () => {
    const w = await world([lore('a', PLAIN)]);
    expect(w.save.openStories()[0]).not.toHaveProperty('loops');
  });
});

describe('beginStory()', () => {
  it('records a story of the first visit before it is shown, once', async () => {
    const w = await world([], { arrival: [[PLAIN, true]] });
    const [arrival] = w.save.stories();
    expect(await w.save.beginStory(arrival)).toEqual({ status: 'awarded', quantity: 1, changes: [], stories: [], stats: [], finished: [] });
    expect(w.save.openStories().map(s => s.resourceId)).toEqual([PLAIN]);
    expect(w.save.stories()[0].seen).toBe(false);
    expect((await w.save.beginStory(arrival)).status).toBe('awarded');
    expect(w.routes()).toEqual([add(levelOf(PLAIN))]);
  });

  it('two calls at once record it once', async () => {
    const w = await world([], { arrival: [[PLAIN, true]] });
    await Promise.all([w.save.beginStory(open(PLAIN)), w.save.beginStory(open(PLAIN))]);
    expect(w.routes()).toEqual([add(levelOf(PLAIN))]);
  });

  it.each<[string, Row[], Options]>([
    ['a story of the first visit that is finished', [lore('a', PLAIN, { status: Completed })], { arrival: [[PLAIN, true]] }],
    ['one that is open', [lore('a', PLAIN)], { arrival: [[PLAIN, true]] }],
    ['one that plays at every visit', [], { arrival: [[PLAIN, false]] }],
    ['one that plays somewhere else', [], {}],
    ['a finished one with an action, which is played again', [lore('a', TOLD, { status: Completed })], {}],
    ['one with an action that plays at every visit', [], { arrival: [[TOLD, false]] }],
  ])('makes no request for %s', async (_, rows, options) => {
    const w = await world(rows, options);
    for (const id of [PLAIN, TOLD]) expect((await w.save.beginStory(open(id))).status).toBe('awarded');
    expect(w.routes()).toEqual([]);
  });

  it('that another device finished meanwhile takes that row, and does not run its action', async () => {
    const w = await world([], { arrival: [[TOLD, true]] });
    w.held.set('other', lore('other', TOLD, { status: Completed }));
    expect((await w.save.beginStory(open(TOLD))).status).toBe('awarded');
    expect(w.save.stories()[0].seen).toBe(true);
    expect(w.routes()).toEqual([add(levelOf(TOLD))]);
  });

  it('a component without a level is left alone', async () => {
    const w = await world([], { arrival: [[GONE, true]] });
    expect((await w.save.beginStory(open(GONE))).status).toBe('awarded');
    expect(w.routes()).toEqual([]);
  });

  it('runs the action of an open story, once, on its row', async () => {
    const w = await world([lore('a', TOLD)]);
    const result = await w.save.beginStory(w.save.openStories()[0]);
    expect(result).toMatchObject({ status: 'awarded', changes: [{ key: 'gold', delta: 2 }] });
    expect(w.bodies(START)).toMatchObject([{ workflowGuid: 'told', workflowType: PLAY_STORY, targetInvGuid: 'a', playerInvGuid: PLAYER, locationInvGuid: LOC, quantity: 1 }]);
    expect((await w.save.beginStory(open(TOLD))).changes).toEqual([]);
    expect(w.routes()).toEqual([START]);
    expect(w.save.inventory.count('gold')).toBe(32);
  });

  it('records one and then runs its action', async () => {
    const w = await world([], { arrival: [[TOLD, true]] });
    expect((await w.save.beginStory(open(TOLD))).changes).toEqual([{ key: 'gold', name: 'Gold', delta: 2 }]);
    expect(w.routes()).toEqual([add(levelOf(TOLD)), START]);
    expect(w.bodies(START)).toMatchObject([{ targetInvGuid: 'new-1' }]);
  });

  it('a refused action is a failed result, and can be tried again', async () => {
    const w = await world([lore('a', TOLD)]);
    w.fates.push(jsonResponse(400, { message: 'No.' }));
    expect(await w.save.beginStory(open(TOLD))).toMatchObject({ status: 'failed', reason: { message: 'No.' } });
    expect((await w.save.beginStory(open(TOLD))).changes).toHaveLength(1);
    expect(w.bodies(START)).toHaveLength(2);
  });

  it('an action that may have happened does not run again', async () => {
    const w = await world([lore('a', TOLD)]);
    w.fates.push('cut');
    expect(await codeOf(w.save.beginStory(open(TOLD)))).toEqual(['unreachable', 'unconfirmed']);
    expect((await w.save.beginStory(open(TOLD))).status).toBe('awarded');
    expect(w.bodies(START)).toHaveLength(1);
    expect(w.save.inventory.count('gold')).toBe(32);
  });

  it('a refused recording is a failed result, without the action', async () => {
    const w = await world([], { arrival: [[TOLD, true]] });
    w.fates.push(jsonResponse(400, { message: 'You cannot write here.', code: 'WriteRefused' }));
    expect(await w.save.beginStory(open(TOLD))).toMatchObject({ status: 'failed', reason: { code: 'WriteRefused' } });
    expect(w.routes()).toEqual([add(levelOf(TOLD))]);
  });

  it('a lost recording throws, and is harmless to repeat', async () => {
    const w = await world([], { arrival: [[PLAIN, true]] });
    w.fates.push('cut');
    expect(await codeOf(w.save.beginStory(open(PLAIN)))).toEqual(['unreachable', 'unconfirmed']);
    expect((await w.save.beginStory(open(PLAIN))).status).toBe('awarded');
    expect(w.save.openStories()).toHaveLength(1);
    expect(w.routes()).toEqual([add(levelOf(PLAIN)), ...REREAD]);
  });

  it('with `optimistic` a lost recording is sent again', async () => {
    const w = await world([], { arrival: [[PLAIN, true]], optimistic: true });
    w.fates.push('cut', 'busy');
    expect((await passed(w.save.beginStory(open(PLAIN)))).status).toBe('awarded');
    expect(w.routes()).toEqual(Array(3).fill(add(levelOf(PLAIN))));
    expect(w.save.openStories()).toHaveLength(1);
  });
});

describe('chooseStory()', () => {
  it.each<[string, StoryPick, Row]>([
    ['award', GOLD, { layerIndex: 1, actionIndex: 0, kind: 0, targetId: L579.gold }],
    ['next story', NEXT, { layerIndex: 1, actionIndex: 2, kind: 1, targetId: levelOf(PLAIN) }],
    ['travel', TRAVEL, { layerIndex: 1, actionIndex: 5, kind: 2, targetId: OVERLOOK_NODE }],
  ])('sends what the server reads: %s', async (_, it, body) => {
    const w = await world([lore('a', FORK)]);
    expect(await w.save.chooseStory(w.save.openStories()[0], it)).toMatchObject({ status: 'awarded', awarded: true, replay: false });
    expect(w.bodies(CHOOSE)).toStrictEqual([{ storyResourceId: FORK, ...body }]);
    expect(w.routes()).toEqual([CHOOSE]);
  });

  it('onto a stack that is there: the change is what came on top', async () => {
    const w = await world([lore('a', FORK)]);
    expect(await w.save.chooseStory(open(FORK), GOLD)).toStrictEqual({
      status: 'awarded', quantity: 1, awarded: true, replay: false,
      changes: [{ key: 'gold', name: 'Gold', delta: 5 }], stories: [], stats: [], finished: [],
    });
    expect(w.save.inventory.count('gold')).toBe(35);
    expect(w.save.openStories()).toEqual([]);
  });

  it('a new stack counts whole', async () => {
    const w = await world([lore('a', FORK)]);
    expect((await w.save.chooseStory(open(FORK), STONE)).changes).toEqual([{ key: 'sharpeningStone', name: 'Sharpening Stone', delta: 1 }]);
    expect(w.save.inventory.count('sharpeningStone')).toBe(1);
  });

  it('what the game did by itself after it counts too', async () => {
    const quest = (more: Row): Row => ({ inventoryGuid: 'aid', resourceLevelId: levelOf(AID), rscType: QUEST, rscId: AID, quantity: 1, parentInvGuid: PLAYER, status: Active, ...more });
    const wood = { inventoryGuid: 'bag-wood', resourceLevelId: L579.wood, quantity: 9, parentInvGuid: PLAYER, status: Active };
    const w = await world([lore('a', FORK), quest({}), wood], {
      swept: () => [
        { ...wood, quantity: 6 }, // the amount is not told
        { ...lore('told', PLAIN), qtyChg: 7 }, // one that is of an earlier step
        quest({ status: Completed }),
        { inventoryGuid: PLAYER, resourceLevelId: L579.frono, quantity: 1, rscType: 7, parentInvGuid: LOC, status: Active },
      ],
    });
    const result = await w.save.chooseStory(open(FORK), GOLD);
    expect(result.changes.map(c => [c.name, c.delta])).toEqual([['Gold', 5], ['Wood', -3], ['Plain', 1]]);
    expect(result.stories.map(s => s.resourceId)).toEqual([PLAIN]);
    expect(result.finished.map(f => f.name)).toEqual(['Aid']);
    expect(result).not.toHaveProperty('place');
  });

  it('a next story is given: in `next`, in `stories`, and open', async () => {
    const w = await world([lore('a', FORK)]);
    const result = await w.save.chooseStory(open(FORK), NEXT);
    expect(result.next).toEqual({ key: 'plain', name: 'Plain', resourceId: PLAIN, empty: false, granted: true });
    expect(result.stories).toEqual([{ key: 'plain', name: 'Plain', resourceId: PLAIN }]);
    expect(w.save.openStories().map(s => s.resourceId)).toEqual([PLAIN]);
  });

  it('a next story that was shown often enough is not given', async () => {
    const w = await world([lore('a', FORK), lore('c', CAPPED, { status: Completed })]);
    const result = await w.save.chooseStory(open(FORK), NEXT_CAPPED);
    expect(result).toMatchObject({ awarded: true, replay: false, changes: [], stories: [], next: { resourceId: CAPPED, empty: false, granted: false } });
  });

  it('an empty next story is open, and `markStorySeen` finishes it', async () => {
    const w = await world([lore('a', FORK)]);
    const { next } = await w.save.chooseStory(open(FORK), NEXT_EMPTY);
    expect(next).toMatchObject({ resourceId: EMPTY, empty: true, granted: true });
    expect((await w.save.markStorySeen(next!)).status).toBe('awarded');
    expect(w.save.openStories()).toEqual([]);
    expect(w.routes()).toEqual([CHOOSE, put('new-1')]);
  });

  it('a next story with only sound is not empty, when its document was read', async () => {
    const written = [FORK, SOUND].map(resourceId => ({ resourceId, doc: JSON.stringify(docs[resourceId]) }));
    const w = await world([lore('a', FORK)], { routes: { [`GET /Stories/forLocation/${LOC}`]: () => data(written) } });
    expect((await w.save.chooseStory(open(FORK), NEXT_SOUND)).next).toMatchObject({ resourceId: SOUND, empty: false, granted: true });
    expect(w.routes()).toEqual([CHOOSE]);
  });

  it('one that nobody wrote is empty', async () => {
    const w = await world([lore('a', FORK)], {
      routes: { [CHOOSE]: () => data({ kind: 1, awarded: true, replay: false, inventories: [], nextStory: { resourceId: GONE, resourceLevelId: 1, inventoryGuid: 'x' } }) },
    });
    expect((await w.save.chooseStory(open(FORK), NEXT)).next).toEqual({ key: 'gone', name: 'Gone', resourceId: GONE, empty: true, granted: true });
  });

  it('a place that the save has never read has its id only, and no map is read for it', async () => {
    const w = await world([lore('a', FORK)]);
    const result = await w.save.chooseStory(open(FORK), TRAVEL_FAR);
    expect(result.travelTo).toStrictEqual({ id: String(FAR_NODE), key: undefined, name: '' });
    expect(result).not.toHaveProperty('place');
    expect(w.save.inventory.list('player').map(i => i.name)).toContain('Fork');
    expect(w.routes()).toEqual([CHOOSE]);
  });

  it('a place that the save has a row of has its key and name', async () => {
    const overlook = contract.places.overlook;
    const levelId = config.resources.find(r => r.resourceId === overlook.resourceId)!.resourceLevels[0].resourceLevelId;
    const w = await world([lore('a', FORK), { inventoryGuid: 'overlook', resourceLevelId: levelId, rscType: 13, quantity: 1, nodeId: OVERLOOK_NODE, name: 'The Overlook' }]);
    const { travelTo } = await w.save.chooseStory(open(FORK), TRAVEL);
    expect(travelTo).toMatchObject({ id: String(OVERLOOK_NODE), key: 'overlook' });
    expect(travelTo?.name).not.toBe('');
    expect(w.save.place?.key).toBe('startLocation');
  });

  it('a story that is not open gives nothing, and still leads on', async () => {
    const w = await world([lore('a', FORK, { status: Completed })]);
    expect(await w.save.chooseStory(open(FORK), GOLD)).toStrictEqual({
      status: 'awarded', quantity: 1, awarded: false, replay: true, changes: [], stories: [], stats: [], finished: [],
    });
    expect(await w.save.chooseStory(open(FORK), NEXT)).toMatchObject({ awarded: false, replay: true, next: { resourceId: PLAIN, granted: false } });
    expect(await w.save.chooseStory(open(FORK), TRAVEL)).toMatchObject({ awarded: false, replay: true, travelTo: { id: String(OVERLOOK_NODE) } });
    expect(w.routes()).toEqual([CHOOSE, CHOOSE, CHOOSE]);
  });

  it('one that was finished somewhere else is a replay, not a repeat of ours, and the save is read before the next call', async () => {
    const w = await world([lore('a', FORK)]);
    w.held.set('a', lore('a', FORK, { status: Completed }));
    const result = await w.save.chooseStory(open(FORK), GOLD);
    expect(result).toMatchObject({ awarded: false, replay: true });
    expect(result).not.toHaveProperty('resent');
    expect(w.routes()).toEqual([CHOOSE]);
    await w.save.markStorySeen(open(PLAIN));
    expect(w.routes()).toEqual([CHOOSE, ...REREAD]);
    expect(w.save.openStories()).toEqual([]);
  });

  it('a story that was edited meanwhile is a failed result with its own code, sent once', async () => {
    const w = await world([lore('a', FORK)]);
    const result = await w.save.chooseStory(open(FORK), { ...GOLD, targetId: 1 });
    expect(result).toMatchObject({
      status: 'failed', awarded: false, replay: false, reason: { code: 'story_changed', message: 'This story changed since it loaded. Reload to continue.' },
    });
    expect(w.routes()).toEqual([CHOOSE]);
    expect(w.statusOf('a')).toBe(Active);
  });

  it.each<[string, Partial<StoryPick>]>([
    ['a kind that does not exist', { kind: 'gift' as never }],
    ['a negative position', { layerIndex: -1 }],
    ['half a position', { actionIndex: 0.5 }],
    ['no target', { targetId: undefined }],
  ])('%s is a mistake, and nothing is sent', async (_, more) => {
    const w = await world([lore('a', FORK)]);
    expect(await codeOf(w.save.chooseStory(open(FORK), { ...GOLD, ...more }))).toEqual(['precondition', undefined]);
    expect(w.routes()).toEqual([]);
  });

  it.each([false, true])('takes its turn, and is not shown before its answer (optimistic: %s)', async optimistic => {
    const first = deferred<Response>();
    const w = await world([lore('a', FORK), lore('b', PLAIN)], { optimistic, routes: { [put('b')]: () => first.promise } });
    const calls = [w.save.markStorySeen(open(PLAIN)), w.save.chooseStory(open(FORK), GOLD)];
    await vi.advanceTimersByTimeAsync(0);
    expect(w.routes()).toEqual([put('b')]);
    expect([w.save.inventory.count('gold'), w.save.openStories().length]).toEqual([30, 2]);
    first.resolve(data(lore('b', PLAIN, { status: Completed })));
    await Promise.all(calls);
    expect(w.routes()).toEqual([put('b'), CHOOSE]);
    expect([w.save.inventory.count('gold'), w.save.openStories().length]).toEqual([35, 0]);
  });

  describe.each([false, true])('that does not get through (optimistic: %s)', optimistic => {
    it('a busy save is asked again', async () => {
      const w = await world([lore('a', FORK)], { optimistic });
      w.fates.push('busy', 'busy');
      const result = await passed(w.save.chooseStory(open(FORK), GOLD));
      expect(result).toMatchObject({ awarded: true, replay: false, changes: [{ key: 'gold', delta: 5 }] });
      expect(result).not.toHaveProperty('resent');
      expect(w.routes()).toEqual([CHOOSE, CHOOSE, CHOOSE]);
    });

    it('one that never got there counts at the repeat', async () => {
      const w = await world([lore('a', FORK)], { optimistic });
      w.fates.push('lost');
      const result = await passed(w.save.chooseStory(open(FORK), TRAVEL));
      expect(result).toMatchObject({ awarded: true, replay: false, travelTo: { id: String(OVERLOOK_NODE) } });
      expect(result).not.toHaveProperty('resent');
      expect(w.routes()).toEqual([CHOOSE, CHOOSE]);
    });

    it.each<[string, Fate[]]>([['lost', ['cut']], ['lost, and the save busy after it', ['cut', 'busy']], ['a server error', [jsonResponse(502, {}), 'cut']]])(
      'one that counted, and its answer was %s: the save tells',
      async (_, fates) => {
        const w = await world([lore('a', FORK)], { optimistic });
        w.fates.push(...fates);
        const result = await passed(w.save.chooseStory(open(FORK), GOLD));
        expect(result).toStrictEqual({
          status: 'awarded', quantity: 1, awarded: true, replay: true, resent: true, changesUnknown: true, changes: [], stories: [], stats: [], finished: [],
        });
        expect(w.routes()).toEqual([...Array(fates.length + 1).fill(CHOOSE), ...REREAD]);
        expect(new Set(w.calls.filter(c => c.route === CHOOSE).map(c => c.body)).size).toBe(1);
        expect(w.save.inventory.count('gold')).toBe(35);
        expect(w.save.openStories()).toEqual([]);
      },
    );

    it('a next story that came with the lost answer is given', async () => {
      const w = await world([lore('a', FORK)], { optimistic });
      w.fates.push('cut');
      expect(await passed(w.save.chooseStory(open(FORK), NEXT))).toMatchObject({ awarded: true, resent: true, next: { resourceId: PLAIN, granted: true } });
      expect(w.save.openStories().map(s => s.resourceId)).toEqual([PLAIN]);
    });

    it('one that goes on to itself is open again, so the repeat counts as a new choice: it is open once all the same', async () => {
      const w = await world([lore('a', FORK)], { optimistic });
      w.fates.push('cut');
      expect(await passed(w.save.chooseStory(open(FORK), NEXT_SAME))).toMatchObject({ awarded: true, replay: false, next: { resourceId: FORK, granted: true } });
      expect(w.save.openStories().map(s => s.resourceId)).toEqual([FORK]);
      expect([...w.held.values()].filter(r => r.rscId === FORK && r.status === Active)).toHaveLength(1);
    });

    it('a story that was not open is no repeat of ours: the first one did not count either', async () => {
      const w = await world([], { optimistic });
      w.fates.push('cut');
      const result = await passed(w.save.chooseStory(open(FORK), TRAVEL));
      expect(result).toMatchObject({ awarded: false, replay: true, travelTo: { id: String(OVERLOOK_NODE) } });
      expect(result).not.toHaveProperty('resent');
      expect(w.routes()).toEqual([CHOOSE, CHOOSE]);
    });

    it('when the save cannot be read after it, the choice still counts', async () => {
      const w = await world([lore('a', FORK)], { optimistic });
      w.set('GET /GameState/1', () => jsonResponse(502, {}));
      w.fates.push('cut');
      expect(await passed(w.save.chooseStory(open(FORK), TRAVEL))).toMatchObject({ awarded: true, replay: true, resent: true, travelTo: { id: String(OVERLOOK_NODE) } });
    });

    it('gives up after five repeats: busy is a refusal, no answer is unconfirmed', async () => {
      const w = await world([lore('a', FORK)], { optimistic });
      w.fates.push(...Array(6).fill('busy'));
      expect(await passed(w.save.chooseStory(open(FORK), GOLD))).toMatchObject({ status: 'failed', awarded: false, reason: { code: 'SaveBusy' } });
      expect(w.routes()).toEqual(Array(6).fill(CHOOSE));
      w.calls.length = 0;
      w.fates.push('cut', ...Array(5).fill('busy'));
      expect(await passed(codeOf(w.save.chooseStory(open(FORK), GOLD)))).toEqual(['rejected', 'unconfirmed']);
      expect(w.routes()).toEqual([...REREAD, ...Array(6).fill(CHOOSE), ...REREAD]);
      expect([w.save.inventory.count('gold'), w.save.openStories()]).toEqual([35, []]);
    });

    describe('a choice whose answer never came, made again', () => {
      const unanswered = async (first: StoryPick, ...fates: Fate[]) => {
        const w = await world([lore('a', FORK)], { optimistic });
        w.fates.push(...fates);
        expect(await passed(codeOf(w.save.chooseStory(open(FORK), first)))).toEqual(['unreachable', 'unconfirmed']);
        w.calls.length = 0;
        return w;
      };
      const never: Fate[] = Array(5).fill('lost');

      it('counted the first time: it is told as a repeat of ours, once', async () => {
        const w = await unanswered(TRAVEL, 'cut', ...never);
        const again = await w.save.chooseStory(open(FORK), TRAVEL);
        expect(again).toMatchObject({ awarded: true, replay: true, resent: true, changesUnknown: true, travelTo: { id: String(OVERLOOK_NODE) } });
        expect(w.routes()).toEqual([CHOOSE]); // the save was read after the first one, and tells already
        const later = await w.save.chooseStory(open(FORK), TRAVEL);
        expect(later).toMatchObject({ awarded: false, replay: true });
        expect(later).not.toHaveProperty('resent');
      });

      it('counted, and the save could not be read since: it is read then', async () => {
        const w = await world([lore('a', FORK)], { optimistic });
        w.fates.push('cut', ...never);
        w.set('GET /GameState/1', () => jsonResponse(502, {}));
        await passed(codeOf(w.save.chooseStory(open(FORK), TRAVEL)));
        expect(await passed(codeOf(w.save.chooseStory(open(FORK), TRAVEL)))).toEqual(['server', undefined]); // nothing is sent before it is read
        w.set('GET /GameState/1', w.state);
        expect(await passed(w.save.chooseStory(open(FORK), TRAVEL))).toMatchObject({ awarded: true, resent: true, travelTo: { id: String(OVERLOOK_NODE) } });
      });

      it('never got there: it is the first one', async () => {
        const w = await unanswered(GOLD, 'lost', ...never);
        const again = await w.save.chooseStory(open(FORK), GOLD);
        expect(again).toMatchObject({ awarded: true, replay: false, changes: [{ key: 'gold', delta: 5 }] });
        expect(again).not.toHaveProperty('resent');
      });

      it('never got there, and another one counted instead: it is not a repeat of ours', async () => {
        const w = await unanswered(TRAVEL, 'lost', ...never);
        expect(await w.save.chooseStory(open(FORK), GOLD)).toMatchObject({ awarded: true, replay: false });
        const again = await w.save.chooseStory(open(FORK), TRAVEL);
        expect(again).toMatchObject({ awarded: false, replay: true });
        expect(again).not.toHaveProperty('resent');
      });

      it('counted, and another one is made: that one did not count', async () => {
        const w = await unanswered(TRAVEL, 'cut', ...never);
        const other = await w.save.chooseStory(open(FORK), GOLD);
        expect(other).toMatchObject({ awarded: false, replay: true });
        expect(other).not.toHaveProperty('resent');
        expect(await w.save.chooseStory(open(FORK), TRAVEL)).toMatchObject({ resent: true });
      });
    });

    it('a story that was edited after a lost answer: refused, and the save tells what there is', async () => {
      const w = await world([lore('a', FORK)], { optimistic });
      w.fates.push('cut', jsonResponse(400, { message: 'This story changed since it loaded. Reload to continue.' }));
      expect(await passed(w.save.chooseStory(open(FORK), GOLD))).toMatchObject({ status: 'failed', reason: { code: 'story_changed' } });
      expect(w.routes()).toEqual([CHOOSE, CHOOSE, ...REREAD]);
      expect(w.save.inventory.count('gold')).toBe(35);
    });

    it('stops when another save is opened', async () => {
      const w = await world([lore('a', FORK)], { optimistic });
      w.fates.push('busy');
      const call = codeOf(w.save.chooseStory(open(FORK), GOLD));
      await vi.advanceTimersByTimeAsync(0);
      await w.client.saves.new();
      expect(await passed(call)).toEqual(['precondition', undefined]);
      expect(w.bodies(CHOOSE)).toHaveLength(1);
    });
  });
});

describe('markStorySeen()', () => {
  it.each<[string, Row[], string[]]>([
    ['one', [lore('a', PLAIN)], ['a']],
    ['two', [lore('a', PLAIN, { ord: 1 }), lore('b', PLAIN, { ord: 2 })], ['a', 'b']],
    ['none', [lore('a', PLAIN, { status: Completed }), lore('b', FORK), lore('c', PLAIN, { parentInvGuid: LOC })], []],
  ])('finishes every open one: %s', async (_, rows, guids) => {
    const w = await world(rows, { arrival: [[PLAIN, false]] });
    expect(await w.save.markStorySeen(open(PLAIN))).toEqual({ status: 'awarded', quantity: 1, changes: [], stories: [], stats: [], finished: [] });
    expect(w.routes()).toEqual(guids.map(put));
    expect(w.save.stories()[0].seen).toBe(true);
    expect(w.save.openStories().filter(s => s.resourceId === PLAIN)).toEqual([]);
    expect((await w.save.markStorySeen(open(PLAIN))).status).toBe('awarded');
    expect(w.routes()).toHaveLength(guids.length);
  });

  it('sends the row with the new status and nothing else new', async () => {
    const w = await world([lore('a', PLAIN, { quantity: 2 })]);
    await w.save.markStorySeen(open(PLAIN));
    expect(w.bodies(put('a'))).toStrictEqual([{ gameStateId: 1, inventoryGuid: 'a', resourceLevelId: levelOf(PLAIN), quantity: 2, parentInvGuid: PLAYER, status: Completed }]);
  });

  it('an answer without the change is a failure, and the others are still finished', async () => {
    const w = await world([lore('a', PLAIN, { ord: 1 }), lore('b', PLAIN, { ord: 2 })]);
    w.fates.push(data(lore('a', PLAIN)));
    expect(await w.save.markStorySeen(open(PLAIN))).toMatchObject({ status: 'failed', reason: { code: 'story_not_finished' } });
    expect([w.statusOf('a'), w.statusOf('b')]).toEqual([Active, Completed]);
    expect(w.save.openStories()).toHaveLength(1);
  });

  it('refuses a story with choices when its document was read', async () => {
    const w = await world([lore('a', FORK)], { arrival: [[FORK, false]] });
    expect(await codeOf(w.save.markStorySeen(open(FORK)))).toEqual(['precondition', undefined]);
    expect(w.routes()).toEqual([]);
  });

  it('does not read the document to find out', async () => {
    const w = await world([lore('a', FORK)]);
    expect((await w.save.markStorySeen(open(FORK))).status).toBe('awarded');
    expect(w.routes()).toEqual([put('a')]);
  });

  it('a lost answer is unconfirmed, and with `optimistic` it is sent again', async () => {
    const w = await world([lore('a', PLAIN)]);
    w.fates.push('cut');
    expect(await codeOf(w.save.markStorySeen(open(PLAIN)))).toEqual(['unreachable', 'unconfirmed']);
    expect((await w.save.markStorySeen(open(PLAIN))).status).toBe('awarded');
    expect(w.routes()).toEqual([put('a'), ...REREAD]);

    const o = await world([lore('a', PLAIN)], { optimistic: true });
    o.fates.push('cut');
    expect((await passed(o.save.markStorySeen(open(PLAIN)))).status).toBe('awarded');
    expect(o.routes()).toEqual([put('a'), put('a')]);
  });
});

describe('requests per path', () => {
  it('a story of the first visit without choices: one before, one after', async () => {
    const w = await world([], { arrival: [[PLAIN, true]] });
    const [arrival] = w.save.stories();
    await w.save.storyDocument(arrival);
    await w.save.beginStory(arrival);
    await w.save.markStorySeen(arrival);
    expect(w.routes()).toEqual([add(levelOf(PLAIN)), put('new-1')]);
    expect(w.save.stories()[0].seen).toBe(true);
  });

  it('one with choices: one before and one for the choice, which gives what it says', async () => {
    const w = await world([], { arrival: [[FORK, true]] });
    const [arrival] = w.save.stories();
    await w.save.beginStory(arrival);
    expect(await w.save.chooseStory(arrival, GOLD)).toMatchObject({ awarded: true, changes: [{ delta: 5 }] });
    expect(w.routes()).toEqual([add(levelOf(FORK)), CHOOSE]);
  });

  it('a story that was given, without choices: one', async () => {
    const w = await world([lore('a', PLAIN)]);
    await w.save.beginStory(open(PLAIN));
    await w.save.markStorySeen(open(PLAIN));
    expect(w.routes()).toEqual([put('a')]);
  });

  it('one with an action of its own: one more', async () => {
    const w = await world([lore('a', TOLD)]);
    await w.save.beginStory(open(TOLD));
    await w.save.markStorySeen(open(TOLD));
    expect(w.routes()).toEqual([START, put('a')]);
  });

  it('a next story that was read with the place: none to read it', async () => {
    const w = await world([lore('a', FORK)], {
      routes: { [`GET /Stories/forLocation/${LOC}`]: () => data([FORK, PLAIN].map(resourceId => ({ resourceId, doc: JSON.stringify(docs[resourceId]) }))) },
    });
    const { next } = await w.save.chooseStory(open(FORK), NEXT);
    expect(next?.doc).toEqual(docs[PLAIN]);
    await w.save.storyDocument(next!);
    await w.save.beginStory(next!);
    await w.save.markStorySeen(next!);
    expect(w.routes()).toEqual([CHOOSE, put('new-1')]);
  });
});
