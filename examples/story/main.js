// Plays the stories of a game in a plain page, and writes down what each call gave. Everything is in README.md beside this file.
const query = new URLSearchParams(location.search);
const CONFIG = {
  contract: query.get('game') ?? './multibit.contract.json', // game 3553, "Night Train to the Border"
  api: query.get('api') ?? undefined, // the hosted API when it is left out
  marker: query.get('marker') ?? undefined, // the key of the arrival marker, when the game has one
};

const el = id => document.getElementById(id);
let save;
let client;
let busy = false;
let requests = 0; // of the SDK; the pictures and sounds that the player loads are not in it

// ---- the log: one line of JSON for each call ----

window.__log = [];
function log(call, entry) {
  const line = { call, ...entry };
  window.__log.push(line);
  el('log').append(`${JSON.stringify(line)}\n`);
  el('log').scrollTop = el('log').scrollHeight;
}
const changesOf = changes => changes.map(({ key, name, delta }) => ({ key, name, delta }));
const errorOf = ({ kind, code, message }) => ({ kind, code, message });

/** What the page shows of a result. Only what is there, so that a line stays short. */
function resultOf({ status, changes, stories, place, reason }) {
  return {
    status,
    ...(changes.length && { changes: changesOf(changes) }),
    ...(stories.length && { stories: stories.map(s => s.name) }),
    ...(place && { place: place.name }),
    ...(reason && { reason }),
  };
}

function outcomeOf({ ended, reason, played, changes, changesUnknown, ungranted, travel, error }) {
  return {
    ended,
    ...(reason && { reason }),
    played: played.map(s => s.name),
    changes: changesOf(changes),
    ...(changesUnknown && { changesUnknown }),
    ...(ungranted && { ungranted: ungranted.map(({ story, pick }) => ({ story: story.name, kind: pick.kind })) }),
    ...(travel && { travel: { place: travel.place.name, spot: travel.spot, placeRead: travel.placeRead, stories: travel.stories.map(s => s.name), reason: travel.reason } }),
    ...(error && { error }),
  };
}

// ---- calls ----

/** One call at a time. Its line in the log has how many requests the SDK made for it. */
async function act(call, make, read = resultOf) {
  if (busy) return undefined;
  busy = true;
  draw();
  const before = requests;
  try {
    const result = await make();
    const entry = read(result);
    log(call, { ...entry, requests: requests - before });
    el('message').textContent = (entry.reason ?? entry.error)?.message ?? '';
    return result;
  } catch (e) {
    log(call, { threw: errorOf(e), requests: requests - before });
    el('message').textContent = e.message;
    return undefined;
  } finally {
    busy = false;
    draw();
  }
}

async function play(story) {
  const closing = new AbortController();
  const mount = el('story');
  mount.hidden = el('close').hidden = false;
  el('close').onclick = () => closing.abort(); // the only end of a story that repeats for ever
  const outcome = await act(`playStory ${story.name}`, () => MultiBitStory.playStory(save, story, { mount, signal: closing.signal, onChoiceFailed: failed => (el('message').textContent = failed.message) }), outcomeOf);
  mount.hidden = el('close').hidden = true;
  const travel = outcome?.travel;
  // A page with a player that walks puts them at the spot here. This one only tells the game.
  if (travel?.spot && !travel.reason) save.savePosition(travel.spot);
}

async function start(open) {
  const opened = await act('open a save', open, ({ id, place }) => ({ save: id, place: place?.name }));
  if (!opened) return;
  save = opened;
  draw();
}

// ---- drawing ----

function button(text, onclick, reason) {
  const b = document.createElement('button');
  return Object.assign(b, { textContent: text, onclick, disabled: busy || !!reason, title: reason?.message ?? '' });
}

function lines(id, items) {
  el(id).replaceChildren(
    ...items.map(parts => {
      const li = document.createElement('li');
      li.append(...parts);
      return li;
    }),
  );
}

function draw() {
  el('reset').disabled = busy;
  if (!save) return;
  const { actions, navs } = client.contract;
  el('place').textContent = save.place?.name ?? '';
  el('navs').replaceChildren(
    ...save.navs().map(nav => button(nav.toName ? `${nav.name} (to ${nav.toName})` : nav.name, () => act(`travel ${nav.name}`, () => save.travel(nav)), nav.reason)),
  );
  const told = s => [s.once && 'first visit only', s.loops && 'repeats', s.seen && 'seen'].filter(Boolean).join(', ');
  lines('stories', save.stories().map(s => [`${s.name} ${told(s) && `(${told(s)})`} `, button(`Play ${s.name}`, () => play(s))]));
  lines('open', save.openStories().map(s => [`${s.name} `, button(`Play ${s.name}`, () => play(s))]));
  el('actions').replaceChildren(
    ...save.available().filter(({ action }) => !(action in navs)).map(({ action }) =>
      button(`${actions[action].name}: ${actions[action].on}`, () => act(`run ${action}`, () => save.run(action))),
    ),
    ...save.processes.filter(p => p.due).map(p => button(`Collect ${p.name}`, () => act(`collect ${p.name}`, () => save.collect(p.id)))),
  );
  lines('bag', save.inventory.list().map(i => [`${i.name} x${i.quantity}`]));
}

// ---- start ----

try {
  const answer = await fetch(CONFIG.contract);
  if (!answer.ok) throw new Error(`There is no contract at ${CONFIG.contract}. README.md says how to make one.`);
  const contract = await answer.json();
  client = MultiBit.createClient({
    contract,
    ...(CONFIG.api && { baseUrl: CONFIG.api }),
    ...(CONFIG.marker && { arrivalMarker: CONFIG.marker }),
    fetch: (...request) => (requests++, fetch(...request)),
  });
  el('title').textContent = contract.name;
  el('reset').onclick = () => start(() => (save ? client.saves.reset(save.id) : client.saves.latestOrNew()));
  await client.players.guest();
  await start(() => client.saves.latestOrNew());
  setInterval(() => save?.processes.length && !busy && draw(), 1000); // time passing is told by nobody
} catch (e) {
  log('start', { threw: errorOf(e) });
  el('title').textContent = 'Could not start the game';
  el('message').textContent = e.message;
}
