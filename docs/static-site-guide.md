# Add MultiBit rules to a static web game

For a game that is plain files (HTML and scripts, no bundler, no npm in the game itself). Written from wiring
the SDK into Overway, a three.js racing game, in December 2026. The SDK is a preview and is not on npm.

What you end up with: three files (more for 3D and for stories) in your game's folder and about 100 lines of your own code.

```
your-game/
  lib/multibit.global.js           the SDK, one file, no dependencies (about 31 kB gzip)
  lib/coords.js                    only for a 3D game: positions to Three.js and back (under 1 kB)
  lib/walk.js                      only for a 3D game: which place the player is in (under 1 kB)
  lib/story.global.js              only for a game with stories: shows them, with their choices (about 3 kB)
  lib/mb-timeline-player.js        only for a game with stories: the player (72 kB), loaded with the first story
  lib/THIRD-PARTY-NOTICES.md       goes with the player
  lib/multibit.sdk.version.txt     which SDK commit that file was built from
  multibit.contract.json           your game's rules by name: resources, actions, places
  index.html                       <script src="./lib/multibit.global.js"></script> before your own script
```

## 1. Make the rules a MultiBit game

Decide what the server should own: what the player earns, what things cost, what an upgrade gives. Build that as a
MultiBit game (in the editor, or by asking an AI that has the MultiBit tools). Keep to what this SDK version can do:

- Actions on things that stand at a place or sit in the bag: buy, sell, produce, harvest, craft, build, upgrade, research, open.
- Fights and quests (see the README, "Fights" and "Quests").
- Timed actions, turns (`save.endTurn()`), and travel with navigation items.
- Picking up what lies at a place and dropping it again (`save.pickUp`, `save.drop`).
- Chests: storing things in them and taking things out (`save.put`, `save.take`).
- Equipment: slots of the player's character, and things worn in them that raise a limit (`save.slots`, `save.equip`, `save.unequip`).
- 3D games: things that stand in metres, dropped at a spot and moved about (`save.layout`, `save.drop(item, { at })`, `save.move`, `save.unplace`).
- Walking from place to place in 3D (`save.enterPlace`).
- Keeping data of your page with the save, such as where the player stands (`save.savePosition`, `save.saveClientData`), or with one item (`save.saveItemClientData`).
- Stories with their choices: rewards, next stories and trips to another place (`MultiBitStory.playStory`).
- Not yet: a map to click on, equipping other characters.

Then set the game to **Direct Link** (or higher). A Draft game cannot be read by the contract generator or by guests.

A pattern that works for "the front end reports something that happened" (a ring flown through, a level cleared):
a Factory that stands at the start place, with one instant Produce action per event and the reward as its output.
For "buy an upgrade": a Produce that takes the currency from the player and gives points the front end reads with
`save.inventory.count('...')`. Put the size of the effect in the output quantity (10 points = 10%), so the effect is a
rule as well as the price.

## 2. Get the SDK file

```sh
git clone https://github.com/krubbagit/multibit-sdk
cd multibit-sdk
npm install
npm run build
cp packages/sdk/dist/multibit.global.js /path/to/your-game/lib/
git rev-parse --short HEAD        # write this into lib/multibit.sdk.version.txt
```

Node 20 or newer. The file defines `window.MultiBit`. There is nothing else to install in the game.

A 3D game also copies `packages/sdk/dist/coords.js` and `packages/sdk/dist/walk.js`. Those are modules, which your module script imports; they need no other file:

```js
import { fromThree, toThree } from './lib/coords.js';
import { trackPlaces, within } from './lib/walk.js';
```

See "3D" in the README for how to use them.

A game with stories also copies three files, into the same folder:

```sh
cd packages/sdk/dist
cp story.global.js mb-timeline-player.js THIRD-PARTY-NOTICES.md /path/to/your-game/lib/
```

`story.global.js` defines `window.MultiBitStory`, and loads the player from its own folder when the first story plays. So keep the two together, under these names.

Copy all files from the same build.

## 3. Generate the contract

From the `multibit-sdk` checkout:

```sh
node packages/sdk/bin/multibit.mjs contract <gameId> --format json --out /path/to/your-game/multibit.contract.json
```

It prints how many actions and resources it found. Open the file: `actions` has a key for each thing the player can do
(`workshop.fitBoostTank`), with `inputs`, `outputs`, `duration` and `cooldown`. Use those keys, never ids. Run the
command again whenever the game's rules change, and do not edit the file by hand.

If it says the game cannot be read, the game is still a Draft.

## 4. Connect

```html
<script src="./lib/multibit.global.js"></script>
<script type="module" src="./main.js"></script>
```

```js
const contract = await fetch('./multibit.contract.json').then(r => r.json());
const client = MultiBit.createClient({ contract });   // the hosted API is the default
await client.players.guest();                         // this browser's own player
const save = await client.saves.latestOrNew();        // its save

const result = await save.run('raceDesk.pinkRing');   // the server pays what the rule says
if (result.status === 'failed') show(result.reason.message);
show(save.inventory.count('credits'));                // always read numbers from `save`
```

- The first visit makes a guest player and a save. Later visits find both again: the SDK keeps the guest and its token
  in `localStorage` under `multibit:<API root>:<gameId>:guest` and `:token`. Clearing site data starts a new player.
  The token is that player's session; never log it or put it in a URL.
- Read prices and rewards for display from the contract (`contract.actions[key].inputs[0].quantity`). Do not type them
  into your code: they would go stale when the rules change.
- Draw from `save` after every call, or let it tell you: `save.on('change', draw)` runs `draw` after each answer that changed
  something.
- A game that draws every frame can show moves, timers and used up materials before the server answers:
  `createClient({ contract, optimistic: true })`. See "Showing results at once" in the README.
- `save.saveClientData(data)` and `save.savePosition(spot)` keep data of your page with the save; call them about once a second. After loading it is in
  `save.clientData` and `save.position`. `save.saveItemClientData(item, data)` does it for one item that does not stack; read `item.clientData`.

**Stories.** Add `<script src="./lib/story.global.js"></script>` after the first script tag, and an element with a size, such as
`<div id="story" style="aspect-ratio: 16 / 9" hidden></div>`:

```js
async function tell(story) {
  const mount = document.getElementById('story');
  pauseGame();                                        // yours: nothing stops it for you
  mount.hidden = false;
  const { travel, error } = await MultiBitStory.playStory(save, story, { mount });
  mount.hidden = true;
  if (error) show(error.message);
  if (travel?.reason) show(travel.reason.message);
  else if (travel) placePlayer(travel.spot);          // yours: the player is in another place now. Without a marker there is no spot
  resumeGame();
}
for (const story of result.stories) await tell(story);   // after an action
```

What the choices give is in `save` then. "Stories" in the README tells which stories to play when, and how the designer marks the spot where the player
arrives. `examples/story` in the repository is a whole page.

## 5. Where the page may run

The API answers a browser only from origins it knows. Today: `http://localhost:5173` for development and the MultiBit
sites. Serve your folder on port 5173 while you build:

```sh
python3 -m http.server 5173 --directory /path/to/site-root
```

Any other address (another port, your own domain) is refused by the browser with a CORS error, which the SDK reports as
`BackendError` kind `unreachable`. A new origin has to be added on the server (`Cors:ExtraOrigins`).

## 6. Keep the game playable without the server

Wrap the three start-up calls in one `try`. On failure, show a short line ("Garage offline: you can still race, nothing
is earned") and a "Try again" button that runs them again. When a later call throws, show the line too, and draw: with
`code` `unconfirmed` the call may have happened, so the button must not repeat a `run`, `travel`, `pickUp`, `drop`, `put`, `take`, `endTurn` or
`foeTurn`. (`enterPlace`, `travelTo`, `equip`, `unequip`, `move`, `unplace`, `collect`, `catchUp` and the calls about stories are safe to repeat.) Never fake the numbers
locally and send them later: the server would not accept them, and should not.

```js
try { /* guest, latestOrNew */ } catch (e) { offline(e.message); }
```

## 7. Many small events: queue them

The SDK sends one call at a time by itself, but two starts on the same thing at the same moment are refused (`in_progress`). For a
stream of events (rings in a race), keep an array and send one at a time:

```js
const queue = []; let draining = false;
async function drain() {
  if (draining) return; draining = true;
  while (queue.length) {
    try { await save.run(queue[0]); queue.shift(); }
    catch (e) {
      if (e.code === 'unconfirmed') queue.shift();                // it may have been paid: sending it again could pay twice
      draining = false; draw(); offline(e.message); return;       // the rest is still in the queue for "Try again"
    }
    draw();
  }
  draining = false;
}
function bank(action) { queue.push(action); drain(); }
```

A ring can be lost this way: the first call of an outage is `unconfirmed` also when it never left the browser, because the SDK cannot
tell. That is better than paying twice.

`quantity` does not help here. It means "how many of the target": a shop row with 20 in stock takes up to 20, a single
Factory takes 1. Asking for more is refused with `quantity_out_of_range`.

## 8. Refusals you will meet

A refusal is a normal result: `status: 'failed'` and a `reason` with a `code` and a `message` to show.

| `reason.code` | When | Message, for example |
|---|---|---|
| `missing_requirement` | The player cannot pay or lacks a needed item. Decided by the SDK from what it last read; no request is sent | "You need: 60 Credits." |
| `target_missing` | The thing the action runs on is not at this place or in the bag | |
| `in_progress` | The same action on the same thing is still being sent | "Already in progress." |
| `not_sent`, `queue_full` | Only with `optimistic`: a call before it did not get through; 50 calls wait already | |
| `unconfirmed` | An answer was lost, or the call could not be sent, and it is not known whether it happened. Without `optimistic` it is the `code` of a thrown error. Look at the numbers first; do not send it again by yourself, except `enterPlace`, `travelTo`, `equip`, `unequip`, `move`, `unplace`, `collect` and `catchUp` | "The connection was lost, so it is not known whether this happened." |
| `slot_full`, `item_does_not_fit`, `no_such_slot`, `already_equipped`, `not_equipped` | Only from `save.equip` and `save.unequip`. A full slot is not swapped: `await save.unequip(old)` first | "That slot is full. Take something off first." |
| `place_not_connected`, `place_not_found` | Only from `save.enterPlace` and `save.travelTo`, and in the `travel.reason` of a story: the designer did not connect the two places, or it is gone | "There is no way there from here." |
| `place_changed` | A `drop`, a `move` or a build made during a trip: the player is somewhere else by its turn. Nothing is sent | "You are somewhere else now." |
| `not_movable` | The game does not let the player pick this up, drop it or, in a 3D game, move it about | "Statue cannot be moved." |
| `quantity_out_of_range` | `quantity` is more than the target holds | "Only 1 at a time here." |
| `nothing_done` | The server did nothing: the page's numbers were out of date (the player spent the money in another tab). The save is read again before the next call; call `save.catchUp()` to show the true numbers at once | "Produced 0 of 1 — not enough inputs." |
| `rejected`, or a code from the server | The server refused the start | the server's words |

A thrown `BackendError` is different: the call itself failed. `kind: 'unreachable'` covers offline, no answer
within 30 seconds, and a CORS refusal. When its `code` is `unconfirmed` the call may have happened.

## 9. Check it for real

- First load: the guest and token keys appear in `localStorage`, and your numbers show the game's start values.
- Earn and spend: the numbers on screen change only after the call answers (without `optimistic`).
- Reload: the same numbers come back.
- A private window: a different player with start values.
- Open two tabs, spend in one, then spend in the other: you should see a `nothing_done` message and corrected numbers.
- A phone-sized window: your new buttons are at least 44 px high and nothing scrolls sideways.

To read what the server holds without the SDK, in the browser console:

```js
const api = 'https://api.multibit.games/api', gameId = 4613;
const headers = { Authorization: 'Bearer ' + localStorage.getItem(`multibit:${api}:${gameId}:token`) };
const id = (await fetch(`${api}/GameState/latestForGame/${gameId}`, { headers }).then(r => r.json())).data;
(await fetch(`${api}/GameState/${id}`, { headers }).then(r => r.json())).data.inventory;
```

## Oddities in this version

- `needsCollect: true` shows in the contract on instant actions too. It only matters when `duration` is above 0.
- `save.place.name` is the name of the map node ("Start"); the contract's place has the Location's name ("Garage").
- The guest is per game and per API, so two games on one site have two players.
