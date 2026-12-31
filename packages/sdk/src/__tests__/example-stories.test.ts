// @vitest-environment happy-dom
// The examples with stories from the README: that they compile, that they do what it says, and that the README has the same text.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import type { GameContract } from '../contract/types';
import { createClient as connect, storyHasChoices, type ActionKey, type ClientOptions, type PlaceLayout, type Save, type Spot, type Story, type StoryDoc, type StoryPick } from '../index';
import { PLAYER } from '../rules/__tests__/helpers';
import { memoryStorage } from '../storage';
import { playStory, type StoryOutcome } from '../story';
import { BASE } from '../testing/fake-server';
import { defineFakePlayer, type FakePlayer } from '../testing/fake-story-player';
import { LAB, NODES, type Row } from '../testing/world3d';
import { DISTRESS, LOG, WAY_BACK, contract, docs, storyWorld } from './story-world';

interface Mine {
  createClient: (options: ClientOptions<GameContract>) => ReturnType<typeof connect<GameContract>>;
  mount: HTMLElement;
  pause(isPaused: boolean): void;
  putPlayer(spot: Spot): void;
  say(text: string): void;
}

async function page({ createClient, mount, pause, putPlayer, say }: Mine) {
  // ---- playing ----
  const client = createClient({ contract, arrivalMarker: 'arrivalMarker' });  // the option only when the game has such an item
  await client.players.guest();
  const save = await client.saves.latestOrNew();

  /** What waits to be told: what is not finished, and what plays on arrival here. */
  function waiting(): Story<typeof contract>[] {
    const open = save.openStories().filter(s => !s.loops);  // for those that repeat see below
    const here = save.stories().filter(s => !s.loops && !(s.once && s.seen));
    return [...open, ...here.filter(s => !open.some(o => o.resourceId === s.resourceId))];
  }

  async function tell(stories: readonly Story<typeof contract>[]): Promise<void> {
    if (!stories.length) return;
    pause(true);                                       // your own game: nobody walks, and no `enterPlace`
    mount.hidden = false;
    let hasTravelled = false;
    for (const story of stories) {
      const { changes, travel, error } = await playStory(save, story, { mount, onChoiceFailed: reason => say(reason.message) });
      if (error) say(error.message);                   // the game goes on without the story
      for (const { key, name, delta } of changes) {
        if (!key || !(key in contract.stories)) say(`${delta > 0 ? '+' : ''}${delta} ${name}`);  // a next story is in there too
      }
      if (travel?.reason) say(travel.reason.message);  // the trip was refused: the player is where they were
      else if (travel) {
        if (!travel.placeRead) await save.catchUp().catch(() => undefined);  // the new place could not be read: once more
        const spot = travel.spot ?? save.arrivalSpot() ?? { x: 0, y: 0 };
        putPlayer(spot);
        save.savePosition(spot);
        hasTravelled = true;
        break;                                         // the rest of the list was about the old place
      }
    }
    mount.hidden = true;
    pause(false);
    if (hasTravelled) await tell(waiting());
  }

  async function act(action: ActionKey<typeof contract>) {
    const result = await save.run(action);
    await tell(result.place ? waiting() : result.stories);
  }

  void tell(waiting());                                // after opening a save
  // ---- end ----
  return { save, act };
}

function walking({ save, layout, spots, putPlayer }: { save: Save<GameContract>; layout: readonly PlaceLayout<GameContract>[]; spots: Map<string, Spot>; putPlayer(): void }) {
  const here = () => layout.find(p => p.id === save.place?.id);
  // ---- walking ----
  function arrive(travel: NonNullable<StoryOutcome<typeof contract>['travel']>) {   // when it has no `reason`
    const place = here();
    if (!place) return;                                // newer than `layout`: open the save again
    const spot = travel.spot ?? { x: 0, y: 0 };
    spots.set(place.id, spot);
    putPlayer();                                       // as above: it converts the spot, and calls `walk.reset(place)`
    save.savePosition(spot);
  }
  // ---- end ----
  return arrive;
}

export function repeating({ save, background }: { save: Save<GameContract>; background: HTMLElement }) {
  // ---- repeating ----
  const leaving = new AbortController();
  for (const s of [...save.openStories(), ...save.stories()]) if (s.loops) void playStory(save, s, { mount: background, signal: leaving.signal });
  // ---- end ----
}

function own({ save, draw, say }: { save: Save<GameContract>; draw(doc: unknown, meta: StoryDoc['meta']): Promise<StoryPick | undefined>; say(text: string): void }) {
  // ---- drawing ----
  async function tellByHand(story: Story<typeof contract>): Promise<void> {
    const read = await save.storyDocument(story);
    if (!read) return void (await save.markStorySeen(story));  // nobody wrote it yet
    await save.beginStory(story);                      // 1. before the first picture
    const pick = await draw(read.doc, read.meta);      // 2. yours: the choice that the player made, if any
    if (!storyHasChoices(read.doc)) return void (await save.markStorySeen(story));  // 3a. played to its end
    if (!pick) return;                                 // closed without a choice: it stays in `openStories`
    const result = await save.chooseStory(story, pick);  // 3b. finishes the story on the server
    if (result.status === 'failed') return say(result.reason!.message);
    const { next, travelTo, replay, resent } = result;
    if (next && !next.empty) return tellByHand(next);
    if (next) await save.markStorySeen(next);          // there is nothing in it to show
    if (travelTo && (!replay || resent)) {             // 4. the choice alone moves nobody
      const trip = await save.travelTo(travelTo);
      if (trip.status === 'failed') return say(trip.reason!.message);
      // Now put the player at `save.arrivalSpot()`, as above.
    }
  }

  /** The choices of a story, as `chooseStory` takes them. */
  function picksOf(doc: any): StoryPick[] {
    const kinds = ['award', 'nextStory', 'travel'] as const;
    return doc.layers.flatMap((layer: any, layerIndex: number) =>
      layer.type !== 2 || ![1, 4].includes(layer.text?.actionsType ?? 1)   // 1: the player chooses. 4: it goes on by itself at its end
        ? []
        : (layer.actions ?? []).map((action: any, actionIndex: number) => {
            const kind = kinds[action.kind ?? 0];
            return { layerIndex, actionIndex, kind, targetId: kind === 'travel' ? action.locationNodeId : action.resourceLvlId };
          }),
    );
  }
  // ---- end ----
  return { tellByHand, picksOf };
}

const here = dirname(fileURLToPath(import.meta.url));
const dedent = (text: string): string => text.replace(/^ {2}/gm, '').trim();

it.each(['playing', 'walking', 'repeating', 'drawing'])('the README has the text of the example "%s"', name => {
  const [, text] = new RegExp(`// ---- ${name} ----\\n([^]*?)\\n *// ---- end ----`).exec(readFileSync(join(here, 'example-stories.test.ts'), 'utf8'))!;
  const blocks = [...readFileSync(join(here, '../../README.md'), 'utf8').matchAll(/```ts\n([^]*?)\n *```/g)].map(([, code]) => (/^ {2}\S/.test(code) ? dedent(code) : code).replace(/^import .*\n/gm, '').trim());
  expect(blocks).toContain(dedent(text));
});

const CHOOSE = 'POST /StoryChoices/choose';
const TRIP = 'POST /Processes';
const recorded = (id: number): string => `POST /Inventories/add/${PLAYER}/${id}/1`;
const arrival = [CHOOSE, TRIP, ...['Inventories', 'Stories', 'LocationStories'].map(what => `GET /${what}/forLocation/${LAB}`)];

beforeAll(() => defineFakePlayer(() => undefined));
beforeEach(() => document.body.replaceChildren());

async function world() {
  const w = await storyWorld();
  const mount = document.body.appendChild(document.createElement('div'));
  const said: string[] = [];
  const mine = {
    createClient: (options: ClientOptions<GameContract>) => connect({ ...options, baseUrl: BASE, storage: memoryStorage(), fetch: w.s.impl }),
    mount, pause: vi.fn(), putPlayer: vi.fn(), say: (text: string) => void said.push(text),
  };
  const routes = (): string[] => w.s.calls.map(c => c.route).filter(route => !route.startsWith('PUT /GameState/1/position'));
  /** Plays the story that is on the stage up to its choices, and takes one. */
  const choose = async (id: number, actionIndex: number) => {
    const player = await vi.waitFor(() => {
      const found = mount.querySelector<FakePlayer>(`mb-timeline-player[resource-id="${id}"]`);
      if (!found) throw new Error(`${id} is not on the stage`);
      return found;
    });
    player.start();
    player.cards();
    player.pick(1, actionIndex);
    return player;
  };
  return { ...w, mine, mount, said, routes, choose };
}

it.each([['at once', false], ['by way of the next story', true]])('playing: a story leads to another place %s, the player is put at the marker, and what plays there comes next', async (_, isLong) => {
  const w = await world();
  w.s.calls.length = 0;
  const { save } = await page(w.mine);
  const opened = w.routes().length;
  expect([w.mount.hidden, w.mine.pause.mock.calls]).toEqual([false, [[true]]]);
  await w.choose(DISTRESS, isLong ? 1 : 2);
  if (isLong) await w.choose(WAY_BACK, 0);
  const log = await w.choose(LOG, 0);
  await vi.waitFor(() => expect(log.picture).toBe('playing'));
  log.end();
  await vi.waitFor(() => expect([w.mount.hidden, w.mount.childNodes.length]).toEqual([true, 0]));
  expect(save.place?.id).toBe(String(NODES[LAB]));
  expect(w.mine.putPlayer.mock.calls).toEqual([[expect.objectContaining({ x: 3, y: -4, z: 0, yaw: 90 })]]);
  expect([w.said, save.openStories(), save.position]).toMatchObject([['+2 Scrap'], [], { x: 3, y: -4 }]);
  expect(w.mine.pause.mock.calls).toEqual([[true], [false], [true], [false]]);
  expect(w.routes().slice(opened)).toEqual([recorded(DISTRESS), ...(isLong ? [CHOOSE] : []), ...arrival, recorded(LOG), CHOOSE]);
});

it('walking: the player is put at the spot of the place it led to, and that is saved', async () => {
  const w = await world();
  const client = w.mine.createClient({ contract });
  await client.players.guest();
  const save = await client.saves.latestOrNew();
  const putPlayer = vi.fn();
  const spots = new Map<string, Spot>();
  const arrive = walking({ save, layout: await save.layout(), spots, putPlayer });
  arrive({ place: save.place!, placeRead: true, stories: [], spot: { x: 1, y: 2, z: 0, yaw: 0, scale: 1, mirror: false } });
  expect([spots.get(save.place!.id!), save.position]).toMatchObject([{ x: 1, y: 2 }, { x: 1, y: 2 }]);
  arrive({ place: save.place!, placeRead: true, stories: [] });
  expect(putPlayer).toHaveBeenCalledTimes(2);
  expect(save.position).toMatchObject({ x: 0, y: 0 });
});

it('drawing: the same way, with the core calls only', async () => {
  const w = await world();
  const client = w.mine.createClient({ contract, arrivalMarker: 'arrivalMarker' });
  await client.players.guest();
  const save = await client.saves.latestOrNew();
  const kinds: StoryPick['kind'][] = ['nextStory', 'travel'];
  const drawn: unknown[] = [];
  const { tellByHand, picksOf } = own({ save, say: w.mine.say, draw: async doc => (drawn.push(doc), picksOf(doc).find(p => p.kind === kinds[0] && kinds.shift())) });
  w.s.calls.length = 0;
  await tellByHand(save.stories()[0]);
  expect(w.routes()).toEqual([recorded(DISTRESS), CHOOSE, ...arrival]);
  expect(drawn).toEqual([docs[DISTRESS], expect.objectContaining({ v: 1 })]);
  expect([save.arrivalSpot()?.x, save.openStories(), w.said]).toEqual([3, [], []]);
  expect(picksOf({ layers: [{ type: 2, text: { actionsType: 4 }, actions: [{ kind: 1, resourceLvlId: 8 }] }, { type: 2, text: { actionsType: 3 }, actions: [{}] } ] } as Row)).toEqual([
    { layerIndex: 0, actionIndex: 0, kind: 'nextStory', targetId: 8 },
  ]);
  const [log] = save.stories();
  w.s.calls.length = 0;
  await tellByHand(log); // closed without a choice
  expect([w.routes(), save.openStories().map(s => s.key)]).toEqual([[recorded(LOG)], ['captainsLog']]);
});
