// A 3D game from start to end, without a screen: a new guest walks through three places, picks things up, drops, mixes, repairs, uses a
// chest, puts on an air tank, and is still there with everything after a reload. It uses only the public SDK, and counts its requests.
// When the game has the stories below, it then plays them, up to a trip that a choice makes.
//
//   npm run build                          (once, in the root of this repository)
//   npx --no-install multibit contract <id> --format json --api <url> --out contract.json
//   node examples/slice3d/slice.mjs --api <url> --game <id> --contract contract.json
//
// It ends with 0 when all steps passed, 1 when a step failed, and 2 for wrong options, a game without the content below or no connection.
// Each run makes a new guest with a save of its own. It changes nothing in the game. For a server with a certificate of its own set
// NODE_EXTRA_CA_CERTS to that certificate.
//
// The game has to be a 3D game that guests can play, set to Direct Link or higher, with this content. Names matter: the keys of the
// contract are made from them. Metres, z up; positions are relative to their place. All three places are on one map.
//
//   Places        Ship         at 0, 0, 0    size 8 x 6 x 3     the player starts here, with an empty bag
//                 Outside      at 14, 0, 0   size 20 x 20 x 10
//                 Cargo Bay    at 28, 0, 0   size 6 x 8 x 4     turned by 90 degrees
//   Connections   Ship and Outside, Outside and Cargo Bay. None between Ship and Cargo Bay.
//   Character     the stat Air, 90 of 90, and one slot named Tank. Room in the bag for 6 units: 4 Scrap, the Power Cell and the Air Tank
//                 are in it at once. The tokens take no room.
//   In the Ship   1 Power Cell at 1.25, -0.5, 0.9, turned by 30 degrees; a stack of 3 Scrap at -2, 1.5, 0
//   Outside       1 Spray Foam at -3.5, 2.25, 0
//   In the Bay    Crate at 1.5, -2, 0; Foam Mixer at -2, 2, 0, turned by 90 degrees; Breach at 2.75, 0.5, 1.4; Air Valve at -2.75, 0, 1.2;
//                 Radio at 0, -3.5, 0.8; and 1 Scrap without a position
//   Chest         Crate, with room for 10: a stack of 6 Scrap and 1 Air Tank are in it
//   To carry      Spray Foam and Scrap (stacks), Power Cell and Air Tank (unique). The other things stay where they are.
//   Air Tank      fits the slot Tank, and raises the maximum of Air by 60 while it is worn
//   Tokens        Breach Sealed, Cargo Pressurized, Radio Working
//   Actions       all are done at once, and take from the bag and give to it:
//     Mix Foam, of the Foam Mixer          takes 2 Scrap, gives 1 Spray Foam
//     Seal Breach, of the Breach           takes 2 Spray Foam, must not have Breach Sealed, gives it
//     Pressurize, of the Air Valve         needs Breach Sealed and does not take it, must not have Cargo Pressurized, gives it
//     Install Power Cell, of the Radio     takes 1 Power Cell, gives Radio Working
//
// The stories are a part of their own. A game that has none of this is played without them, and the last line says so:
//
//   Arrival Marker   an item that cannot be picked up. One stands Outside at 3, -4, 0, turned by 90 degrees
//   Distress Call    a story of the Cargo Bay that plays on the first visit only. It ends with three choices: 1 Spray Foam, the next story
//                    The Way Back, or a trip Outside
//   The Way Back     a story that ends with a choice of a trip Outside
//   Captain's Log    a story of Outside that plays on the first visit only. It ends with the choice of 2 Scrap
import { readFile } from 'node:fs/promises';
import {
  CannotRun, Check, PLACES, USAGE, byKind, countRequests, createStorage, isSame, isSaving, missingPieces, quietTime, readOptions, savedSoFar, sleep, withoutSecrets,
} from './tools.mjs';
import { MARKER, STORY_REQUESTS, STORY_STEPS, storyPieces } from './story.mjs';

// ---- what is expected ----

const at = (x, y, z, yaw = 0) => ({ x, y, z, yaw });
const thing = (key, spot, quantity = 1) => ({ key, quantity, at: spot });

const LAYOUT = {
  ship: { origin: { x: 0, y: 0, z: 0 }, yaw: 0, size: { x: 8, y: 6, z: 3 } },
  outside: { origin: { x: 14, y: 0, z: 0 }, yaw: 0, size: { x: 20, y: 20, z: 10 } },
  cargoBay: { origin: { x: 28, y: 0, z: 0 }, yaw: 90, size: { x: 6, y: 8, z: 4 } },
};
/** By key, and what has no position first. A thing that is not turned has 0. */
const IN_SHIP = [thing('powerCell', at(1.25, -0.5, 0.9, 30)), thing('scrap', at(-2, 1.5, 0), 3)];
const IN_BAY = [
  thing('airValve', at(-2.75, 0, 1.2)), thing('breach', at(2.75, 0.5, 1.4)), thing('crate', at(1.5, -2, 0)), thing('foamMixer', at(-2, 2, 0, 90)),
  thing('radio', at(0, -3.5, 0.8)), thing('scrap', null),
];
/** In the world of Three.js, where y is the height. */
const POWER_CELL_IN_THREE = { x: 1.25, y: 0.9, z: -0.5, rotationY: -Math.PI / 6 };
const CRATE_IN_THREE = { x: 30, y: 0, z: 1.5 };

const DROPPED = at(0.125, 1.5, 0.75, 45); // where the slice leaves 1 Scrap in the Cargo Bay
const STAND = at(-1.25, 0.5, 0, 180); // where the player is at the reload

const AIR = { value: 90, max: 90 };
const AIR_WITH_TANK = { value: 90, max: 150, base: 90, sources: [{ key: 'airTank', value: 60 }] };
/** The countdown of the page: 2 a second, Outside only. After 5 seconds, after 12 more, and at the Cargo Bay, 417 frames later. */
const PAGE_AIR = { drained: 80, quiet: 56, inBay: 42.1 };

const CRATE_BEFORE = { airTank: 1, scrap: 6 };
const CRATE_AFTER = { scrap: 3 };
const BAG_AT_END = { airTank: 1, breachSealed: 1, cargoPressurized: 1, radioWorking: 1, scrap: 3 };

/**
 * The most requests of each step, without those that save the position, which come by the clock. From reading the SDK, for a game with one map.
 * The rows marked `live` depend on what the server puts in its answers. Runs against a real one gave exactly these numbers.
 */
const MOST_REQUESTS = {
  nothing: 0,
  signIn: 1,
  wake: 13, // live: rules, new save, 3 for the place, the maps, their places, and 3 for each of the two places read ahead
  layout: 0, // live: read already, for reading ahead
  pickUp: 2,
  refusedWay: 3, // live: the step, then the save and its place are read again
  enter: 2, // live: the step, and what stands there; the rest was read ahead
  start: 1,
  pressurize: 19, // live: 1 start; the second client opens the save with 15, starts once, and reads the save and its place again
  chest: 3,
  reload: 15, // live: find and read the save, the rules, 3 for the place, catch up, and 8 to read ahead
};
const QUIET_SECONDS = 12;
const MOST_QUIET_SAVES = 3;
/** How long the server may take to have the position. The SDK waits 5 seconds between two requests, and 10 after one that failed. */
const SAVED_WITHIN_MS = 15_000;

const FPS = 60;
const SPEED = 2; // metres a second
const LEAK = 2; // air a second

// ---- the page: what a 3D game does in each frame ----

/** Positions are those of Three.js. The game loop is that of "Walking from place to place" in the README of the SDK. */
function createPage({ save, layout, sdk, log }) {
  const { fromThree, toThree, trackPlaces } = sdk;
  const here = () => layout.find(place => place.id === save.place?.id);
  const start = toThree(save.position ?? { x: 0, y: 0 }, here());
  const page = {
    save, layout, here,
    walk: trackPlaces(layout, save.place),
    player: { ...start },
    air: AIR.value,
    frames: 0,
    /** The points the player walks to, one after another. */
    route: [],
    /** The answer to the last step into another place. */
    entering: undefined,
    /** How long the log of requests was at the last `savePosition`. */
    savedFrom: 0,

    remember() {
      save.saveClientData({ air: page.air });
      const place = here();
      if (!place || page.walk.place?.id !== place.id) return; // the game does not have the player there yet
      page.savedFrom = log.length;
      save.savePosition(fromThree(page.player, place));
    },

    /** After a trip that a story made: the player stands where the marker of the new place is. */
    arrive(spot) {
      Object.assign(page.player, toThree(spot, here()));
      page.route = [];
      page.walk.reset(here());
      save.savePosition(spot);
    },

    /** Gives the place that the player has just walked into. */
    frame() {
      if (page.walk.place?.key === 'outside') page.air = Math.max(0, page.air - LEAK / FPS);
      moveAlong(page.player, page.route, SPEED / FPS);
      const entered = page.walk.step(page.player);
      if (entered) page.entering = save.enterPlace(entered);
      else if (save.pending === 0 && page.walk.place?.id !== save.place?.id) throw new Error('the game has the player in another place than the page');
      if (++page.frames % FPS === 0) page.remember();
      return entered;
    },

    /** Frames as fast as they can be made, until the player is there or has walked into another place. */
    walkTo(...points) {
      page.route = points;
      for (let n = 0; n < 60 * FPS; n++) {
        const entered = page.frame();
        if (entered || !page.route.length) return entered;
      }
      throw new Error('the player did not arrive within a minute');
    },
  };
  return page;
}

function moveAlong(player, route, step) {
  const [to] = route;
  if (!to) return;
  const [x, z] = [to.x - player.x, to.z - player.z];
  const far = Math.hypot(x, z);
  if (far <= step) {
    Object.assign(player, { x: to.x, z: to.z });
    route.shift();
  } else {
    Object.assign(player, { x: player.x + (x / far) * step, z: player.z + (z / far) * step, rotationY: Math.atan2(-z, x) });
  }
}

// ---- reading a save ----

const turnOf = yaw => ((yaw % 360) + 360) % 360;
const spotOf = ({ x, y, z, yaw }) => at(x, y, z, turnOf(yaw));

/** How many there are of each thing. */
function amounts(items) {
  const all = {};
  for (const { key, name, quantity } of items) if (quantity) all[key ?? name] = (all[key ?? name] ?? 0) + quantity;
  return all;
}
const bagOf = save => amounts(save.inventory.list());

function find(save, where, key) {
  const item = save.inventory.list(where).find(i => i.key === key);
  if (!item) throw new Error(`there is no ${key} ${where === 'place' ? 'at the place' : 'in the bag'}`);
  return item;
}
const crateOf = save => save.inventory.contents(find(save, 'place', 'crate'));

/** Without the marker, which is for the page and not for the player. */
const thingsAt = save =>
  save.inventory.list('place')
    .filter(({ key }) => key !== MARKER.key)
    .map(({ key, name, quantity, placement }) => thing(key ?? name, placement ? spotOf(placement) : null, quantity))
    .sort((a, b) => (a.key === b.key ? Number(!!a.at) - Number(!!b.at) : a.key < b.key ? -1 : 1));

function airOf(save) {
  const { value, max, base, sources } = save.player?.stats?.air ?? {};
  return { value, max, ...(base === undefined ? {} : { base }), ...(sources ? { sources: sources.map(s => ({ key: s.key, value: s.value })) } : {}) };
}
const canStart = (save, action) => save.available().some(a => a.action === action);
const wornOf = save => save.slots().map(slot => ({ key: slot.key, count: slot.count, worn: slot.worn.map(i => i.key) }));

/** Everything that a reload has to bring back, as plain data. */
const stateOf = save => ({ place: save.place?.key, bag: bagOf(save), worn: wornOf(save), air: airOf(save), crate: amounts(crateOf(save)), things: thingsAt(save) });

// ---- the steps ----

/** Each gives in words what happened. `run` keeps what the next steps need. */
const STEPS = [
  ['Sign in', 'signIn', async (check, run) => {
    run.storage = createStorage(run.secrets);
    run.client = run.open('first', run.storage);
    await run.client.players.guest();
    return 'a new guest';
  }],

  ['Wake in the ship', 'wake', async (check, run) => {
    const save = (run.save = await run.client.saves.new());
    save.on('rollback', undone => run.undone.push(undone));
    await save.whenPrefetched(); // so that a step counts its own requests only
    check.same('3D', save.is3d, true);
    check.same('place', save.place?.key, 'ship');
    check.same('air', airOf(save), AIR);
    check.same('bag', bagOf(save), {});
    check.same('saved position and data', [save.position ?? null, save.clientData ?? null], [null, null]);
    return 'in the Ship with 90 of 90 air and an empty bag';
  }],

  ['Read the layout', 'layout', async (check, run) => {
    const { save, sdk } = run;
    const layout = (run.layout = await save.layout());
    const without = Object.keys(PLACES).filter(key => !layout.find(place => place.key === key)?.size);
    if (without.length) throw new CannotRun(missingText(without.map(key => `the size of the place "${PLACES[key]}" (${key})`)));
    for (const [key, expected] of Object.entries(LAYOUT)) {
      const { origin, yaw, size } = layout.find(place => place.key === key);
      check.same(key, { origin, yaw, size }, expected);
    }
    run.page = createPage({ save, layout, sdk, log: run.log });
    return '3 places, with origin, turn and size';
  }],

  ['See the things', 'nothing', async (check, { save, page, sdk }) => {
    check.same('things in the ship', thingsAt(save), IN_SHIP);
    check.same('power cell in Three.js', sdk.toThree(find(save, 'place', 'powerCell').placement, page.here()), POWER_CELL_IN_THREE);
    return 'the Power Cell is 0.9 m above the floor, also in Three.js';
  }],

  ['Pick up', 'pickUp', async (check, { save }) => {
    const [cell, scrap] = await Promise.all([save.pickUp(find(save, 'place', 'powerCell')), save.pickUp(find(save, 'place', 'scrap'))]);
    check.awarded('power cell', cell);
    check.awarded('scrap', scrap);
    check.same('bag', bagOf(save), { powerCell: 1, scrap: 3 });
    check.same('things in the ship', thingsAt(save), []);
    return '1 Power Cell and 3 Scrap, both at once';
  }],

  ['A way that does not exist', 'refusedWay', async (check, { save, page, undone }) => {
    const result = await save.enterPlace(page.layout.find(place => place.key === 'cargoBay'));
    check.same('from the Ship into the Cargo Bay', [result.status, result.reason?.code], ['failed', 'place_not_connected']);
    check.same('place', save.place?.key, 'ship');
    check.same('taken back', undone.splice(0).map(({ call, reason }) => [call, reason.code]), [['enterPlace', 'place_not_connected']]);
    return 'the engine refuses it, and the player is still in the Ship';
  }],

  ['Through the airlock', 'enter', async (check, { save, page }) => {
    const entered = page.walkTo({ x: 8, z: 0 });
    check.same('walked into', entered?.key, 'outside');
    check.same('place shown at once', save.place?.key, 'outside');
    check.same('0.25 m behind the wall, or up to one frame more', page.player.x >= 4.25 && page.player.x < 4.25 + SPEED / FPS + 0.001, true);
    const result = await page.entering;
    check.awarded('entering', result);
    check.same('arrived at', result.place?.key, 'outside');
    await save.whenPrefetched();
    check.same('place', save.place?.key, 'outside');
    return `Outside after ${page.frames} frames`;
  }],

  ['The air drains', 'nothing', async (check, { save, page }) => {
    page.route = [{ x: 10.5, z: 2.25 }];
    for (let n = 0; n < 5 * FPS; n++) page.frame();
    check.same('air of the page', page.air, PAGE_AIR.drained);
    check.same('air of the game', airOf(save), AIR);
    return `${page.air.toFixed(1)} left after 5 seconds of game time; the game still says 90`;
  }],

  ['Quiet time', 'nothing', async (check, run) => {
    const { page, log } = run;
    page.route = [{ x: 10.5, z: 8 }, { x: 16.5, z: 8 }, { x: 16.5, z: 2.25 }, { x: 10.5, z: 2.25 }];
    run.quiet = await quietTime({ seconds: QUIET_SECONDS, frame: page.frame, log, mostSaves: MOST_QUIET_SAVES });
    check.problems.push(...run.quiet.problems);
    check.same('air of the page', page.air, PAGE_AIR.quiet);
    return `${QUIET_SECONDS} seconds of real time and ${run.quiet.frames} frames: ${run.quiet.saves} requests to save, ${run.quiet.others} others`;
  }],

  ['Pick up the foam', 'start', async (check, { save }) => {
    check.awarded('foam', await save.pickUp(find(save, 'place', 'sprayFoam')));
    check.same('bag', bagOf(save), { powerCell: 1, scrap: 3, sprayFoam: 1 });
    return '1 Spray Foam';
  }],

  ['Into the cargo bay', 'enter', async (check, { save, page, sdk }) => {
    const entered = page.walkTo({ x: 26, z: 0 });
    check.same('walked into', entered?.key, 'cargoBay');
    check.awarded('entering', await page.entering);
    await save.whenPrefetched();
    check.same('place', save.place?.key, 'cargoBay');
    page.route = [];
    for (let n = 0; n < FPS; n++) page.frame();
    check.same('air of the page, a second later', page.air, PAGE_AIR.inBay);
    const { x, y, z } = sdk.toThree(find(save, 'place', 'crate').placement, page.here());
    check.same('crate in Three.js', { x, y, z }, CRATE_IN_THREE);
    return `the room is turned by 90 degrees and the Crate is where it should be; ${page.air.toFixed(1)} air, and no less any more`;
  }],

  ['Something without a position', 'nothing', async (check, { save }) => {
    check.same('things in the cargo bay', thingsAt(save), IN_BAY);
    return '1 Scrap lies there without a placement, which is not 0, 0';
  }],

  // The SDK refuses this by its own check; the engine is not asked, so this is no proof of the engine's rule.
  ['Too early', 'nothing', async (check, { save }) => {
    const result = await save.run('airValve.pressurize');
    check.same('Pressurize', [result.status, result.reason?.code], ['failed', 'missing_requirement']);
    return 'Pressurize needs a sealed breach, and nothing was sent';
  }],

  ['Drop at a spot', 'start', async (check, { save, page, sdk }) => {
    const hit = sdk.toThree(DROPPED, page.here()); // as a ray of Three.js gives it
    check.awarded('drop', await save.drop(find(save, 'player', 'scrap'), { quantity: 1, at: sdk.fromThree(hit, page.here()) }));
    check.same('bag', bagOf(save), { powerCell: 1, scrap: 2, sprayFoam: 1 });
    check.same('things in the cargo bay', thingsAt(save), [...IN_BAY, thing('scrap', DROPPED)]);
    return '1 Scrap, 0.75 m above the floor and turned by 45 degrees, beside the one without a position';
  }],

  ['Mix foam', 'start', async (check, { save }) => {
    check.awarded('Mix Foam', await save.run('foamMixer.mixFoam'));
    check.same('bag', bagOf(save), { powerCell: 1, sprayFoam: 2 });
    return '2 Scrap became the second Spray Foam';
  }],

  ['Seal the breach', 'start', async (check, { save }) => {
    check.awarded('Seal Breach', await save.run('breach.sealBreach'));
    check.same('bag', bagOf(save), { breachSealed: 1, powerCell: 1 });
    return 'it took 2 Spray Foam';
  }],

  ['Pressurize, once', 'pressurize', async (check, run) => {
    const { save, log } = run;
    // As another tab that was opened before: same login, same save. It never saves a position or data, so it cannot overwrite those of
    // the first one. There is no call to close a save; it is just not used any more after this step.
    const other = await run.open('second', run.storage.copy()).saves.latestOrNew();
    await other.whenPrefetched();
    check.same('the second client has the same save', other.id === save.id, true);

    check.awarded('Pressurize', await save.run('airValve.pressurize'));
    check.same('bag', bagOf(save), { breachSealed: 1, cargoPressurized: 1, powerCell: 1 });
    check.same('Pressurize is offered again', canStart(save, 'airValve.pressurize'), false);

    check.same('the second client has the old view', canStart(other, 'airValve.pressurize'), true);
    const from = log.length;
    const result = await other.run('airValve.pressurize'); // its own check lets it through, so the engine has to refuse
    check.same('Pressurize from the old view', result.status, 'failed');
    check.same('starts it sent', log.slice(from).filter(({ kind }) => kind === 'POST Processes').length, 1);
    check.same('Cargo Pressurized, read again', bagOf(other).cargoPressurized, 1);
    check.same('requests of the second client that save', log.filter(request => request.who === 'second' && isSaving(request)).length, 0);
    return 'the breach stays sealed; a second client with an old view is refused by the engine';
  }],

  ['Open the chest', 'nothing', async (check, { save }) => {
    check.same('room in the crate', find(save, 'place', 'crate').chest?.cap, 10);
    check.same('crate', amounts(crateOf(save)), CRATE_BEFORE);
    return '6 Scrap and 1 Air Tank, already known';
  }],

  ['Take and put', 'chest', async (check, { save }) => {
    const inCrate = key => crateOf(save).find(i => i.key === key) ?? '';
    check.awarded('take the tank', await save.take(inCrate('airTank')));
    check.awarded('take 4 scrap', await save.take(inCrate('scrap'), { quantity: 4 }));
    check.awarded('put 1 scrap', await save.put(find(save, 'player', 'scrap'), find(save, 'place', 'crate'), { quantity: 1 }));
    check.same('bag', bagOf(save), { airTank: 1, breachSealed: 1, cargoPressurized: 1, powerCell: 1, scrap: 3 });
    check.same('crate', amounts(crateOf(save)), CRATE_AFTER);
    return 'the Air Tank and 4 Scrap out, 1 Scrap back in';
  }],

  ['Put on the air tank', 'start', async (check, { save }) => {
    check.same('air with the tank in the bag', airOf(save), AIR);
    check.awarded('equip', await save.equip(find(save, 'player', 'airTank')));
    check.same('air with the tank on', airOf(save), AIR_WITH_TANK);
    check.same('slots', wornOf(save), [{ key: 'tank', count: 1, worn: ['airTank'] }]);
    return '90 of 90 with it in the bag, 90 of 150 with it on';
  }],

  ['Repair the radio', 'start', async (check, { save }) => {
    check.awarded('Install Power Cell', await save.run('radio.installPowerCell'));
    check.same('bag', bagOf(save), BAG_AT_END);
    return 'the Power Cell is used up, and the game remembers that the radio works';
  }],

  ['Remember', 'nothing', async (check, run) => {
    const { page, log, sdk } = run;
    const { rotationY, ...point } = sdk.toThree(STAND, page.here());
    page.walkTo(point);
    page.player.rotationY = rotationY;
    page.remember();
    const since = Date.now();
    let state = savedSoFar(log, page.savedFrom);
    while (state && !state.isFinal && Date.now() - since < SAVED_WITHIN_MS) {
      await sleep(100);
      state = savedSoFar(log, page.savedFrom);
    }
    if (state) check.problems.push(`position and client data: expected both saved, found ${state.problem}`);
    return 'the server has the position and the air';
  }],

  ['Reload', 'reload', async (check, run) => {
    // Plain copies: from here on nothing of the first client is used but its login.
    const before = JSON.parse(JSON.stringify({ id: run.save.id, air: run.page.air, state: stateOf(run.save) }));
    const client = run.open('reload', run.storage.copy());
    await client.players.guest();
    const save = await client.saves.latestOrNew();
    await save.whenPrefetched();
    const layout = await save.layout();
    const place = layout.find(p => p.id === save.place?.id);
    const expected = { place: 'cargoBay', bag: BAG_AT_END, worn: [{ key: 'tank', count: 1, worn: ['airTank'] }], air: AIR_WITH_TANK, crate: CRATE_AFTER, things: [...IN_BAY, thing('scrap', DROPPED)] };
    const state = stateOf(save);
    for (const part of Object.keys(expected)) {
      check.same(part, state[part], expected[part]);
      check.same(`${part}, as before the reload`, state[part], before.state[part]);
    }
    check.same('the same save', save.id === before.id, true);
    check.same('Pressurize is offered', canStart(save, 'airValve.pressurize'), false);
    check.same('saved air', save.clientData, { air: before.air });
    check.same('saved position', save.position ? spotOf(save.position) : null, STAND);
    const stands = save.position && place && run.sdk.trackPlaces(layout, undefined).step(run.sdk.toThree(save.position, place));
    check.same('the position is in', stands?.key, 'cargoBay');
    save.on('rollback', undone => run.undone.push(undone));
    Object.assign(run, { save, page: createPage({ save, layout, sdk: run.sdk, log: run.log }) }); // the stories go on from here
    return 'place, position, air, bag, worn tank, Crate, the dropped Scrap and the three tokens are all there';
  }],
];

const STEPS_AFTER_STORIES = [
  ['Walk on from there', 'nothing', async (check, { page, save }) => {
    for (let n = 0; n < FPS; n++) check.same('walked into', page.frame()?.key, undefined); // it throws when page and game disagree
    check.same('place', save.place?.key, 'outside');
    return 'the page and the game agree on the place';
  }],
];

const missingText = missing => `This game does not have all that the slice needs. Missing:\n${missing.map(piece => `  - ${piece}`).join('\n')}\nThe header of slice.mjs lists the content.`;

// ---- running ----

async function loadSdk() {
  try {
    const [index, coords, walk] = await Promise.all([import('@multibit/sdk'), import('@multibit/sdk/coords'), import('@multibit/sdk/walk')]);
    return { ...index, ...coords, ...walk };
  } catch (e) {
    if (e.code !== 'ERR_MODULE_NOT_FOUND') throw e;
    throw new CannotRun('The SDK is not built yet. Run `npm install` and `npm run build` in the root of the repository.');
  }
}

async function readContract(file, game) {
  let contract;
  try {
    contract = JSON.parse(await readFile(file, 'utf8'));
  } catch {
    throw new CannotRun('--contract is not a file with JSON in it. Make it with `multibit contract <id> --format json --out <file>`.');
  }
  if (contract?.contractVersion !== 1) throw new CannotRun('--contract is not a contract file of this version of the SDK.');
  if (contract.gameId !== game) throw new CannotRun(`The contract is that of game ${contract.gameId}, not of game ${game}.`);
  const missing = missingPieces(contract);
  const stories = storyPieces(contract);
  if (!stories.hasNone) missing.push(...stories.missing);
  if (missing.length) throw new CannotRun(missingText(missing));
  return { contract, hasStories: !stories.hasNone };
}

/** What an error says, with help for the two that are not about the game. */
function explain(e) {
  if (e.kind === 'unreachable') return `${e.message}. Is the server running? For a certificate of its own set NODE_EXTRA_CA_CERTS.`;
  if (e.status === 429) return 'the server wants fewer requests (429). Wait some minutes, and try again.';
  return [e.kind, e.code, e.status].filter(Boolean).join(', ').concat(e.kind ? ': ' : '', e.message);
}

async function play({ api, game, contract: file }, secrets, say) {
  const { contract, hasStories } = await readContract(file, game);
  const steps = hasStories ? [...STEPS, ...STORY_STEPS, ...STEPS_AFTER_STORIES] : STEPS;
  const most = { ...MOST_REQUESTS, ...STORY_REQUESTS };
  const sdk = await loadSdk();
  const { log, fetchOf } = countRequests(api);
  const run = {
    sdk, log, secrets,
    /** Calls that were shown and did not happen. */
    undone: [],
    open: (who, storage) => sdk.createClient({ contract, baseUrl: api, storage, fetch: fetchOf(who), optimistic: true, places: sdk.within(30), ...(hasStories && { arrivalMarker: MARKER.key }) }),
  };
  let failedAt;
  for (const [i, [title, limit, step]] of steps.entries()) {
    const check = new Check();
    const [from, start] = [log.length, Date.now()];
    let what = '';
    try {
      what = await step(check, run);
    } catch (e) {
      if (e instanceof CannotRun) throw e;
      if (i === 0 && e.kind === 'unreachable') throw new CannotRun(explain(e));
      check.problems.push(explain(e));
    }
    const sent = log.slice(from);
    const saves = sent.filter(isSaving).length;
    if (sent.length - saves > most[limit]) check.problems.push(`requests: expected at most ${most[limit]} besides saving, found ${sent.length - saves}`);
    const mostSaves = 1 + Math.floor((Date.now() - start) / 2000); // the shortest pause of the SDK is 2 seconds
    if (saves > mostSaves) check.problems.push(`requests that save: expected at most ${mostSaves}, found ${saves}`);
    if (run.undone.length) check.problems.push(`taken back: expected nothing, found ${run.undone.map(({ call, reason }) => `${call} (${reason.code})`).join(', ')}`);
    const isOk = !check.problems.length;
    say(`${String(i + 1).padStart(2)}  ${title}${isOk ? `: ${what}` : ''}. Requests: ${sent.length}${sent.length ? ` (${byKind(sent)})` : ''}. ${isOk ? 'ok' : `FAIL: ${check.problems.join('; ')}`}`);
    if (!isOk) {
      failedAt = i + 1;
      break; // later steps build on this one
    }
  }
  say(`\nFrames: ${run.page?.frames ?? 0}. Requests: ${log.length} (${byKind(log)}).`);
  if (run.quiet) say(`In ${QUIET_SECONDS} quiet seconds with ${run.quiet.frames} frames: ${run.quiet.saves} requests to save, ${run.quiet.others} others.`);
  say(failedAt ? `FAILED at step ${failedAt} of ${steps.length}.` : `PASSED: all ${steps.length} steps.`);
  if (!hasStories) say('Without stories: this game has none of those that the header of slice.mjs lists.');
  return failedAt ? 1 : 0;
}

async function main(argv) {
  const secrets = new Set();
  const say = text => console.log(withoutSecrets(text, secrets));
  if (argv.includes('--help')) {
    say(USAGE);
    return 0;
  }
  try {
    return await play(readOptions(argv), secrets, say);
  } catch (e) {
    say(e instanceof CannotRun ? e.message : `The script itself failed: ${e?.message}`);
    return e instanceof CannotRun ? 2 : 1;
  }
}

const code = await main(process.argv.slice(2));
// An open save can still hold a timer. The empty write is over when all lines before it are out.
process.stdout.write('', () => process.exit(code));
