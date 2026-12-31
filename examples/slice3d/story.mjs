// The part of the slice with stories: what a page does that draws them itself, by the core calls of the SDK alone. A page that lets the
// SDK play them needs none of this: see `playStory` in the README of the SDK.

/** The content, by the names that the header of slice.mjs gives. */
export const STORIES = { distressCall: 'Distress Call', theWayBack: 'The Way Back', captainsLog: "Captain's Log" };
export const MARKER = { key: 'arrivalMarker', name: 'Arrival Marker' };
export const MARKER_SPOT = { x: 3, y: -4, z: 0, yaw: 90 };

/** What a game lacks of it, in words. One that lacks all of it is played without stories. */
export function storyPieces(contract) {
  const wanted = [
    ...Object.entries(STORIES).map(([key, name]) => [contract.stories?.[key], `the story "${name}" (${key})`]),
    [contract.resources?.[MARKER.key], `the item "${MARKER.name}" (${MARKER.key})`],
  ];
  const missing = wanted.filter(([has]) => !has).map(([, words]) => words);
  return { missing, hasNone: missing.length === wanted.length };
}

/** The most requests of each step, without those that save the position. The tests play the same steps and expect exactly these. */
export const STORY_REQUESTS = {
  begin: 1, // the story of the first visit is recorded
  next: 1, // the choice; both documents came with the place
  travel: 3, // the choice, the trip, and what stands there: the rest of the place was read ahead
  award: 2, // recorded, and the choice
};

const KINDS = ['award', 'nextStory', 'travel'];

/** The choices of a story, as `chooseStory` takes them: those of a text that asks for one (type 1, or not written). */
export function picksOf(doc) {
  return doc.layers.flatMap((layer, layerIndex) =>
    layer.type !== 2 || (layer.text?.actionsType ?? 1) !== 1
      ? []
      : (layer.actions ?? []).map(({ kind = 0, resourceLvlId, locationNodeId }, actionIndex) => ({
          layerIndex, actionIndex, kind: KINDS[kind], targetId: kind === 2 ? locationNodeId : resourceLvlId,
        })),
  );
}

async function pickOf(save, story, kind) {
  const read = await save.storyDocument(story);
  const pick = read && picksOf(read.doc).find(p => p.kind === kind);
  if (!pick) throw new Error(`the story "${story.name}" has no choice of the kind ${kind}`);
  return pick;
}

function arrivalStory(save, key) {
  const story = save.stories().find(s => s.key === key);
  if (!story) throw new Error(`the story "${STORIES[key]}" does not play on arrival here`);
  return story;
}

const spotOf = placement => placement && { x: placement.x, y: placement.y, z: placement.z, yaw: placement.yaw };
const openKeys = save => save.openStories().map(s => s.key);
const seenOf = (save, key) => save.stories().find(s => s.key === key)?.seen;

/** In the form of the steps in slice.mjs: a title, which of the numbers above holds, and what is done. `run` has `save` and `page`. */
export const STORY_STEPS = [
  ['A story begins', 'begin', async (check, run) => {
    const { save } = run;
    const story = (run.story = arrivalStory(save, 'distressCall'));
    check.same('plays on the first visit only', [story.once, story.seen], [true, false]);
    check.same('open before', openKeys(save), []);
    check.awarded('begin', await save.beginStory(story)); // before the first picture, or its choices give nothing
    check.awarded('begin again', await save.beginStory(story));
    check.same('open', openKeys(save), ['distressCall']);
    check.same('kinds of choices', picksOf((await save.storyDocument(story)).doc).map(p => p.kind).sort(), ['award', 'nextStory', 'travel']);
    return '"Distress Call" is recorded once, and open';
  }],

  ['A choice leads to the next story', 'next', async (check, run) => {
    const { save, story } = run;
    const result = await save.chooseStory(story, await pickOf(save, story, 'nextStory'));
    check.awarded('choice', result);
    check.same('it counted', [result.awarded, result.replay], [true, false]);
    check.same('next', [result.next?.key, result.next?.granted, result.next?.empty], ['theWayBack', true, false]);
    if (!result.next) throw new Error('there is no next story to go on with');
    check.same('the first is seen', seenOf(save, 'distressCall'), true); // the server did that, with the choice
    check.awarded('begin the next', await save.beginStory(result.next));
    check.same('open', openKeys(save), ['theWayBack']);
    run.story = result.next;
    return '"The Way Back" was given, and its document was there already';
  }],

  ['A choice leads to another place', 'travel', async (check, run) => {
    const { save, page, story } = run;
    const result = await save.chooseStory(story, await pickOf(save, story, 'travel'));
    check.awarded('choice', result);
    check.same('open', openKeys(save), []);
    const { travelTo } = result;
    if (!travelTo || result.replay) throw new Error('the choice leads nowhere');
    const before = save.place?.id;
    check.same('it leads somewhere else', travelTo.id !== before, true);
    const trip = await save.travelTo(travelTo); // the choice alone moves nobody
    check.awarded('trip', trip);
    check.same('place', [save.place?.id, save.placeRead()], [travelTo.id, true]);
    const spot = save.arrivalSpot();
    check.same('where the marker stands', spotOf(spot), MARKER_SPOT);
    if (spot) page.arrive(spot);
    await save.whenPrefetched();
    return `in "${save.place?.name}", where the Arrival Marker stands`;
  }],

  ['A choice gives something', 'award', async (check, { save }) => {
    const story = arrivalStory(save, 'captainsLog');
    const had = save.inventory.count('scrap');
    await save.beginStory(story);
    const result = await save.chooseStory(story, await pickOf(save, story, 'award'));
    check.awarded('choice', result);
    check.same('changes', result.changes.map(({ key, delta }) => ({ key, delta })), [{ key: 'scrap', delta: 2 }]);
    check.same('scrap in the bag', save.inventory.count('scrap'), had + 2);
    check.same('open, and seen', [openKeys(save), seenOf(save, 'captainsLog')], [[], true]);
    return '2 Scrap, and the story is finished';
  }],
];
