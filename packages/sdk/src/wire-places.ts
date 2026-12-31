// Wire -> domain mapping for maps, their places and the stories told there.

import type { LocationStory, PlaceNode, PlaceScene, StoryChoiceAnswer, StoryChoiceRequest, StoryDoc, StoryMeta } from './domain';
import { BackendError } from './errors';
import { PLAY_TIMEOUT_MS, type RemoteHttp } from './http';
import { mapInventory, mapPosition } from './wire';
import { compact, isWire, list, num, optBool, optNum, optStr, type Wire } from './wire-util';

/** `nodeType` of a place on the map that always is the same location; the others pick one at random. */
export const FIXED_LOCATION = 2;

const wires = (v: unknown): Wire[] => list(v).filter(isWire);

async function readList(http: RemoteHttp, path: string): Promise<Wire[]> {
  const raw = await http.send<unknown>({ method: 'GET', path, timeoutMs: PLAY_TIMEOUT_MS });
  if (raw !== undefined && !Array.isArray(raw)) throw new BackendError('invalid-response', 'The API did not return a list.');
  return wires(raw);
}

/** Ids of the game's maps. Needs a signed-in player, any player. */
export const readMapIds = async (http: RemoteHttp, gameId: number): Promise<number[]> =>
  (await readList(http, `/LocationMaps/forGame/${gameId}`)).map(m => num(m.locationMapId)).filter(id => id > 0);

/** The places on a map. With the token of an open save, each also has its row in that save, once there is one. */
export const readNodes = async (http: RemoteHttp, mapId: number): Promise<PlaceNode[]> =>
  (await readList(http, `/LocationNodes/forMap/${mapId}`)).map(n => {
    const isFixed = n.nodeType === FIXED_LOCATION;
    const size = { x: num(n.sizeX), y: num(n.sizeY), z: num(n.sizeZ) };
    return compact({
      nodeId: num(n.locationNodeId),
      isFixed,
      resourceId: isFixed ? optNum(n.resourceId) : undefined,
      name: optStr(n.name),
      origin: { x: num(n.originX), y: num(n.originY), z: num(n.originZ) },
      yaw: num(n.yaw),
      size: size.x && size.y && size.z ? size : undefined,
      imgPath: optStr(n.imgPath) || undefined,
      inventory: isWire(n.invItem) ? mapInventory(n.invItem) : undefined,
    });
  });

export const readStoryDocs = async (http: RemoteHttp, placeGuid: string): Promise<StoryDoc[]> =>
  (await readList(http, `/Stories/forLocation/${encodeURIComponent(placeGuid)}`)).map(mapStory);

/** One story by the id of its component. Undefined when nobody wrote it. */
export async function readStory(http: RemoteHttp, resourceId: number): Promise<StoryDoc | undefined> {
  try {
    const raw = await http.sendRequired<unknown>({ method: 'GET', path: `/Stories/forResource/${resourceId}`, timeoutMs: PLAY_TIMEOUT_MS });
    if (!isWire(raw)) throw new BackendError('invalid-response', 'The API returned an invalid story.');
    return mapStory(raw);
  } catch (e) {
    if (e instanceof BackendError && e.code === 'story_not_found') return undefined;
    throw e;
  }
}

/** The server has no code for a story that was edited while it was shown, only this text. */
const STORY_CHANGED = /^This story changed/;

export async function sendStoryChoice(http: RemoteHttp, body: StoryChoiceRequest): Promise<StoryChoiceAnswer> {
  let raw: unknown;
  try {
    raw = await http.sendRequired<unknown>({ method: 'POST', path: '/StoryChoices/choose', body, timeoutMs: PLAY_TIMEOUT_MS });
  } catch (e) {
    if (!(e instanceof BackendError) || e.kind !== 'rejected' || e.code || !STORY_CHANGED.test(e.message)) throw e;
    throw new BackendError('rejected', e.message, { status: e.status, code: 'story_changed' });
  }
  if (!isWire(raw)) throw new BackendError('invalid-response', 'The API returned an invalid story choice.');
  const { nextStory: next } = raw;
  return compact({
    awarded: raw.awarded === true,
    replay: raw.replay === true,
    changes: list(raw.inventories).map(row => compact({ ...mapInventory(row), leveledUpTo: optNum((row as Wire).leveledUpTo) })),
    next: isWire(next)
      ? compact({ resourceId: num(next.resourceId), inventoryGuid: optStr(next.inventoryGuid), layerCount: optNum(next.layerCount) })
      : undefined,
    travelNodeId: optNum(raw.travelNodeId),
  });
}

const mapStory = (s: Wire): StoryDoc => ({ resourceId: num(s.resourceId), doc: parse(s.doc), meta: mapStoryMeta(s) });

/** What the built-in player takes from the row of a story (its `metaFromStory`): 0 and false are set, null is not. */
const mapStoryMeta = (s: Wire): StoryMeta =>
  compact({
    storyAspectRatio: optNum(s.storyAspectRatio),
    stageFit: optNum(s.stageFit),
    blockTaps: optBool(s.blockTaps),
    addBg: optBool(s.addBg),
    overlayBg: optStr(s.overlayBg),
    hSkip: s.hSkip ? 1 : undefined,
    hTime: s.hTime ? 1 : undefined,
    layer: optNum(s.layer),
    sceneAnchored: optBool(s.sceneAnchored),
    loopMode: optNum(s.loopMode),
    loopCount: optNum(s.loopCount),
    exclusive: optBool(s.exclusive),
  });

/** Stories that play on arrival, in the game's order. One that nobody wrote yet is left out: there is nothing to play. */
export const readLocationStories = async (http: RemoteHttp, placeGuid: string): Promise<LocationStory[]> =>
  (await readList(http, `/LocationStories/forLocation/${encodeURIComponent(placeGuid)}`))
    .filter(s => s.autoPlay !== false && s.hasStory !== false)
    .map(s => ({
      resourceId: num(s.resourceId),
      name: optStr(s.resourceName) ?? '',
      once: num(s.maxShows) >= 1,
      loops: s.loopMode === 1 || (s.loopMode === 2 && num(s.loopCount) >= 2),
    }));

export function mapScene(raw: unknown): PlaceScene {
  if (!isWire(raw)) throw new BackendError('invalid-response', 'The API returned an invalid scene.');
  return compact({
    resourceId: num(raw.resourceId),
    name: optStr(raw.nodeName) ?? optStr(raw.resourceName) ?? '',
    imgPath: optStr(raw.backgroundUrl),
    items: wires(raw.items).map(i =>
      compact({
        resourceId: num(i.resourceId),
        name: optStr(i.name),
        quantity: num(i.quantity),
        imgPath: optStr(i.imgPath),
        startRscId: optNum(i.startResourceId),
        ...mapPosition({ ...i, rot: i.rotation, sc: i.scale, fx: i.flipX }), // a scene has other names for them
      }),
    ),
  });
}

export const mapIdOf = (raw: unknown): number => {
  const id = isWire(raw) ? optNum(raw.locationMapId) : undefined;
  if (id === undefined) throw new BackendError('invalid-response', 'The API returned an invalid map.');
  return id;
};

function parse(doc: unknown): unknown {
  try {
    return typeof doc === 'string' ? JSON.parse(doc) : undefined;
  } catch {
    return undefined; // a broken document must not hide the other stories
  }
}
