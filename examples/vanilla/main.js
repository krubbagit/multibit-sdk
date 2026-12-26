import contract from './multibit.contract.json';

const API = 'https://localhost:7182/api'; // the hosted API is the default when baseUrl is left out

// 'neighbors' also reads the places the player can go to next. The default, 'lazy', reads only the current one.
const client = MultiBit.createClient({ contract, baseUrl: API, places: 'neighbors' });
const el = id => document.getElementById(id);
const label = key => (contract.actions[key] ? `${contract.actions[key].name}: ${contract.actions[key].on}` : key);

let save;
let busy = false;

function say(result) {
  const arrived = [result.place && `You are at ${result.place.name}.`, ...result.stories.map(s => `Story: ${s.name}.`)].filter(Boolean);
  if (result.reason) el('message').textContent = result.reason.message;
  else if (arrived.length) el('message').textContent = arrived.join(' ');
  else if (result.status === 'active') el('message').textContent = 'Started.';
  else el('message').textContent = result.changes.map(c => `${c.delta > 0 ? '+' : ''}${c.delta} ${c.name}`).join(', ') || 'Done.';
}

/** One request at a time: buttons are off meanwhile, and an error is shown instead of lost. */
async function act(call) {
  busy = true;
  draw();
  try {
    say(await call());
  } catch (e) {
    el('message').textContent = e.message;
  }
  busy = false;
  draw();
  drawAhead();
}

function button(text, onclick) {
  const b = document.createElement('button');
  Object.assign(b, { textContent: text, onclick, disabled: busy });
  return b;
}

/** Where the player can go from here. One that cannot be used now says why. */
function navButton(nav) {
  const b = button(nav.toName ? `${nav.name} (to ${nav.toName})` : nav.name, () => act(() => save.travel(nav)));
  const there = nav.to && save.peek(nav.to); // undefined until it has been read
  if (there) b.title = `There: ${there.items.map(i => i.name).join(', ') || 'nothing'}`;
  if (nav.reason) Object.assign(b, { disabled: true, title: nav.reason.message });
  return b;
}

function lines(id, texts) {
  el(id).replaceChildren(...texts.map(t => Object.assign(document.createElement('li'), { textContent: t })));
}

function draw() {
  el('place').textContent = save.place?.name ?? '';
  el('navs').replaceChildren(...save.navs().map(navButton));
  lines('stories', save.stories().map(s => s.name));
  const actions = save.available().filter(({ action }) => !(action in contract.navs)); // those are the buttons above
  el('actions').replaceChildren(
    ...actions.map(({ action }) => button(label(action), () => act(() => save.run(action)))),
  );
  lines('bag', save.inventory.list().map(i => `${i.name} x${i.quantity}`));
  lines('here', save.inventory.list('place').map(i => `${i.name} x${i.quantity}`));
  drawRunning();
}

function drawRunning() {
  el('running').replaceChildren(
    ...save.processes.map(p => {
      const li = document.createElement('li');
      li.append(`${p.name} ${Math.round(p.progress * 100)}% `);
      if (p.due && p.needsCollect) li.append(button('Collect', () => act(() => save.collect(p.id))));
      return li;
    }),
  );
}

/** Draws again once the next places are known, unless a call is running: that one draws when it is done. */
function drawAhead() {
  void save.whenPrefetched().then(() => busy || draw());
}

/** Redraws timers, and settles what the game does not ask the player to collect. */
function tick() {
  if (busy) return;
  const done = save.processes.find(p => p.due && !p.needsCollect);
  if (done) void act(() => save.collect(done.id));
  else if (save.processes.length) drawRunning();
}

try {
  await client.players.guest();
  save = await client.saves.latestOrNew();
  el('title').textContent = contract.name;
  draw();
  drawAhead();
  setInterval(tick, 1000);
} catch (e) {
  el('title').textContent = 'Could not start the game';
  el('message').textContent = e.message;
}
