import contract from './multibit.contract.json';

const API = 'https://localhost:7182/api'; // the hosted API is the default when baseUrl is left out

const client = MultiBit.createClient({ contract, baseUrl: API });
const el = id => document.getElementById(id);
const label = key => (contract.actions[key] ? `${contract.actions[key].name}: ${contract.actions[key].on}` : key);

let save;
let busy = false;

function say(result) {
  if (result.reason) el('message').textContent = result.reason.message;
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
}

function button(text, onclick) {
  const b = document.createElement('button');
  Object.assign(b, { textContent: text, onclick, disabled: busy });
  return b;
}

function lines(id, texts) {
  el(id).replaceChildren(...texts.map(t => Object.assign(document.createElement('li'), { textContent: t })));
}

function draw() {
  el('actions').replaceChildren(
    ...save.available().map(({ action }) => button(label(action), () => act(() => save.run(action)))),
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
  setInterval(tick, 1000);
} catch (e) {
  el('title').textContent = 'Could not start the game';
  el('message').textContent = e.message;
}
