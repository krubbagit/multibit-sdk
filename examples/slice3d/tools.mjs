// What slice.mjs needs besides the game: its options, the check of the contract, the counting of requests, and what it prints.
// Nothing here needs the SDK.

/** Ends the run with exit code 2: wrong options, content that the game does not have, or no connection. */
export class CannotRun extends Error {}

export const USAGE = `Usage: node slice.mjs --api <url> --game <id> --contract <file>

  --api <url>        API root, such as https://localhost:7182/api
  --game <id>        a 3D game with the content that the header of slice.mjs lists
  --contract <file>  its contract:
                     npx --no-install multibit contract <id> --format json --api <url> --out <file>`;

export function readOptions(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 2) {
    const name = ['--api', '--game', '--contract'].find(known => known === argv[i])?.slice(2);
    const value = argv[i + 1];
    if (!name) throw new CannotRun(`Option ${i / 2 + 1} is not one of --api, --game and --contract.\n\n${USAGE}`);
    if (!value || value.startsWith('--')) throw new CannotRun(`--${name} needs a value.\n\n${USAGE}`);
    options[name] = value;
  }
  const missing = ['api', 'game', 'contract'].filter(name => !options[name]);
  if (missing.length) throw new CannotRun(`Missing: ${missing.map(name => `--${name}`).join(', ')}.\n\n${USAGE}`);
  if (!/^https?:\/\/[^/@\s]+(\/[^@\s]*)?$/.test(options.api)) throw new CannotRun('--api must be an address that starts with http:// or https://.');
  if (!/^[1-9]\d{0,9}$/.test(options.game)) throw new CannotRun('--game must be a positive whole number.');
  return { api: options.api.replace(/\/+$/, ''), game: Number(options.game), contract: options.contract };
}

// ---- the content ----

export const PLACES = { ship: 'Ship', outside: 'Outside', cargoBay: 'Cargo Bay' };

const ITEMS = {
  sprayFoam: 'Spray Foam', scrap: 'Scrap', powerCell: 'Power Cell', airTank: 'Air Tank', crate: 'Crate', foamMixer: 'Foam Mixer', breach: 'Breach',
  airValve: 'Air Valve', radio: 'Radio', breachSealed: 'Breach Sealed', cargoPressurized: 'Cargo Pressurized', radioWorking: 'Radio Working',
};

/** What each action takes from the bag, what else must be true of the bag, and what it gives. */
const ACTIONS = {
  'foamMixer.mixFoam': { inputs: { scrap: 2 }, requires: {}, outputs: { sprayFoam: 1 } },
  'breach.sealBreach': { inputs: { sprayFoam: 2 }, requires: { breachSealed: '<' }, outputs: { breachSealed: 1 } },
  'airValve.pressurize': { inputs: {}, requires: { breachSealed: '>=', cargoPressurized: '<' }, outputs: { cargoPressurized: 1 } },
  'radio.installPowerCell': { inputs: { powerCell: 1 }, requires: {}, outputs: { radioWorking: 1 } },
};

/** Everything that the contract lacks of what the slice plays with, in words. */
export function missingPieces(contract) {
  const { is3d, places = {}, resources = {}, actions = {}, stats = {}, slots = {} } = contract;
  const missing = is3d ? [] : ['a 3D game: this one is not'];
  for (const [key, name] of Object.entries(PLACES)) if (!places[key]) missing.push(`the place "${name}" (${key})`);
  for (const [key, name] of Object.entries(ITEMS)) if (!resources[key]) missing.push(`the item "${name}" (${key})`);
  if (!stats.air || stats.air.itemOnly) missing.push('the stat "Air" (air) of the player\'s character');
  if (!slots.tank) missing.push('the slot "Tank" (tank)');
  for (const [key, wanted] of Object.entries(ACTIONS)) {
    const action = actions[key];
    if (!action) {
      missing.push(`the action ${key}`);
      continue;
    }
    // One that is about the place, about another level or about chance is another rule.
    const has = (list, resource, more) =>
      list.some(row => row.resource === resource && !row.at && !row.level && !row.chance && !row.kind?.match(/weighted|conditional/) && Object.entries(more).every(([k, v]) => row[k] === v));
    for (const [resource, quantity] of Object.entries(wanted.inputs)) {
      if (!has(action.inputs, resource, { quantity })) missing.push(`${key}: takes ${quantity} ${ITEMS[resource]} from the bag`);
    }
    for (const [resource, op] of Object.entries(wanted.requires)) {
      const rule = op === '<' ? 'must not have' : 'needs';
      if (!has(action.requires, resource, { op, quantity: 1 })) missing.push(`${key}: ${rule} ${ITEMS[resource]} in the bag, and does not take it`);
    }
    for (const [resource, quantity] of Object.entries(wanted.outputs)) {
      if (!has(action.outputs, resource, { quantity })) missing.push(`${key}: gives ${quantity} ${ITEMS[resource]}`);
    }
    if (action.duration || action.needsCollect) missing.push(`${key}: is done at once, with nothing to collect`);
  }
  return missing;
}

// ---- requests ----

/** The one request that a page sends without being asked: where the player stands, and the page's own data. */
const SAVING = 'PUT GameState/position';
export const isSaving = request => request.kind === SAVING;

/** Method and path without the ids in it. */
const kindOf = (path, method) => `${method} ${path.split('/').filter(part => /^[A-Za-z]+$/.test(part)).join('/')}`;

/**
 * Counts what each client sends. An entry is who sent it and its kind; for the saving request also the four things that `savedSoFar`
 * needs of the answer. No id, header or body is kept.
 */
export function countRequests(api, send = fetch) {
  const log = [];
  const fetchOf = who => async (url, init) => {
    const entry = { who, kind: kindOf(String(url).slice(api.length), init?.method ?? 'GET') };
    log.push(entry);
    if (!isSaving(entry)) return send(url, init);
    entry.answer = null; // on its way
    try {
      const response = await send(url, init);
      const body = await response.clone().json().catch(() => undefined);
      const { positionSaved, clientDataSaved } = body?.data ?? {};
      entry.answer = { status: response.status, code: body?.code, positionSaved, clientDataSaved };
      return response;
    } catch (e) {
      entry.answer = {}; // none came
      throw e;
    }
  };
  return { log, fetchOf };
}

/** Such as `POST Processes 2, GET GameState 1`. */
export function byKind(requests) {
  const counts = new Map();
  for (const { kind } of requests) counts.set(kind, (counts.get(kind) ?? 0) + 1);
  return [...counts].map(([kind, n]) => `${kind} ${n}`).join(', ');
}

/**
 * Whether the server has the position and the data of the page. One request can hold only the part that changed, so each part goes by the
 * latest answer that mentions it. `from` is how long the log was at the last `savePosition`: an older answer is about another spot.
 * Gives what is still wrong, or undefined. `isFinal` when waiting does not help.
 */
export function savedSoFar(log, from) {
  const answers = log.filter(isSaving).map(({ answer }) => answer);
  const none = answers.find(answer => [404, 405].includes(answer?.status));
  if (none) {
    return { isFinal: true, problem: `this engine does not keep position and client data (it answered ${none.status}${none.code ? `, ${none.code}` : ''})` };
  }
  if (answers.includes(null)) return { problem: 'no answer yet to the request that saves' };
  const latest = (part, list) => list.filter(isSaving).map(({ answer }) => answer[part]).filter(value => value !== undefined).at(-1);
  const wrong = [['position', latest('positionSaved', log.slice(from))], ['client data', latest('clientDataSaved', log)]].filter(([, isSaved]) => isSaved !== true);
  if (!wrong.length) return undefined;
  const { status, code } = answers.at(-1) ?? {};
  const last = !answers.length ? 'nothing was sent' : status ? `the last answer was ${status}${code ? `, ${code}` : ''}` : 'the last request had no answer';
  return { problem: `${wrong.map(([part, isSaved]) => `${part} ${isSaved === false ? 'refused' : 'not saved'}`).join(', ')}: ${last}` };
}

export const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/**
 * So many seconds of real time, 60 frames in each, as a page draws them. Gives what was sent meanwhile that should not have been: only
 * saving is allowed, and at most every 5 seconds.
 */
export async function quietTime({ seconds, frame, log, mostSaves, wait = sleep, now = () => performance.now() }) {
  const [from, start, frames] = [log.length, now(), seconds * 60];
  for (let n = 1; n <= frames; n++) {
    frame();
    await wait(Math.max(0, start + (n * 1000) / 60 - now()));
  }
  const sent = log.slice(from);
  const others = sent.filter(request => !isSaving(request));
  const saves = sent.length - others.length;
  const problems = others.length ? [`requests in ${frames} frames of quiet time: expected none but saving, found ${byKind(others)}`] : [];
  if (saves > mostSaves) problems.push(`saving in quiet time: expected at most ${mostSaves} requests, found ${saves}`);
  return { frames, saves, others: others.length, problems };
}

// ---- comparing and printing ----

/** Numbers to the millimetre, everything else exactly. */
export function isSame(found, expected) {
  if (typeof found === 'number' && typeof expected === 'number') return Math.abs(found - expected) < 0.0005;
  if (typeof found !== 'object' || typeof expected !== 'object' || !found || !expected) return found === expected;
  const keys = Object.keys(expected);
  return Array.isArray(found) === Array.isArray(expected) && Object.keys(found).length === keys.length && keys.every(key => key in found && isSame(found[key], expected[key]));
}

/** What a step finds wrong. It goes on after a wrong value, so that one run tells all that is wrong in a step. */
export class Check {
  problems = [];
  same(what, found, expected) {
    if (!isSame(found, expected)) this.problems.push(`${what}: expected ${JSON.stringify(expected)}, found ${JSON.stringify(found)}`);
  }
  awarded(what, { status, reason }) {
    this.same(what, reason ? `${status} (${reason.code}: ${reason.message})` : status, 'awarded');
  }
}

/** Storage for the SDK that lives as long as this process. What was ever put in is a secret: the login of a player. */
export function createStorage(secrets, entries = new Map()) {
  return {
    getItem: key => entries.get(key) ?? null,
    setItem: (key, value) => void (entries.set(key, value), secrets.add(value)),
    removeItem: key => void entries.delete(key),
    copy: () => createStorage(secrets, new Map(entries)),
  };
}

/** The text without logins, ids and e-mail addresses, also when an error of the server has them in it. */
export function withoutSecrets(text, secrets = []) {
  let clean = text;
  for (const secret of secrets) if (secret) clean = clean.replaceAll(secret, '[hidden]');
  return clean
    .replace(/\beyJ[\w-]*(\.[\w-]*)*/g, '[hidden]')
    .replace(/[0-9a-f]{8}-?([0-9a-f]{4}-?){3}[0-9a-f]{12}/gi, '[id]')
    .replace(/[^\s"'<>@]+@[^\s"'<>@]+\.[a-z]+/gi, '[address]');
}
