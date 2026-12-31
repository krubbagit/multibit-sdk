// The 3D world of the tests with stories, for the examples: at the start "Distress Call" plays once, with three choices; one leads to "The
// Way Back", which leads to the Lab. An Arrival Marker stands there, and "Captain's Log" plays once.
import { expect } from 'vitest';
import { generateContract } from '../contract/generate';
import { LOC, PLAYER } from '../rules/__tests__/helpers';
import { game579Scenes } from '../testing/config-fixtures';
import { data } from '../testing/fake-server';
import { LAB, NODES, open, rules, thing, type Row } from '../testing/world3d';

const LORE = 16;
export const [DISTRESS, WAY_BACK, LOG, MARKER, SCRAP, FOAM] = [81001, 81002, 81003, 81004, 81005, 81006];
const component = (resourceId: number, name: string, rscType: number, isUnique = true): Row => ({
  resourceId, name, rscType, isUnique, status: 2, meta: '{}',
  resourceLevels: [{ resourceLevelId: resourceId, resourceId, level: 1, rscType, status: 2, workflows: [], tags: [] }],
});
const raw = rules(true);
raw.resources.push(
  component(DISTRESS, 'Distress Call', LORE), component(WAY_BACK, 'The Way Back', LORE), component(LOG, "Captain's Log", LORE),
  component(MARKER, 'Arrival Marker', 22), component(SCRAP, 'Scrap', 20, false), component(FOAM, 'Spray Foam', 20, false),
);
export const contract = generateContract(raw, game579Scenes);

export const asks = (...actions: Row[]): Row => ({ v: 1, layers: [{ type: 1 }, { type: 2, text: { actionsType: 1 }, actions }] });
const toLab = { kind: 2, locationNodeId: NODES[LAB] };
export const docs: Record<number, Row> = {
  [DISTRESS]: asks({ resourceLvlId: FOAM, amount: 1 }, { kind: 1, resourceLvlId: WAY_BACK }, toLab),
  [WAY_BACK]: asks(toLab),
  [LOG]: asks({ resourceLvlId: SCRAP, amount: 2 }),
};
/** The stories that play on arrival, once, and those that a choice of them leads to. */
const told: Record<string, [number, number[]]> = { [LOC]: [DISTRESS, [WAY_BACK]], [LAB]: [LOG, []] };

/** The server, with the client that `open` made of a contract without stories. */
export async function storyWorld() {
  let made = 0;
  const w = await open([thing('marker', MARKER, { parentInvGuid: LAB, rscType: 22, x: 3, y: -4, z: 0, rot: 90, startRscId: 5 })], {
    routes: world => {
      const give = (resourceLevelId: number, quantity: number): Row => {
        const { rscType } = raw.resources.find((r: Row) => r.resourceId === resourceLevelId);
        const row = thing(`given-${++made}`, resourceLevelId, { rscType, rscId: resourceLevelId, quantity, parentInvGuid: PLAYER });
        world().rows.set(row.inventoryGuid, row);
        return row;
      };
      return {
        'GET /GameConfig/579': () => data(raw),
        ...Object.fromEntries(Object.entries(told).flatMap(([guid, [first, next]]) => [
          [`GET /LocationStories/forLocation/${guid}`, () => data([{ resourceId: first, resourceName: '', hasStory: true, maxShows: 1 }])],
          [`GET /Stories/forLocation/${guid}`, () => data([first, ...next].map(resourceId => ({ resourceId, doc: JSON.stringify(docs[resourceId]) })))],
        ])),
        ...Object.fromEntries([DISTRESS, LOG].map(id => [`POST /Inventories/add/${PLAYER}/${id}/1`, () => data(give(id, 1))])),
        'POST /StoryChoices/choose': call => {
          const { storyResourceId, layerIndex, actionIndex, kind, targetId } = JSON.parse(call.body ?? '');
          const action = docs[storyResourceId].layers[layerIndex].actions[actionIndex];
          expect([kind, targetId]).toEqual([action.kind ?? 0, action.locationNodeId ?? action.resourceLvlId]);
          const row = [...world().rows.values()].find(r => r.resourceLevelId === storyResourceId && r.status === 2);
          if (row) world().rows.set(row.inventoryGuid, { ...row, status: 4 });
          const got: Row | undefined = row && kind !== 2 ? { ...give(targetId, action.amount ?? 1), qtyChg: action.amount ?? 1 } : undefined;
          return data({
            kind, awarded: !!row, replay: !row, inventories: [...(row ? [{ ...row, status: 4 }] : []), ...(got ? [got] : [])],
            ...(kind === 1 && { nextStory: { resourceId: targetId, resourceLevelId: targetId, inventoryGuid: got?.inventoryGuid ?? null, layerCount: 2 } }),
            ...(kind === 2 && { travelNodeId: targetId }),
          });
        },
      };
    },
  });
  return w;
}
