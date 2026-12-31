// The stories of the example slice3d, played in the 3D world of the tests: the same steps, with the requests they make.
import { expect, it, vi } from 'vitest';
import { toThree } from '../coords';
import { createClient } from '../index';
import { PLAYER } from '../rules/__tests__/helpers';
import { memoryStorage } from '../storage';
import { BASE } from '../testing/fake-server';
import { LAB, NODES, type Row } from '../testing/world3d';
import { trackPlaces, within } from '../walk';
import { DISTRESS, LOG, asks, contract, storyWorld } from './story-world';

// In variables, so that the type checker does not follow them into plain JavaScript.
const files = ['story', 'tools'].map(name => `../../../../examples/slice3d/${name}.mjs`);
const [{ MARKER_SPOT, STORY_REQUESTS, STORY_STEPS, picksOf, storyPieces }, { Check }] = await Promise.all(files.map(file => import(file)));

async function page() {
  const w = await storyWorld();
  // As the slice opens it.
  const client = createClient({ contract, baseUrl: BASE, storage: memoryStorage(), fetch: w.s.impl, optimistic: true, places: within(30), arrivalMarker: 'arrivalMarker' });
  await client.players.guest();
  const save = await client.saves.latestOrNew();
  await save.whenPrefetched();
  const layout = await save.layout();
  const walk = trackPlaces(layout, save.place);
  const player = { x: 0, y: 0, z: 0 };
  const arrive = vi.fn(spot => {
    const here = layout.find(p => p.id === save.place?.id)!;
    Object.assign(player, toThree(spot, here));
    walk.reset(here);
    save.savePosition(spot);
  });
  w.s.calls.length = 0;
  return { ...w, save, run: { save, page: { arrive } } as Row, arrive, player, walk, routes: () => w.s.calls.splice(0).map(c => c.route) };
}

const [CHOOSE, TRIP] = ['POST /StoryChoices/choose', 'POST /Processes'];
const recorded = (id: number): string => `POST /Inventories/add/${PLAYER}/${id}/1`;
const EXPECTED: Record<string, string[]> = {
  begin: [recorded(DISTRESS)],
  next: [CHOOSE],
  travel: [CHOOSE, TRIP, `GET /Inventories/forLocation/${LAB}`],
  award: [recorded(LOG), CHOOSE],
};

it('begins a story, follows it to the next one, travels to the marker and gets something, with these requests and no other', async () => {
  const w = await page();
  for (const [title, limit, step] of STORY_STEPS) {
    const check = new Check();
    await step(check, w.run);
    expect([title, check.problems]).toEqual([title, []]);
    const sent = w.routes().filter(route => !route.startsWith('PUT /GameState/1/position')); // that one comes by the clock
    expect([title, sent]).toEqual([title, EXPECTED[limit]]);
    expect(sent).toHaveLength(STORY_REQUESTS[limit]);
  }
  expect(STORY_STEPS.map(([, limit]: string[]) => limit)).toEqual(Object.keys(STORY_REQUESTS));
  expect(w.world.place).toBe(LAB);
  expect(w.arrive).toHaveBeenCalledWith(expect.objectContaining(MARKER_SPOT));
  expect(w.player).toMatchObject({ x: 3, y: 0, z: -4 });
  expect([w.walk.place?.id, w.save.position]).toMatchObject([w.save.place?.id, MARKER_SPOT]);
  expect(w.save.inventory.count('sprayFoam')).toBe(0); // the choice that was not made
});

it.each([
  ['award', { changes: [{ key: 'sprayFoam', delta: 1 }] }],
  ['nextStory', { next: { key: 'theWayBack', granted: true } }],
  ['travel', { travelTo: { id: String(NODES[LAB]) } }],
])('the first story has a choice of the kind %s, for one request', async (kind, expected) => {
  const w = await page();
  const [story] = w.save.stories();
  await w.save.beginStory(story);
  const pick = picksOf((await w.save.storyDocument(story))!.doc).find((p: Row) => p.kind === kind);
  expect(await w.save.chooseStory(story, pick)).toMatchObject({ status: 'awarded', awarded: true, replay: false, ...expected });
  expect(w.routes()).toEqual([recorded(DISTRESS), CHOOSE]);
  // Another choice of the same story gives nothing any more.
  expect(await w.save.chooseStory(story, pick)).toMatchObject({ awarded: false, replay: true, changes: [] });
});

it('a step finds what is wrong', async () => {
  const w = await page();
  const check = new Check();
  await STORY_STEPS[0][2](check, w.run);
  await STORY_STEPS[0][2](check, w.run); // it is open now
  expect(check.problems).toEqual([expect.stringMatching(/^open before/)]);
  await expect(STORY_STEPS[3][2](new Check(), w.run)).rejects.toThrow(/does not play on arrival here/);
});

it('finds the choices of the text that asks for one, and of no other', () => {
  const { layers: [picture, text] } = asks({ resourceLvlId: 7 });
  expect(picksOf({ layers: [picture, { type: 2, text: { actionsType: 4 }, actions: [{ kind: 1, resourceLvlId: 8 }] }, { type: 2, actions: [{ resourceLvlId: 9 }] }, text] })).toEqual([
    { layerIndex: 2, actionIndex: 0, kind: 'award', targetId: 9 }, { layerIndex: 3, actionIndex: 0, kind: 'award', targetId: 7 },
  ]);
});

it('tells a game without stories from one that lacks a piece', () => {
  expect(storyPieces(contract)).toEqual({ missing: [], hasNone: false });
  expect(storyPieces({ stories: {}, resources: {} })).toMatchObject({ hasNone: true, missing: { length: 4 } });
  expect(storyPieces({ ...contract, stories: {} })).toMatchObject({ hasNone: false, missing: { length: 3 } });
});
