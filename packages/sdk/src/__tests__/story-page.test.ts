// @vitest-environment happy-dom
// The page examples/story in a DOM: that its own HTML and script work, with a fake server and a fake player.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it, vi } from 'vitest';
import { generateContract } from '../contract/generate';
import * as MultiBit from '../index';
import { L579, LOC, PLAYER } from '../rules/__tests__/helpers';
import { playStory } from '../story';
import { game579Raw, game579Scenes } from '../testing/config-fixtures';
import { jsonResponse } from '../testing/fake-fetch';
import { BASE, data, server, wireSave } from '../testing/fake-server';
import { defineFakePlayer, type FakePlayer } from '../testing/fake-story-player';

type Row = Record<string, any>;
const FORK = 77001;
const config = structuredClone(game579Raw) as { resources: Row[] };
config.resources.push({ resourceId: FORK, name: 'Fork', rscType: 16, resourceLevels: [{ resourceLevelId: FORK, resourceId: FORK, level: 1, rscType: 16, workflows: [], tags: [] }] });
const contract = generateContract(config as never, game579Scenes);
const row = (status: number): Row => ({ inventoryGuid: 'fork', resourceLevelId: FORK, rscType: 16, rscId: FORK, quantity: 1, parentInvGuid: PLAYER, status });
const doc = { v: 1, layers: [{ type: 2, text: {}, actions: [{ resourceLvlId: L579.gold, amount: 5 }] }] };

const pageFile = (name: string): string => join(dirname(fileURLToPath(import.meta.url)), '../../../../examples/story', name);
const el = (id: string): HTMLElement => document.getElementById(id)!;
const press = (text: string): void => [...document.querySelectorAll('button')].find(b => b.textContent === text && !b.disabled)!.click();
const logged = (): Row[] => (window as unknown as { __log: Row[] }).__log;
const player = () => vi.waitFor(() => {
  const found = document.querySelector<FakePlayer>('mb-timeline-player');
  if (!found) throw new Error('nothing plays');
  return found;
});
const lines = (n: number) => vi.waitFor(() => expect(logged()).toHaveLength(n));

it('opens a save, plays a story with a choice, closes one, and starts over; each is a line in the log', async () => {
  defineFakePlayer(() => undefined);
  const s = server({
    'GET /GameConfig/579': () => data(config),
    [`GET /LocationStories/forLocation/${LOC}`]: () => data([{ resourceId: FORK, resourceName: 'Fork', hasStory: true, maxShows: 1 }]),
    [`GET /Stories/forLocation/${LOC}`]: () => data([{ resourceId: FORK, doc: JSON.stringify(doc) }]),
    [`POST /Inventories/add/${PLAYER}/${FORK}/1`]: () => data(row(2)),
    'POST /StoryChoices/choose': () =>
      data({ kind: 0, awarded: true, replay: false, inventories: [row(4), { inventoryGuid: 'gold', resourceLevelId: L579.gold, quantity: 35, qtyChg: 5, parentInvGuid: PLAYER }] }),
    'GET /GameState/reset/1': () => data(wireSave(2)),
  });
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) => (url === './multibit.contract.json' ? Promise.resolve(jsonResponse(200, contract)) : s.impl(url, init)));
  // The page takes these from its script tags, and its API is the hosted one.
  vi.stubGlobal('MultiBit', { ...MultiBit, createClient: (options: MultiBit.ClientOptions<typeof contract>) => MultiBit.createClient({ ...options, baseUrl: BASE }) });
  vi.stubGlobal('MultiBitStory', { playStory });
  document.body.innerHTML = /<body>([^]*?)<script/.exec(readFileSync(pageFile('index.html'), 'utf8'))![1];
  await import(/* @vite-ignore */ pageFile('main.js'));

  await lines(1);
  expect(logged()[0]).toMatchObject({ call: 'open a save', save: 1, place: 'Start Location', requests: expect.any(Number) });
  expect([el('title').textContent, el('stories').textContent, el('story').hidden]).toEqual(['Designer FTUE', 'Fork (first visit only) Play Fork', true]);

  press('Play Fork');
  let shown = await player();
  expect([el('story').hidden, el('close').hidden, (el('reset') as HTMLButtonElement).disabled]).toEqual([false, false, true]);
  shown.start();
  press('Close the story');
  await lines(2);
  expect(logged()[1]).toEqual({ call: 'playStory Fork', ended: 'aborted', played: ['Fork'], changes: [], requests: 1 });
  expect(el('open').textContent).toBe('Fork Play Fork'); // begun, and not finished

  press('Play Fork');
  shown = await player();
  shown.start();
  shown.cards();
  shown.pick(0, 0);
  await vi.waitFor(() => expect(shown.picture).toBe('playing'));
  shown.end();
  await lines(3);
  expect(logged()[2]).toEqual({ call: 'playStory Fork', ended: 'complete', played: ['Fork'], changes: [{ key: 'gold', name: 'Gold', delta: 5 }], requests: 1 });
  expect([el('story').hidden, el('open').textContent, el('stories').textContent]).toEqual([true, '', 'Fork (first visit only, seen) Play Fork']);
  expect(el('bag').textContent).toContain('Gold x35');
  expect(el('log').textContent!.trim().split('\n').map(line => JSON.parse(line))).toEqual(logged());

  press('Start over');
  await lines(4);
  expect(logged()[3]).toMatchObject({ call: 'open a save', save: 2 });
  vi.unstubAllGlobals();
});
