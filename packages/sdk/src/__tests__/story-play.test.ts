// @vitest-environment happy-dom
// `playStory` with a real save against the server of story-server.ts, and an element that fires the events of the real one.
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { L579, LOC } from '../rules/__tests__/helpers';
import { playStory } from '../story';
import { jsonResponse } from '../testing/fake-fetch';
import { data } from '../testing/fake-server';
import { defineFakePlayer, type FakePlayer } from '../testing/fake-story-player';
import {
  CHOOSE, Completed, FORK, NEXT, NEXT_SOUND, OVERLOOK_NODE, PLAIN, REREAD, SOUND, TRAVEL, add, docs, levelOf, lore, put, world, type Options, type Row,
} from './story-server';

const written = (...ids: number[]): Options['routes'] => ({ [`GET /Stories/forLocation/${LOC}`]: () => data(ids.map(resourceId => ({ resourceId, doc: JSON.stringify(docs[resourceId]) }))) });
const settle = (): Promise<unknown> => vi.advanceTimersByTimeAsync(0);

beforeAll(() => defineFakePlayer(() => undefined));
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function playing(rows: Row[], options: Options) {
  const w = await world(rows, options);
  const mount = document.body.appendChild(document.createElement('div'));
  const outcome = playStory(w.save, { key: undefined, name: 'Fork', resourceId: FORK }, { mount });
  await settle();
  const el = (id: number): FakePlayer => mount.querySelector<FakePlayer>(`[resource-id="${id}"]`)!;
  const toCards = (): void => (el(FORK).start(), el(FORK).cards());
  const pick = async (actionIndex: number, ms = 0): Promise<void> => {
    el(FORK).pick(1, actionIndex);
    await vi.advanceTimersByTimeAsync(ms);
    await settle();
  };
  const end = async (id: number): Promise<void> => {
    el(id).start();
    await settle();
    el(id).end();
    await settle();
  };
  return { ...w, outcome, el, toCards, pick, end };
}

it.each([false, true])('a trip whose answer never came is made when the player picks it again (optimistic: %s)', async optimistic => {
  const w = await playing([lore('a', FORK)], { optimistic, routes: written(FORK) });
  const travelTo = vi.spyOn(w.save, 'travelTo').mockImplementation(async () => ({ status: 'awarded', quantity: 1, changes: [], stories: [], stats: [], finished: [] }));
  w.toCards();
  w.fates.push('cut', ...Array(5).fill('lost'));
  await w.pick(TRAVEL.actionIndex, 60_000);
  expect([w.statusOf('a'), w.el(FORK).picture]).toEqual([Completed, 'cards']);
  await w.pick(TRAVEL.actionIndex);
  expect(await w.outcome).toMatchObject({ ended: 'complete', changesUnknown: true, travel: { place: { id: String(OVERLOOK_NODE) } } });
  expect(travelTo).toHaveBeenCalledOnce();
});

it('a next story whose answer never came is played and finished when the player picks it again', async () => {
  const w = await playing([lore('a', FORK)], { routes: written(FORK, PLAIN) });
  w.toCards();
  w.fates.push('cut', ...Array(5).fill('lost'));
  await w.pick(NEXT.actionIndex, 60_000);
  await w.pick(NEXT.actionIndex);
  await w.end(PLAIN);
  expect(await w.outcome).toMatchObject({ ended: 'complete', played: [{ resourceId: FORK }, { resourceId: PLAIN }] });
  expect(w.save.openStories()).toEqual([]);
});

it('a next story is finished also when it was not known whether the player got it', async () => {
  const w = await playing([lore('a', FORK)], { routes: written(FORK, PLAIN) });
  w.toCards();
  w.fates.push('cut');
  w.set('GET /GameState/1', () => jsonResponse(502, {}));
  await w.pick(NEXT.actionIndex, 1_000);
  w.set('GET /GameState/1', w.state);
  await w.end(PLAIN);
  expect(await w.outcome).toMatchObject({ ended: 'complete', played: [{ resourceId: FORK }, { resourceId: PLAIN }] });
  expect(w.save.openStories()).toEqual([]);
  expect([...w.held.values()].filter(r => r.resourceLevelId === levelOf(PLAIN)).map(r => r.status)).toEqual([Completed]);
});

it('a next story that was not given and is begun here is finished here', async () => {
  const w = await playing([lore('a', FORK, { status: Completed })], { routes: written(FORK, PLAIN), arrival: [[PLAIN, true]] });
  w.toCards();
  await w.pick(NEXT.actionIndex);
  await w.end(PLAIN);
  expect((await w.outcome).ended).toBe('complete');
  expect(w.routes()).toEqual([CHOOSE, add(levelOf(PLAIN)), put('new-1')]);
  expect(w.save.openStories()).toEqual([]);
  expect(w.save.stories()[0].seen).toBe(true);
});

it('a next story that was not given and is not open costs no request', async () => {
  const w = await playing([lore('a', FORK, { status: Completed })], { routes: written(FORK, PLAIN) });
  w.toCards();
  await w.pick(NEXT.actionIndex);
  await w.end(PLAIN);
  expect((await w.outcome).ended).toBe('complete');
  expect(w.routes().filter(route => !REREAD.includes(route))).toEqual([CHOOSE]);
});

it.each<[string, number[], string[]]>([
  ['read with its place', [FORK, SOUND], []],
  ['not read yet', [FORK], [`GET /Stories/forResource/${SOUND}`]],
])('a next story with only sound plays: %s', async (_, ids, reads) => {
  const w = await playing([lore('a', FORK)], {
    routes: { ...written(...ids), [`GET /Stories/forResource/${SOUND}`]: () => data({ resourceId: SOUND, doc: JSON.stringify(docs[SOUND]) }) },
  });
  w.toCards();
  await w.pick(NEXT_SOUND.actionIndex);
  await w.end(SOUND);
  expect(await w.outcome).toMatchObject({ ended: 'complete', played: [{ resourceId: FORK }, { resourceId: SOUND }] });
  expect(w.routes()).toEqual([CHOOSE, ...reads, put('new-1')]);
});

it('a gift of a story that plays at every visit is not given, and the outcome tells which', async () => {
  const w = await playing([], { routes: written(FORK), arrival: [[FORK, false]] });
  w.toCards();
  await w.pick(0);
  w.el(FORK).end();
  expect(await w.outcome).toMatchObject({ changes: [], ungranted: [{ story: { resourceId: FORK }, pick: { kind: 'award', targetId: L579.gold } }] });
  expect(w.save.openStories()).toEqual([]);
});
