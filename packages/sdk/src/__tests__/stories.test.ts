// Reading stories: their documents and how they are shown, which ones are finished, and which are still open.
import { describe, expect, it } from 'vitest';
import { createClient } from '../client';
import { generateContract } from '../contract/generate';
import type { GameContract } from '../contract/types';
import { EntityStatus } from '../domain';
import { BackendError } from '../errors';
import { RemoteBackend } from '../remote-backend';
import { L579, LOC, PLAYER } from '../rules/__tests__/helpers';
import { memoryStorage } from '../storage';
import { game579Raw, game579Scenes } from '../testing/config-fixtures';
import { deferred } from '../testing/deferred';
import { fakeFetch, jsonResponse, makeJwt, setToken, testTokens } from '../testing/fake-fetch';
import { BASE, data, server, wireSave, type Routes } from '../testing/fake-server';

const LORE = 16;
/** Two more stories than game 579 has. */
const config = structuredClone(game579Raw) as { resources: unknown[] };
const extra = (resourceId: number, name: string) => ({
  resourceId, name, rscType: LORE,
  resourceLevels: [{ resourceLevelId: resourceId + 1000, resourceId, level: 1, rscType: LORE, workflows: [], tags: [] }],
});
const [SECOND, THIRD] = [77001, 77002];
config.resources.push(extra(SECOND, 'Second'), extra(THIRD, 'Third'));
const contract: GameContract = generateContract(config as never, game579Scenes);
const DREAM = contract.stories.theWoodcuttersDream.resourceId;

type Row = Record<string, unknown>;
const lore = (inventoryGuid: string, more: Row = {}): Row => ({
  inventoryGuid, resourceLevelId: L579.dream, rscType: LORE, rscId: DREAM, quantity: 1, parentInvGuid: PLAYER, status: EntityStatus.Active, ...more,
});
const of = (resourceId: number): Row => ({ resourceLevelId: resourceId + 1000, rscId: resourceId });

/** A save with these rows in it, at a place that has the dream as an arrival story. `rows` can change between two reads. */
async function world(rows: Row[] = [], overrides: Routes = {}) {
  const save1 = () => ({ ...wireSave(1), inventory: [...wireSave(1).inventory, ...rows] });
  const s = server({
    'GET /GameConfig/579': () => data(config),
    'GET /GameState/latestForGame/579': () => data(1),
    'GET /GameState/1': () => data(save1()),
    'GET /Processes/updateProcesses': () => data([]),
    [`GET /LocationStories/forLocation/${LOC}`]: () => data([{ resourceId: DREAM, resourceName: 'Dream', hasStory: true, maxShows: 1 }]),
    ...overrides,
  });
  const client = createClient({ contract, baseUrl: BASE, storage: memoryStorage(), fetch: s.impl });
  await client.players.guest();
  const save = await client.saves.latestOrNew();
  s.calls.length = 0;
  return { ...s, client, save, rows };
}

const kindOf = (p: Promise<unknown>): Promise<unknown> => p.then(() => 'answered', (e: BackendError) => e.kind);

describe('a story from the API', () => {
  const backend = (...responses: Parameters<typeof fakeFetch>) => {
    setToken(makeJwt());
    const f = fakeFetch(...responses);
    return { ...f, backend: new RemoteBackend({ baseUrl: BASE, tokens: testTokens(), fetchImpl: f.impl, nowFn: () => 1_000_000 }) };
  };
  const doc = '{"v":1,"layers":[]}';
  /** Every column that `metaFromStory` of the built-in player reads. */
  const columns = {
    storyAspectRatio: 1.5, blockTaps: true, layer: -2, sceneAnchored: true, loopMode: 2, loopCount: 3, exclusive: true,
    addBg: true, overlayBg: '#000000d9', stageFit: 1,
  };

  it.each<[string, Row, Row]>([
    ['all columns', { ...columns, hSkip: true, hTime: true }, { ...columns, hSkip: 1, hTime: 1 }],
    [
      'zero and false, which are set',
      { layer: 0, loopMode: 0, loopCount: 0, stageFit: 0, storyAspectRatio: 0, addBg: false, blockTaps: false, sceneAnchored: false, exclusive: false, overlayBg: '' },
      { layer: 0, loopMode: 0, loopCount: 0, stageFit: 0, storyAspectRatio: 0, addBg: false, blockTaps: false, sceneAnchored: false, exclusive: false, overlayBg: '' },
    ],
    ['a button that is not hidden', { hSkip: false, hTime: false }, {}],
    ['nulls and nothing', { layer: null, exclusive: null, hSkip: null }, {}],
    ['what the player does not read', { storyMaxWidth: 900, maxShows: 1, storyId: 4 }, {}],
  ])('keeps how it is shown: %s', async (_, row, meta) => {
    const raw = { resourceId: 5, doc, ...row };
    const { backend: b, calls } = backend(jsonResponse(200, { data: raw }), jsonResponse(200, { data: [raw] }));
    const story = { resourceId: 5, doc: { v: 1, layers: [] }, meta };
    expect(await b.story(5)).toStrictEqual(story);
    expect(await b.storiesForLocation('loc')).toStrictEqual([story]);
    expect(calls.map(c => c.url)).toEqual([`${BASE}/Stories/forResource/5`, `${BASE}/Stories/forLocation/loc`]);
  });

  it('that nobody wrote is undefined, and any other refusal is an error', async () => {
    const { backend: b } = backend(
      jsonResponse(400, { message: 'No story found for that resource.', code: 'story_not_found' }),
      jsonResponse(400, { message: 'You are not authorized to access this data' }),
      jsonResponse(200, { data: 'text' }),
      jsonResponse(200, {}),
    );
    expect(await b.story(5)).toBeUndefined();
    expect(await kindOf(b.story(5))).toBe('rejected');
    expect(await kindOf(b.story(5))).toBe('invalid-response');
    expect(await kindOf(b.story(5))).toBe('invalid-response');
  });

  it('with a broken document still tells how it is shown', async () => {
    const { backend: b } = backend(jsonResponse(200, { data: { resourceId: 5, doc: '{', stageFit: 1 } }));
    expect(await b.story(5)).toStrictEqual({ resourceId: 5, doc: undefined, meta: { stageFit: 1 } });
  });
});

describe('storyDocument()', () => {
  const FROM_PLACE: Routes = {
    [`GET /Stories/forLocation/${LOC}`]: () => data([{ resourceId: DREAM, doc: '{"v":1}', addBg: true }, { resourceId: SECOND, doc: '{"v":1,"next":true}' }]),
  };

  it('makes no request for an arrival story, nor for the one it leads to', async () => {
    const w = await world([], FROM_PLACE);
    expect(await w.save.storyDocument(w.save.stories()[0])).toEqual({ resourceId: DREAM, doc: { v: 1 }, meta: { addBg: true } });
    expect(await w.save.storyDocument({ resourceId: SECOND })).toEqual({ resourceId: SECOND, doc: { v: 1, next: true }, meta: {} });
    expect(w.routes()).toEqual([]);
  });

  it('reads another one once, also when it is asked for twice at the same time', async () => {
    const answer = deferred<Response>();
    const w = await world([lore('a', of(THIRD))], { [`GET /Stories/forResource/${THIRD}`]: () => answer.promise });
    const [story] = w.save.openStories();
    expect(story).not.toHaveProperty('doc');
    const both = Promise.all([w.save.storyDocument(story), w.save.storyDocument(story)]);
    answer.resolve(data({ resourceId: THIRD, doc: '{"v":1}' }));
    const [first, second] = await both;
    expect(first).toEqual({ resourceId: THIRD, doc: { v: 1 }, meta: {} });
    expect(second).toBe(first);
    expect(await w.save.storyDocument(story)).toBe(first);
    expect(w.routes()).toEqual([`GET /Stories/forResource/${THIRD}`]);
    expect(w.save.openStories()[0].doc).toEqual({ v: 1 });
  });

  it('asks once about a story that nobody wrote', async () => {
    const w = await world();
    expect(await w.save.storyDocument({ resourceId: THIRD })).toBeUndefined();
    expect(await w.save.storyDocument({ resourceId: THIRD })).toBeUndefined();
    expect(w.routes()).toEqual([`GET /Stories/forResource/${THIRD}`]);
  });

  it('tries again after a failure', async () => {
    const w = await world([], { [`GET /Stories/forResource/${THIRD}`]: () => jsonResponse(500, {}) });
    expect(await kindOf(w.save.storyDocument({ resourceId: THIRD }))).toBe('server');
    w.set(`GET /Stories/forResource/${THIRD}`, () => data({ resourceId: THIRD, doc: '{"v":1}' }));
    expect(await w.save.storyDocument({ resourceId: THIRD })).toMatchObject({ doc: { v: 1 } });
    expect(w.routes()).toHaveLength(2);
  });

  it('is refused once another save is open', async () => {
    const w = await world();
    await w.client.saves.new();
    w.calls.length = 0;
    expect(await kindOf(w.save.storyDocument({ resourceId: THIRD }))).toBe('precondition');
    expect(w.routes()).toEqual([]);
  });
});

describe('seen', () => {
  it.each<[string, Row[], boolean]>([
    ['no row', [], false],
    ['one that is open', [lore('a')], false],
    ['one that is finished', [lore('a', { status: EntityStatus.Completed })], true],
    ['a finished and an open one', [lore('a', { status: EntityStatus.Completed }), lore('b')], true],
    ['a finished one of another story', [lore('a', { ...of(SECOND), status: EntityStatus.Completed })], false],
    ['a finished one that the player does not hold', [lore('a', { parentInvGuid: undefined, status: EntityStatus.Completed })], false],
  ])('with %s', async (_, rows, seen) => {
    const { save } = await world(rows);
    expect(save.stories()).toEqual([{ key: 'theWoodcuttersDream', name: 'Dream', resourceId: DREAM, once: true, loops: false, seen }]);
  });

  it('follows the save when that is opened again', async () => {
    const w = await world([lore('a')]);
    expect(w.save.stories()[0].seen).toBe(false);
    expect(w.save.openStories()).toHaveLength(1);
    w.rows[0].status = EntityStatus.Completed;
    const again = await w.client.saves.load(1);
    expect(again.stories()[0].seen).toBe(true);
    expect(again.openStories()).toEqual([]);
  });
});

describe('openStories()', () => {
  it('lists each story once, the oldest first, and makes no request', async () => {
    const w = await world([
      lore('new', { ...of(THIRD) }), // without an order, as in the answer to an action
      lore('c', { ...of(SECOND), ord: 30 }),
      lore('b', { ord: 20 }),
      lore('d', { ord: 40 }), // the dream again: its place is that of the first
    ]);
    expect(w.save.openStories().map(s => [s.name, s.resourceId])).toEqual([["The Woodcutter's Dream", DREAM], ['Second', SECOND], ['Third', THIRD]]);
    expect(w.save.openStories()[0].key).toBe('theWoodcuttersDream');
    expect(w.routes()).toEqual([]);
  });

  it('leaves out what is finished, used up, for later, held elsewhere or not a story', async () => {
    const { save } = await world([
      lore('a', { status: EntityStatus.Completed }),
      lore('b', { quantity: 0 }),
      lore('c', { quantity: -1 }),
      lore('d', { status: EntityStatus.Draft }),
      lore('e', { parentInvGuid: undefined }),
      lore('f', { parentInvGuid: 'gold' }),
    ]);
    expect(save.openStories()).toEqual([]);
  });

  it('has a story that an action gave, which is in its result with its id', async () => {
    const w = await world([], {
      'POST /Processes': call => data({ ...JSON.parse(call.body ?? ''), status: EntityStatus.Awarded, affectedInventory: [{ ...lore('a', of(SECOND)), qtyChg: 1 }] }),
    });
    const { stories } = await w.save.run('wood.buy');
    expect(stories).toEqual([{ key: 'second', name: 'Second', resourceId: SECOND }]);
    expect(w.save.openStories()).toEqual(stories);
  });
});
