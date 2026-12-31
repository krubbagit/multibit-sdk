// The server that the tests of the story calls play against: it does what StoryChoiceHandler and InventoryHandler do.
import { vi } from 'vitest';
import { createClient } from '../client';
import { generateContract } from '../contract/generate';
import type { GameContract } from '../contract/types';
import { EntityStatus } from '../domain';
import type { BackendError } from '../errors';
import type { StoryPick } from '../index';
import { L579, LOC, PLAYER } from '../rules/__tests__/helpers';
import { memoryStorage } from '../storage';
import { game579Raw, game579Scenes } from '../testing/config-fixtures';
import { jsonResponse, type RecordedCall } from '../testing/fake-fetch';
import { BASE, data, server, wireSave, type Routes } from '../testing/fake-server';

export type Row = Record<string, any>;
export const { Active, Completed } = EntityStatus;
export const LORE = 16;
export const QUEST = 14;
export const PLAY_STORY = 17;

const story = (resourceId: number, name: string, workflows: Row[] = []): Row => ({
  resourceId, name, rscType: LORE,
  resourceLevels: [{ resourceLevelId: resourceId + 1000, resourceId, level: 1, rscType: LORE, workflows, tags: [] }],
});
const playStory = (workflowGuid: string, more: Row = {}): Row => ({ workflowGuid, workflowType: PLAY_STORY, name: 'Told', status: 2, durationSecs: 0, autoAward: true, workflowSpecs: [], ...more });
export const [PLAIN, FORK, TOLD, EMPTY, CAPPED, GONE, AID, SOUND] = [77001, 77002, 77003, 77004, 77005, 77006, 77007, 77008];
export const config = structuredClone(game579Raw) as { resources: Row[] };
config.resources.push(
  story(PLAIN, 'Plain'),
  story(FORK, 'Fork'),
  story(TOLD, 'Told', [playStory('told-old', { status: EntityStatus.Deleted }), playStory('told')]),
  story(EMPTY, 'Empty'),
  story(SOUND, 'Sound'),
  story(CAPPED, 'Capped'),
  { ...story(GONE, 'Gone'), resourceLevels: [] },
  { ...story(AID, 'Aid'), rscType: QUEST, resourceLevels: [{ resourceLevelId: AID + 1000, resourceId: AID, level: 1, rscType: QUEST, workflows: [], tags: [] }] },
);
export const contract: GameContract = generateContract(config as never, game579Scenes);
export const levelOf = (resourceId: number): number => resourceId + 1000;
export const [OVERLOOK_NODE, FAR_NODE] = [5342, 9999];

const choice = (...actions: Row[]): Row => ({ type: 2, text: {}, actions });
const FORK_ACTIONS: Row[] = [
  { resourceLvlId: L579.gold, amount: 5 },
  { resourceLvlId: L579.stone },
  { kind: 1, resourceLvlId: levelOf(PLAIN) },
  { kind: 1, resourceLvlId: levelOf(EMPTY) },
  { kind: 1, resourceLvlId: levelOf(CAPPED) },
  { kind: 2, locationNodeId: OVERLOOK_NODE },
  { kind: 2, locationNodeId: FAR_NODE },
  { kind: 1, resourceLvlId: levelOf(FORK) },
  { kind: 1, resourceLvlId: levelOf(SOUND) },
];
export const docs: Record<number, Row | undefined> = {
  [PLAIN]: { v: 1, layers: [{ type: 2, text: {} }] },
  [FORK]: { v: 1, layers: [{ type: 1 }, choice(...FORK_ACTIONS)] },
  [TOLD]: { v: 1, layers: [{ type: 2, text: {} }] },
  [EMPTY]: { v: 1, layers: [] },
  [SOUND]: { v: 1, layers: [], audioTracks: [{ trackId: 1 }] },
  [CAPPED]: { v: 1, layers: [{ type: 1 }] },
};
/** The choice as the page reads it from the document. */
export const pick = (actionIndex: number): StoryPick => {
  const { kind = 0, resourceLvlId, locationNodeId } = FORK_ACTIONS[actionIndex];
  return { layerIndex: 1, actionIndex, kind: (['award', 'nextStory', 'travel'] as const)[kind], targetId: locationNodeId ?? resourceLvlId };
};
export const [GOLD, STONE, NEXT, NEXT_EMPTY, NEXT_CAPPED, TRAVEL, TRAVEL_FAR, NEXT_SAME, NEXT_SOUND] = FORK_ACTIONS.map((_, n) => pick(n));

export const lore = (inventoryGuid: string, resourceId: number, more: Row = {}): Row => ({
  inventoryGuid, resourceLevelId: levelOf(resourceId), rscType: LORE, rscId: resourceId, quantity: 1, parentInvGuid: PLAYER, status: Active, ...more,
});

/** `busy`: refused, nothing done. `lost`: it never got there. `cut`: it was done, and the answer was lost. */
export type Fate = 'busy' | 'lost' | 'cut' | Response;
export const busy = (): Response => jsonResponse(400, { message: 'This save is busy with another action.', code: 'SaveBusy' });
export const CHOOSE = 'POST /StoryChoices/choose';
export const add = (level: number): string => `POST /Inventories/add/${PLAYER}/${level}/1`;
export const put = (guid: string): string => `PUT /Inventories/${guid}`;
export const START = 'POST /Processes';
export const REREAD = ['GET /GameState/1', `GET /Inventories/forLocation/${LOC}`];

export interface Options {
  optimistic?: boolean;
  /** Stories that play on arrival, by component; true for one that plays once. */
  arrival?: [number, boolean][];
  routes?: Routes;
  /** Rows that the start of an automatic action changed, after a choice. */
  swept?: () => Row[];
}

export async function world(rows: Row[] = [], { optimistic = false, arrival = [], routes = {}, swept }: Options = {}) {
  const held = new Map<string, Row>([...wireSave(1).inventory, ...rows].map(r => [r.inventoryGuid, { status: Active, ...r }]));
  const fates: Fate[] = [];
  let made = 0;
  const give = (resourceLevelId: number, count: number): Row => {
    const onto = [...held.values()].find(r => r.resourceLevelId === resourceLevelId && r.parentInvGuid === PLAYER && r.status === Active && r.quantity > 0);
    const known = config.resources.find(r => r.resourceLevels.some((l: Row) => l.resourceLevelId === resourceLevelId))!;
    const row = onto ?? { inventoryGuid: `new-${++made}`, resourceLevelId, rscType: known.rscType, rscId: known.resourceId, parentInvGuid: PLAYER, status: Active, quantity: 0 };
    held.set(row.inventoryGuid, { ...row, quantity: row.quantity + count });
    return held.get(row.inventoryGuid)!;
  };
  const openOf = (resourceId: number): Row[] =>
    [...held.values()].filter(r => r.resourceLevelId === levelOf(resourceId) && r.parentInvGuid === PLAYER && r.quantity > 0 && r.status !== Completed);
  const choose = (body: Row): Response => {
    const action = docs[body.storyResourceId]?.layers[body.layerIndex]?.actions?.[body.actionIndex];
    const kind = action?.kind ?? 0;
    if (!action || kind !== body.kind || (kind === 2 ? action.locationNodeId : action.resourceLvlId) !== body.targetId) {
      return jsonResponse(400, { message: 'This story changed since it loaded. Reload to continue.' });
    }
    const open = openOf(body.storyResourceId);
    for (const row of open) held.set(row.inventoryGuid, { ...row, status: Completed });
    const awarded = open.length > 0;
    const inventories = open.map(r => held.get(r.inventoryGuid)!);
    const target = action.resourceLvlId - 1000;
    let got: Row | undefined;
    if (awarded && kind !== 2 && target !== CAPPED) got = give(action.resourceLvlId, action.amount ?? 1);
    if (got) inventories.push(got);
    if (awarded) {
      for (const row of swept?.() ?? []) {
        held.set(row.inventoryGuid, row);
        inventories.push(row);
      }
    }
    return data({
      kind, awarded, replay: !awarded, inventories,
      ...(kind === 1 && { nextStory: { resourceId: target, resourceLevelId: action.resourceLvlId, inventoryGuid: got?.inventoryGuid ?? null, layerCount: docs[target]?.layers.length ?? null } }),
      ...(kind === 2 && { travelNodeId: action.locationNodeId }),
    });
  };
  const write = (act: (call: RecordedCall) => Response) => (call: RecordedCall): Response => {
    const fate = fates.shift();
    if (fate === 'busy') return busy();
    if (fate === 'lost') throw new Error('offline');
    if (fate instanceof Response) return fate;
    const answer = act(call);
    if (fate === 'cut') throw new Error('offline');
    return answer;
  };
  const bodyOf = (call: RecordedCall): Row => JSON.parse(call.body ?? '{}');
  const state = (): Response => data({ ...wireSave(1), inventory: [...held.values()] });
  const s = server({
    'GET /GameConfig/579': () => data(config),
    'GET /GameState/latestForGame/579': () => data(1),
    'GET /GameState/1': state,
    'GET /Processes/updateProcesses': () => data([]),
    [`GET /LocationStories/forLocation/${LOC}`]: () => data(arrival.map(([resourceId, once]) => ({ resourceId, resourceName: 'x', hasStory: true, ...(once && { maxShows: 1 }) }))),
    [`GET /Stories/forLocation/${LOC}`]: () => data(arrival.map(([resourceId]) => ({ resourceId, doc: JSON.stringify(docs[resourceId]) }))),
    [CHOOSE]: write(call => choose(bodyOf(call))),
    'PUT /Inventories/*': write(call => {
      const { inventoryGuid, status } = bodyOf(call);
      const row = held.get(inventoryGuid)!;
      if (status === Completed && row.status === Active && row.rscType === LORE) held.set(inventoryGuid, { ...row, status });
      return data(held.get(inventoryGuid));
    }),
    ...Object.fromEntries(
      [PLAIN, FORK, TOLD].map(id => [
        add(levelOf(id)),
        write(() => data([...held.values()].find(r => r.resourceLevelId === levelOf(id) && r.parentInvGuid === PLAYER) ?? give(levelOf(id), 1))),
      ]),
    ),
    [START]: write(call => data({ ...bodyOf(call), status: EntityStatus.Awarded, affectedInventory: [{ ...give(L579.gold, 2), qtyChg: 2 }] })),
    ...routes,
  });
  const client = createClient({ contract, baseUrl: BASE, storage: memoryStorage(), fetch: s.impl, optimistic });
  await client.players.guest();
  const save = await client.saves.latestOrNew();
  s.calls.length = 0;
  return {
    ...s, client, save, held, fates, state,
    bodies: (route: string) => s.calls.filter(c => c.route === route).map(c => JSON.parse(c.body ?? '{}')),
    statusOf: (guid: string) => held.get(guid)?.status,
  };
}

export const open = (id: number) => ({ resourceId: id });
export const codeOf = (p: Promise<unknown>): Promise<unknown> => p.then(r => r, (e: BackendError) => [e.kind, e.code]);
/** Runs the clock until the call is over. */
export async function passed<T>(call: Promise<T>): Promise<T> {
  call.catch(() => undefined);
  await vi.advanceTimersByTimeAsync(60_000);
  return call;
}
