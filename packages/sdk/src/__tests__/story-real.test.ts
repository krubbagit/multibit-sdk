// @vitest-environment happy-dom
// `playStory` with the real player file and a real save, down to the requests. The other cases are in story-host.test.ts.
import { afterEach, expect, it, vi } from 'vitest';
import { createClient } from '../client';
import { generateContract } from '../contract/generate';
import { L579, LOC, PLAYER } from '../rules/__tests__/helpers';
import { memoryStorage } from '../storage';
import { playStory } from '../story';
import { game579Raw, game579Scenes } from '../testing/config-fixtures';
import { jsonResponse } from '../testing/fake-fetch';
import { BASE, data, server, wireSave } from '../testing/fake-server';

type Row = Record<string, any>;
const [INTRO, FORK] = [77001, 77002];
const lore = (resourceId: number, name: string): Row => ({
  resourceId, name, rscType: 16,
  resourceLevels: [{ resourceLevelId: resourceId + 1000, resourceId, level: 1, rscType: 16, workflows: [], tags: [] }],
});
const config = structuredClone(game579Raw) as { resources: Row[] };
config.resources.push(lore(INTRO, 'Intro'), lore(FORK, 'Fork'));
const row = (resourceId: number, status: number): Row => ({
  inventoryGuid: `row-${resourceId}`, resourceLevelId: resourceId + 1000, rscType: 16, rscId: resourceId, quantity: 1, parentInvGuid: PLAYER, status,
});

const layer = (text: Row, actions?: Row[]): Row => ({
  layerId: 1, type: 2, startMs: 0, endMs: 100, zIndex: 1, anchor: 0, width: 80, aspectRatio: 1, kf: {}, text: { content: 'Hello', pause: false, ...text },
  state: { x: 0, y: 0, scale: 1, rotation: 0, opacity: 1, xUnit: 'px', yUnit: 'px' },
  ...(actions && { actions }),
});
const written = (resourceId: number, durationMs: number, ...layers: Row[]): Row => ({ resourceId, doc: JSON.stringify({ v: 1, durationMs, layers }) });

async function world(resourceId: number, doc: Row, once: boolean, held: Row[], more: Record<string, () => Response> = {}) {
  const s = server({
    'GET /GameConfig/579': () => data(config),
    'GET /GameState/latestForGame/579': () => data(1),
    'GET /GameState/1': () => data({ ...wireSave(1), inventory: [...wireSave(1).inventory, ...held] }),
    'GET /Processes/updateProcesses': () => data([]),
    [`GET /LocationStories/forLocation/${LOC}`]: () => data(once ? [{ resourceId, resourceName: 'x', hasStory: true, maxShows: 1 }] : []),
    [`GET /Stories/forLocation/${LOC}`]: () => data([doc]),
    [`POST /Inventories/add/${PLAYER}/${resourceId + 1000}/1`]: () => data(row(resourceId, 2)),
    'PUT /Inventories/*': () => data(row(resourceId, 4)),
    ...more,
  });
  const contract = generateContract(config as never, game579Scenes);
  const client = createClient({ contract, baseUrl: BASE, storage: memoryStorage(), fetch: s.impl });
  await client.players.guest();
  const save = await client.saves.latestOrNew();
  s.calls.length = 0;
  const mount = document.body.appendChild(document.createElement('div'));
  const find = (css: string) => vi.waitFor(() => {
    const found = mount.querySelector('mb-timeline-player')?.shadowRoot?.querySelector<HTMLElement>(css);
    if (!found) throw new Error(`no ${css}`);
    return found;
  });
  return { ...s, save, mount, find };
}

afterEach(() => document.body.replaceChildren());

it('loads the player, and records a story of the first visit before and after it', async () => {
  expect(customElements.get('mb-timeline-player')).toBeUndefined();
  const w = await world(INTRO, written(INTRO, 100, layer({})), true, []);
  const [arrival] = w.save.stories();
  expect(arrival).toMatchObject({ resourceId: INTRO, once: true, seen: false });
  const outcome = await playStory(w.save, arrival, { mount: w.mount });
  expect(outcome).toMatchObject({ ended: 'complete', played: [{ name: 'x' }], changes: [] });
  expect(w.routes()).toEqual([`POST /Inventories/add/${PLAYER}/${INTRO + 1000}/1`, `PUT /Inventories/row-${INTRO}`]);
  expect(w.save.stories()[0].seen).toBe(true);
  expect(w.save.openStories()).toEqual([]);
});

it('tells a story that was skipped from one that ended', async () => {
  const w = await world(INTRO, written(INTRO, 60_000, layer({})), false, [row(INTRO, 2)]);
  const outcome = playStory(w.save, w.save.openStories()[0], { mount: w.mount });
  (await w.find('.mb-skip')).click();
  expect((await outcome).ended).toBe('skip');
  expect(w.routes()).toEqual([`PUT /Inventories/row-${INTRO}`]);
});

it('gives what the card says, once, and leaves the end to the server', async () => {
  const fork = written(FORK, 200, layer({ actionsType: 1, pause: true }, [{ resourceLvlId: L579.gold, amount: 5 }]));
  const w = await world(FORK, fork, false, [row(FORK, 2)], {
    'POST /StoryChoices/choose': () =>
      data({ kind: 0, awarded: true, replay: false, inventories: [row(FORK, 4), { inventoryGuid: 'gold', resourceLevelId: L579.gold, quantity: 35, parentInvGuid: PLAYER }] }),
  });
  const outcome = playStory(w.save, w.save.openStories()[0], { mount: w.mount });
  const card = await w.find('.choice.clickable');
  card.click();
  card.click();
  expect(await outcome).toMatchObject({ ended: 'complete', changes: [{ delta: 5 }] });
  expect(w.routes()).toEqual(['POST /StoryChoices/choose']);
  expect(JSON.parse(w.calls[0].body!)).toEqual({ storyResourceId: FORK, layerIndex: 0, actionIndex: 0, kind: 0, targetId: L579.gold });
  expect(w.save.openStories()).toEqual([]);
});

it('ends when the page takes the mount away, and plays there again', async () => {
  const w = await world(INTRO, written(INTRO, 60_000, layer({})), false, [row(INTRO, 2)]);
  const outcome = playStory(w.save, w.save.openStories()[0], { mount: w.mount });
  await w.find('.mb-skip');
  w.mount.remove();
  expect(await outcome).toMatchObject({ ended: 'aborted', reason: { code: 'mount_removed' } });
  expect(w.routes()).toEqual([]);
  document.body.append(w.mount);
  const again = playStory(w.save, w.save.openStories()[0], { mount: w.mount });
  (await w.find('.mb-skip')).click();
  expect((await again).ended).toBe('skip');
});

it('does not lock the player in when the only choice leads nowhere any more', async () => {
  const fork = written(FORK, 200, layer({ actionsType: 1, pause: true }, [{ resourceLvlId: L579.gold, amount: 5 }]));
  const w = await world(FORK, fork, false, [row(FORK, 2)], {
    'POST /StoryChoices/choose': () => jsonResponse(400, { message: 'What this choice leads to no longer exists.' }),
  });
  const outcome = playStory(w.save, w.save.openStories()[0], { mount: w.mount });
  (await w.find('.choice.clickable')).click();
  expect(await outcome).toMatchObject({ ended: 'error', error: { code: 'rejected', message: 'What this choice leads to no longer exists.' } });
  expect(w.mount.childNodes).toHaveLength(0);
});
