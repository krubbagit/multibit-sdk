# @multibit/sdk

Play a MultiBit game from your own front end. The game's rules, saves and timers stay on the MultiBit
server; you build the screens.

**Preview (0.1.0).** Anything may change or break between versions. Not published to npm yet.

## Quickstart

1. In MultiBit, set the game to **Direct Link** or higher. A draft game cannot be read.
2. Install the SDK from a checkout: `npm run build` in this repository, then in your project
   `npm install /path/to/multibit-sdk/packages/sdk`.
3. Write the game's contract, a file with every resource and action by name:

   ```sh
   npx --no-install multibit contract <gameId> --out src/multibit.contract.ts
   ```

   Use `--format json` for plain JavaScript and `--api https://localhost:7182/api` for a local server.
   Run it again after changing the game's rules. A renamed action then shows up as a type error.
   To include every place of the game, also the first one, give it a player's token: see [Places](#places).
4. Play:

   ```ts
   import { createClient } from '@multibit/sdk';
   import { contract } from './multibit.contract';

   const client = createClient({ contract });
   await client.players.guest();                 // remembers this browser's player
   const save = await client.saves.latestOrNew();

   const result = await save.run('wood.buy', { quantity: 2 });
   if (result.status === 'failed') alert(result.reason?.message);
   console.log(save.inventory.count('wood'));
   ```

Browsers may call the API from `http://localhost:5173` (Vite's default port). Any other address has to be
allowed on the server first.

Without a build step, load `dist/multibit.global.js` with a `<script>` tag and use `MultiBit.createClient`.
[docs/static-site-guide.md](../../docs/static-site-guide.md) walks through that for a game made of plain files. A 3D game copies `dist/coords.js` and `dist/walk.js` as well: see [3D](#3d). A game with stories
adds `dist/story.global.js` and the player file: see [Without a bundler](#without-a-bundler).

## A small front end

```ts
import { createClient, type ActionResult } from '@multibit/sdk';
import { contract, type ActionKey } from './multibit.contract';

const client = createClient({ contract });
const root = document.querySelector('#app')!;
const message = document.createElement('p');
const screen = document.createElement('div');
root.append(message, screen);

await client.players.guest();
const save = await client.saves.latestOrNew();
let busy = false;

function explain(result: ActionResult<typeof contract>): string {
  if (result.reason) return result.reason.message;
  if (result.status === 'active') return 'Started.';
  if (result.place) return `You are at ${result.place.name}.`;
  return result.changes.map(c => `${c.delta > 0 ? '+' : ''}${c.delta} ${c.name}`).join(', ');
}

async function act(call: () => Promise<ActionResult<typeof contract>>) {
  if (busy) return;
  busy = true;
  try {
    message.textContent = explain(await call());
  } catch (e) {
    message.textContent = (e as Error).message; // offline, signed out, server trouble
  } finally {
    busy = false;
    draw();
  }
}

function button(text: string, onclick: () => void) {
  return Object.assign(document.createElement('button'), { textContent: text, onclick });
}

function draw() {
  screen.replaceChildren(
    ...save.inventory.list().map(i => Object.assign(document.createElement('div'), { textContent: `${i.name}: ${i.quantity}` })),
    ...save.navs().map(nav =>
      Object.assign(button(`Go: ${nav.name}`, () => void act(() => save.travel(nav))), { disabled: !!nav.reason }),
    ),
    ...save.available().filter(({ action }) => !(action in contract.navs)).map(({ action }: { action: ActionKey }) => {
      const { name, on } = contract.actions[action];
      return button(`${name} ${on}`, () => void act(() => save.run(action)));
    }),
    ...save.processes.map(p =>
      p.due && p.needsCollect
        ? button(`Collect ${p.name}`, () => void act(() => save.collect(p.id)))
        : Object.assign(document.createElement('div'), { textContent: `${p.name}: ${p.remaining} left` }),
    ),
  );
}

draw();
setInterval(() => {
  if (busy) return;
  const done = save.processes.find(p => p.due && !p.needsCollect);
  if (done) void act(() => save.collect(done.id)); // the game does not ask the player to collect this
  else if (save.processes.length) draw();
}, 1000);
```

## The calls

| Call | What it does |
|---|---|
| `players.guest()` | Signs this browser's player in; makes one the first time. |
| `players.requestEmailCode(email)` / `players.signInWithCode(email, code)` | Signs a player in by a code sent to their email. See Players with an email. |
| `saves.latestOrNew()` | Opens the most recent save, or starts one. Also `saves.new()`, `saves.load(id)`, `saves.reset(id)`. |
| `save.run(action, { quantity, target })` | Runs an action. Returns `awarded`, `active` (it takes time) or `failed` with a `reason`. |
| `save.navs()` | The ways out of the current place, each with a `name`, where it leads (`to`, `toName`) and a `reason` when the player cannot use it now. |
| `save.travel(nav)` | Travels with one of them. On arrival the result has `place` and `save` shows the new place. |
| `playStory(save, story, { mount })` | Shows a story with its choices, and what they lead to. From `@multibit/sdk/story`. See [Stories](#stories). |
| `save.stories()` | The stories that play on arrival at the current place, in order. |
| `save.openStories()` | The stories that the player was given or has begun, and has not finished. Makes no request. |
| `save.storyDocument(story)` / `save.beginStory(story)` / `save.chooseStory(story, pick)` / `save.markStorySeen(story)` | For a page that draws stories itself. See [Drawing stories yourself](#drawing-stories-yourself). |
| `save.travelTo(place)` | Takes the player to a place without a navigation item, such as the one that a story's choice leads to. See [Travel](#travel). |
| `save.arrivalSpot(place?)` / `save.placeRead(place?)` | Where the player arrives in a place, and whether it is known what stands there. Make no request. See [Where the player arrives](#where-the-player-arrives). |
| `save.enterPlace(place)` | 3D games: tells the game that the player has walked into another place, an entry of `layout()`. See [Walking from place to place](#walking-from-place-to-place). |
| `save.savePosition({ x, y, z, yaw })` | Remembers where the player stands in `save.place`. `null` forgets it. See [Remembering the page's own data](#remembering-the-pages-own-data). |
| `save.saveClientData(data)` | Remembers data of your page with the save: any JSON of up to 16 KB. `null` forgets it. |
| `save.saveItemClientData(item, data)` | Remembers data of your page with one item that does not stack: any JSON of up to 2 KB. `null` forgets it. It is `item.clientData`. |
| `save.position` | Where the player stood in `save.place`, or undefined. |
| `save.clientData` | What `saveClientData` saved, or undefined. |
| `save.peek(place)` | Another place, as the player left it or as it was read ahead: `name`, `imageUrl`, `items`. Undefined when it was not read. Takes a key or an entry of `layout()`. By key, of two places that are the same location it gives the one read first, which need not be the current one: see its `id`. |
| `save.is3d` / `save.layout()` | Whether the game is in 3D, and where all its places are. See 3D. |
| `save.pickUp(item)` / `save.drop(item)` | Takes something lying at the place into the bag, or leaves something from the bag there. Items that allow it have `canPickUp` / `canDrop` in `inventory.list`. `{ quantity }` moves part of a stack. In a 3D game `drop` also takes `{ at }`, the spot where it goes. |
| `save.move(item, at)` / `save.unplace(item)` | 3D games: puts something at the place on another spot there, or takes its position away. Items that allow a `move` have `canMove`. See 3D. |
| `save.put(item, chest)` / `save.take(item)` | Stores something from the bag in a chest, or takes something out of one. Both take `{ quantity }`. See Chests. |
| `save.inventory.contents(chest)` | What is in a chest at the place or in the bag. Makes no request. |
| `save.slots()` | Where the player's character can wear things: `worn`, `count` and what in the bag `fits`. Makes no request. See Equipment. |
| `save.equip(item, slot?)` / `save.unequip(item)` | Puts something from the bag on, or takes it off. |
| `save.collect(processId)` | Finishes an action whose time is up. |
| `save.endTurn()` | Ends the turn in a turn-based game. |
| `save.player` | The player's character: `level` and `stats` (`{ health: { value, max } }`). See Stats. |
| `save.foes()` / `save.foeTurn()` | The foes the player is fighting, and their turn. See Fights. |
| `save.available()` | The actions that would start now, and how many at most. |
| `save.on('change', listener)` | Calls the listener after an answer changed what `save` shows. Returns the function that stops it. |
| `save.on('rollback', listener)` | With `optimistic`: calls the listener when something that was shown did not happen. |
| `save.on('placeRead', listener)` | Calls the listener for each place that was read ahead. See [Places](#places). |
| `save.pending` | How many calls the server has not answered yet. |
| `save.processes` | What is running, with `progress`, `remaining`, `due` and `needsCollect`. |
| `save.inventory` | `count(resource)`, `list('player' \| 'place' \| 'shop')`, `stat(name)`. |

Also: `players.resume()` signs in only a player who has been here before, `save.catchUp()` settles what
finished while the page was idle, and `save.place` and `save.turn` say where and when the player is.

Good to know:

- `save` changes when a call is answered, not by itself. Draw again after each call, or in `save.on('change', draw)`, and on a
  timer while `save.processes` is not empty: time passing is no change. A refused call often changes nothing either, so show its
  `reason` where you made it. What the player does in another tab is not told.
- One save is open at a time. Opening another closes the one before.
- What an action makes can land at the place instead of in the bag. Show `inventory.list('place')` too.
- `quantity` is how many of the target: up to the stock of a shop row, 1 for a single building. More is refused with
  `quantity_out_of_range`. To do one thing many times, call `run` once per time, one after the other.
- A result with `reason.code` `nothing_done` means the server did nothing because the page was out of date (the player
  spent in another tab). The save is read again before the next call; `save.catchUp()` does it at once.
- Moving something can fail with `no_space` (the bag or chest is full), `container_not_empty`, `not_movable`,
  `target_missing`, `destination_not_found`, `none_left`, `quantity_out_of_range` or `transfer_failed`. `canPickUp` is about the
  kind of thing, so a full bag, or a chest with something in it, is still refused. Show `reason.message`; a newer server
  can send codes that are not listed here.
- When the server refuses a move (`none_left`, because another tab took it), the page still shows the old state until the next
  call; `save.catchUp()` refreshes it at once. With [`optimistic`](#showing-results-at-once) the save has already been read again
  when you are told, unless that read failed.
- An input marked `at: 'place'` in the contract must lie at the place; what the player carries does not count.

## Several calls at once

The SDK sends one call at a time and in the order you made them: `run`, `travel`, `enterPlace`, `travelTo`, `pickUp`, `drop`, `put`, `take`, `move`,
`unplace`, `equip`, `unequip`, `beginStory`, `chooseStory`, `markStorySeen`, `collect`, `endTurn`, `foeTurn` and `catchUp`. The next one is sent when the answer to the last one is in `save`. So you need not
`await` one call before you make the next, and counts are right however slow an answer is. What to know:

- **A call is checked twice:** when you make it, and again at its turn. One that no longer works by then is `failed` with
  the usual `reason`, and nothing is sent: a `pickUp` made during a trip is `target_missing` after the arrival. A `drop` made
  during a trip is `place_changed`, so that nothing is left at a place the player did not mean. So is a `move` in a 3D game, a `Build`, and an action
  without a `target` that needs or gives something `at: 'place'`.
- **It is checked against what `save` shows now**, not against what a call that still waits will bring. To use something that is
  still being picked up, `await` the `pickUp` first, or use [`optimistic`](#showing-results-at-once).
- `run` acts on the thing it would have used when you made the call. If that is gone by its turn, it takes no other. The
  exception is a call made after a refusal: the save is read again first, so a `run` without a `target` chooses at its turn.
- The same thing twice at once is still refused with `in_progress`, and a second `foeTurn()` gives an empty list.
- `foeTurn` waits for its turn too, so it sees a fight that a call before it starts.
- `collect` answers at its turn, also when it has nothing to do yet.
- A call that fails does not stop those behind it. Each one can throw, so catch the error of every call you do not `await`.
- A request that gets no answer within 30 seconds is given up as `unreachable`, also one that reads ahead. Signing in, reading
  the game's rules, finding the most recent save, and starting or resetting a save have no limit.
- When another save is opened, the calls that still wait throw `precondition`. Of two saves opened at the same time the
  one asked for last is opened; the other call throws `precondition`.

An arrival is shown in one step: `save` stays at the old place until the new one has been read. Only `enterPlace` and `travelTo` with
[`optimistic`](#showing-results-at-once) show the new place before the answer.

## Showing results at once

An answer takes a fraction of a second, which is a long time in a game that draws every frame. With `optimistic: true`
`save` shows what a call is expected to do on the line after the call, and takes it back if the server says no:

```ts
const client = createClient({ contract, optimistic: true });
await client.players.guest();
const save = await client.saves.latestOrNew();

save.on('change', ({ renamed }) => {
  renamed?.forEach((id, old) => scene.rename(old, id));
  scene.sync(save.inventory.list('place'), save.inventory.list(), save.processes);
});
save.on('rollback', ({ reason }) => hud.say(reason.message));

function onKeyE(id: string) {                          // the thing the player looks at
  const item = save.inventory.list('place').find(i => i.id === id);
  if (item?.canPickUp) void save.pickUp(item);         // gone from the floor on this line
}
function store(item: Item<typeof contract>, chest: Item<typeof contract>) {
  void save.put(item, chest);                          // works at once after a pickUp
}
function eachSecond() {
  for (const p of save.processes) if (p.due && !p.needsCollect) save.collect(p.id).catch(offline);
}
```

(`scene`, `hud` and `offline` are yours; `Item` is a type of the SDK.)

**What is shown early:** what `pickUp`, `drop`, `put` and `take` move, where `drop`, `move` and `unplace` leave a thing standing, which slot `equip` and `unequip` leave a thing in, the timer of an action that takes time, what a
`Craft` action uses up, and the place that `enterPlace` or `travelTo` leads to. The things and timers have `pending: true` until the answer. **What is not:** what an action gives, prices, stats and their limits,
fights, where a trip with `travel` leads, and what a story does. They come with the answer, so to use what an action makes, `await` it. Never add your own guess.

**When a call did not happen**, `rollback` is told once, with the `call`, its `subject` (the action key or item id you gave, or the `id` of the place for `enterPlace` and `travelTo`) and
the `reason`. The save has been read again by then, when the server could be reached, and does not show the thing any more.
When that changes what `save` shows, `change` follows right after, before the browser draws. A refused action that showed nothing
early has a `rollback` and no `change`. A call that depended on the one that failed, such as the `put` of
something that was not picked up, is taken back in the same step with a `rollback` of its own; its promise settles at its turn.
A call that is refused on the spot was never shown: its result is `failed` and there is no `rollback`. The same goes for one that
could only be checked after the save was read again, and was never shown.

Two codes of a `rollback` to know:

- `place_changed`: the player is somewhere else by the turn of the call, so the thing you dropped is back in the bag, or the one you moved is where it was.
- `unconfirmed`: an answer was lost, or the server failed while saving a move, and **it is not known whether the call happened**. Show the message and let the player look.
  Never send a `run`, `travel`, `pickUp`, `drop`, `put` or `take` again by yourself: it could happen twice. The promise is `failed` with this code, or throws an
  error that has it as its `code`. An `enterPlace`, `travelTo`, `equip`, `unequip`, `move` or `unplace` is safe to make again: see [Errors](#errors) for all calls.

**When the connection is bad**, a `run`, an `enterPlace`, a `travelTo`, an `equip`, an `unequip`, a call about a story or anything that moves a thing is sent again after 1, 2, 4, 8 and 16 seconds, also when the save is busy. Nothing
can happen twice by that. When the server knows that a call happened but not any more what it brought, the result has `changesUnknown: true` and its lists
are empty: say "Done" and draw from `save`. When the last attempt gets no answer either, the save is read again. If it shows that the call happened, the call
resolves as usual and what waits goes on. If it does not show that, or cannot be read, or the player is signed out, the call throws, and those
that wait are `failed` with `not_sent`. All of this takes half a minute, and some minutes when requests hang instead of failing: show
"Reconnecting" when `save.pending` stays above 0 for more than a few seconds. Those that give a list (`endTurn`, `foeTurn`, `catchUp`) throw `unreachable` instead. `collect`, `endTurn`, `foeTurn`
and `catchUp` themselves are not sent again.

Also good to know:

- **Ids.** A new stack has an id of its own until the server gives it one. The old id keeps working in every call for as long as
  the save is open. `renamed` tells `change` which id took its place; that can be a stack that was there already.
- **Promises** still resolve with the server's result. You may forget those of `run`, `travel`, `enterPlace`, `travelTo`, `equip`, `unequip` and the calls that move a thing: a failure is told
  by `rollback`. Only a mistake in the call itself, such as an unknown action or a spot without a number, is reported as unhandled. Catch the errors of the others,
  also of those about stories: they have no `rollback`.
- **Timers** run from the call. The start the server gives replaces that, so a timer can jump back a little. `collect` on one that is
  still `pending` waits for its start, and is `failed` with `target_missing` when that was refused.
- The same action on the same thing is still refused with `in_progress` while the first one waits. Different actions on one thing are not.
- At most 50 calls wait; the next is `failed` with `queue_full`.
- What waits is lost when the page is closed or reloaded. Warn the player while `save.pending` is above 0. The next visit shows
  what the server has.

## Players with an email

A guest lives in one browser. A player who gives an email can come back from any browser. You draw the form; the
SDK does the two steps:

```ts
await client.players.requestEmailCode(email);        // a 6-digit code is sent, if the address can get one
// ... the player types the code ...
if (await client.players.signInWithCode(email, code)) {
  save = await client.saves.latestOrNew();            // the player may have changed: open the save again
} else {
  // wrong or expired code: let them try again or ask for a new one
}
```

- **The address is new and a guest is playing:** the address is added to that guest, who keeps every save. Call
  `players.guest()` before asking for the code, or no code is sent.
- **The address already has a MultiBit account:** that account is signed in. The guest that was playing in this
  browser, and its saves, are left behind; nothing is merged. Say so in your form before the player confirms.
- `requestEmailCode` answers the same whether or not a code was sent, so it never tells you whether an address has an
  account. It throws a `BackendError` (`kind: 'rejected'`, `code: 'invalidEmail'`) only for text that is not an address.
- A code works for about 15 minutes and for 5 tries. A new request makes the old code useless. Requests are limited
  per address and per network, so do not send one on every keystroke.
- `players.email()` is the address this browser is signed in with, or undefined for a guest. `players.signOut()`
  forgets the player in this browser; for a guest without an email that loses the saves.
- `players.resume()` works for both kinds of player.

The token of a player with an email is that person's MultiBit session, not only this game's. Keep it where the SDK
puts it and never send it anywhere else.

## Stats

`save.player.stats` has every number of the player's character with its limit: `const { value, max } = save.player!.stats!.air!`.
`max` counts what items add to it. When some do, `base` is the limit without them and `sources` lists them, each with `id`, `key`,
`name` and `value`: 90 and `[{ name: 'Air tank', value: 60, ... }]` for a `max` of 150. Both are left out when nothing changes the
limit. Read `max` again after each call, and never add up the sources yourself. What the player wears or carries changes it: see
[Equipment](#equipment). `save.inventory.stat('air')` is the value alone.

`contract.stats` also lists the numbers that only items and foes have, such as the durability of a tool. Those have `itemOnly: true`:
leave them out when you draw the player's bars from the contract. A contract made with an older version of the SDK has none of them.
When you make it again, the `stats` of items and foes get more keys, and `result.stats` gets entries for them (such as -1 durability),
so look at `of` to see whose stat changed. The keys of the player's own stats stay as they were.

## Equipment

A character can have slots, such as one for an air tank, and an item in the bag can fit one. `save.slots()` lists them, and each
item tells by itself: `slot` (`{ key, name }`) while it is worn, `canEquip` when it could be put on.

```ts
const tank = save.inventory.list().find(i => i.key === 'airTank' && i.canEquip);
if (tank) {
  const result = await save.equip(tank);              // or save.equip(tank, 'tank'), when it fits several slots
  if (result.status === 'failed') say(result.reason!.message);  // code 'slot_full': "That slot is full. ..."
  else say(`Air: up to ${save.player!.stats!.air!.max}`);       // the result itself lists no changes
}

for (const slot of save.slots()) {
  drawSlot(slot.name, slot.worn, slot.worn.length < slot.count ? slot.fits : []);
}

async function swap(on: Item<typeof contract>, off: Item<typeof contract>) {
  const done = await save.unequip(off);               // wait for it: the slot has to be free
  return done.status === 'failed' ? done : save.equip(on);
}
```

(`say` and `drawSlot` are yours; `Item` is a type of the SDK.)

- **A full slot is refused, never swapped.** Take the old thing off first, as `swap` does. Without `optimistic` you must `await` the
  `unequip` before the `equip`, which is `slot_full` at once otherwise. With [`optimistic`](#showing-results-at-once) you can
  make both calls on one line. A stat is lowered to the smaller limit in between.
- **Without a slot name** it goes into the first free slot that it fits. The names are in `contract.slots`; a contract made with an
  older version of the SDK has none. `equip(item)` works with it, and `key` is undefined.
- **What it does** is in `save.player.stats` after the call: see [Stats](#stats). `changes` and `stats` of the result are empty.
- **Still in the bag.** What is worn is in `inventory.list()` and `count` too. Moving it out of the bag takes it off. Something that lies
  at the place or in a chest has to be picked up or taken out first.
- Something without a slot can change a limit as well, just by being carried.
- Only the player's own character can be dressed, not one that goes along.
- When the server refuses an `equip` or `unequip` (another tab filled the slot), the page still shows the old state until the next call;
  `save.catchUp()` refreshes it at once. With [`optimistic`](#showing-results-at-once) the save has already been read again when you
  are told, unless that read failed.

| `reason.code` | When |
|---|---|
| `slot_full` | Every slot it could go in is taken. |
| `item_does_not_fit` | Not in this slot, or in none at all. |
| `no_such_slot` | The character does not have that slot, or not yet at its level. |
| `already_equipped` / `not_equipped` | It is on already / it is not on. |
| `target_missing` | It is not in the bag. |
| `equip_refused` | The server refused it for another reason. Treat a code you do not know like this one: show `reason.message`. |

With [`optimistic`](#showing-results-at-once), an `equip` or `unequip` that waited can have a `rollback` with `already_equipped` or `not_equipped`,
when another tab did the same first. The thing is where the player wanted it then, so there is no need to show an error.

**When the answer was lost** (`unconfirmed`), `equip` and `unequip` are safe to make again, unlike a `run` or a `pickUp`: they say how it
should be. `already_equipped` or `not_equipped` then means that it had happened. In rare cases a request that was held up in the network
arrives late: it undoes a call made after it, and a late `unequip` lowers the stat to the smaller limit. The page shows that when the
save is next read.

### A countdown of your own

In a game that draws every frame, air that runs out is best counted by the page. The server is not told, so keep your own number,
and take only the limit from `save`:

```ts
let { value: air, max } = save.player!.stats!.air!;       // the page's own number from here on

save.on('change', () => {                                 // after equip, unequip, drop, a sale, a level-up
  max = save.player?.stats?.air?.max ?? max;
  air = Math.min(air, max);                               // taking the tank off costs what no longer fits
});

function breathe(seconds: number) {                       // every frame; makes no request
  air = Math.max(0, air - seconds * leak);
  drawAir(max > 0 ? air / max : 0);
}

async function refill() {
  try {
    const result = await save.run('pump.refill');         // wait for it
    if (result.status === 'awarded') air = max;
    else if (result.reason) say(result.reason.message);
  } catch (e) {
    say((e as Error).message);                            // do not refill again here: see "lost" below
  }
}
```

(`leak`, `drawAir` and `say` are yours.)

- Putting a tank on raises `max` and gives no air. Never copy `stats.air.value` into `air` later on: it is the server's number, which
  does not follow your countdown.
- The server can believe that the tank is full while yours is nearly empty. The refill is `awarded` then and reports no change in
  `stats`, so go by the `status`. One that takes time is `active` first: fill up when `collect` gives `awarded`.
- When the answer to a refill is lost (`unconfirmed`), it is not known whether the pump ran, and `stats.air.value` cannot tell: the
  server may have been at its maximum before. Leave `air` as it is, show the message and let the player use the pump again.
  If a refill costs something, it can be paid twice that way, so show what the player has left of it.
- This works for an action that fills up completely. One that gives a part cannot be shown right in this version.
- After a reload the countdown starts again at the server's number, unless you keep yours: `save.saveClientData({ air })` once a second, and after
  loading start at that number, but at most `max`. See [Remembering the page's own data](#remembering-the-pages-own-data).
- After a lost answer the new `max` can come one call later, if the save could not be read again at once.

## Fights

1. Start one with an `Attack` action on a foe that stands at the place. Some foes attack by themselves on arrival, so
   look at `save.foes()` after every call.
2. While `save.foes()` is not empty, offer the actions of type `CombatMove` from `save.available()`. Run one with
   `{ target: foe.id }`; without a target it hits the first foe.
3. If a foe is left, call `await save.foeTurn()`: each foe makes one random move. The server does not do this by itself.
4. The fight is over when `save.foes()` is empty. A foe's move whose `result.place` is set has beaten the player, who
   now stands at that place.

`result.stats` has the damage, healing and experience, with `of` (`save.player.id` or the foe's id). The contract says
what a move does in `effects`. A level-up brings new combat moves, so read `save.available()` again each round.

## Quests

A quest is an item in the bag: `name` is the current stage and `level` its number. Its `Complete` action is in
`save.available()` when it can be turned in, which can need a character at the place (`requires` with `at: 'place'`).
A stage that is turned in stays in the list with `done: true`, and the next one comes as a new item. `result.finished`
names the quest stages, achievements and foes that a call finished. An achievement is reported only there.

## Chests

A chest that can hold things has `chest: { used, cap }` in `inventory.list('place')`, or in the bag when the player carries
it. There is nothing to open first: its contents are already known.

```ts
const chest = save.inventory.list('place').find(i => i.chest);
if (chest) {
  drawChest(save.inventory.contents(chest), chest.chest);       // { used: 3, cap: 20 }, in units of space
  const cell = save.inventory.contents(chest).find(i => i.key === 'powerCell');
  if (cell) {
    const result = await save.take(cell);
    if (result.status === 'failed') say(result.reason!.message); // code 'no_space': "Not enough space: ..."
  }
  const foam = save.inventory.list().find(i => i.key === 'sprayFoam' && i.canPut);
  if (foam) await save.put(foam, chest, { quantity: 1 });
}
```

- **A chest with an `Open` action** in the contract, such as `crate.open`: run that first, and show the contents after
  `awarded`. It can ask for a key or cost something. The server does not enforce this, so it is up to your page.
- `canPut` marks what can go into a chest and `canTake` what can come out. That can include things that cannot be dropped.
- What is in a chest is not in `list` or `count`, and no action can use it: `take` it first.
- A chest can be picked up only when it is empty. One that lies in another chest stays there.
- Moving part of a stack, or onto another stack, changes ids. Read `contents` and `list` again after each call.
- Several moves of different things can be started at once, also in a "take all" button: they are sent one after the other.
  See Several calls at once.
- A unique thing always moves whole; `quantity` is for stacks.
- `changes` tells what the bag gained or lost. A `take` or `pickUp` can also set something off in the game, such as a reward:
  that is in `changes` too, with `at: 'place'` for what came to a place. That can be one the player has left: an action gives what it makes
  to the place it was started in, and it can be picked up only there. A thing that is used up at once is not listed.

## Travel

A game connects its places with navigation items: a signpost, a door, a path. Draw a button for each entry of
`save.navs()` and pass the entry to `save.travel`. The game knows where each one leads, so never send or guess a
destination.

- The result of a trip has `place` when the player arrived, `changes` for what the trip cost and gave, and `stories`
  for the stories that the player got with it. Those that play on arrival are in `save.stories()`. See [Stories](#stories).
- A trip that takes time is a normal timed action: `active` first, then `save.collect`, and the player arrives then.
- In the contract, `navs` lists every navigation item with its destination, and `places.<key>.navs` the ones a place
  shows at the start of a game. A place without `navs` could not be read (see below). An item with no position on the
  scene is left out too. Use `save.navs()` for what is really there.

**Without a navigation item** there is `save.travelTo(place)`, in 2D and 3D. A story's choice of a trip needs it; `playStory` calls it for you. It takes
any place with an `id`, or a key when a navigation item leads there or something that was read tells where it is.

- The result has `place` on arrival. Being there already is `awarded`, without `place` and without a request.
- The game decides: `failed` with `place_not_connected` when it does not let the player go there from here, and with `place_not_found` when the place is
  gone. A place that has connections can only be reached from those; when one of the two has none, both have to be on the same map.
- It uses no navigation item, so what one costs, needs or takes in time does not count. Do not offer it as a way around one.

## Places

The game's rules are read once. What stands at a place is read when the player arrives there, as MultiBit's own client
does. `createClient({ contract, places })` chooses whether to read ahead as well:

| `places` | Read when the player arrives | Read ahead, in the background |
|---|---|---|
| `'lazy'` (default) | What stands there, every time; its stories, the first time | Nothing |
| `'neighbors'` | The same | The places the current navigation items lead to |
| `'all'` | The same | Every place of the game |
| `within(30)` | The same | 3D games: what is within 30 m of the place the player is at, the nearest first. `within` is in `@multibit/sdk/walk` |
| a function of your own, `(here, layout) => places` | The same | 3D games: the places it gives, in that order. It is asked at opening and after each arrival |

Reading ahead never delays a call. It makes arriving cheaper (one request instead of three) and fills
`save.peek('mine')`, for example to load images early. `await save.whenPrefetched()` waits for it, for a loading screen.
`'all'` makes about three requests per place, so keep it for small games.

`save.on('placeRead', place => ...)` is called for each place that was read ahead: `save.peek(place)` has it from then on. `change` is not called
for it. With `within` or a function of your own, what is left of the list for the place before is dropped when the player walks on. When an arrival could
not be read, the places around are read as soon as the save is read again (3D).

What can be read ahead depends on the save. The server creates the places of a whole map when the player first enters
that map; the first map is ready from the start.

- **On a map the player has entered**, also a place never visited: everything. `peek` says `from: 'save'`.
- **On a map the player has not entered**: only the name, the background and what stands there when a game starts, as
  drawn in the editor (`from: 'scene'`). No stories, and nothing that belongs to this save.
- **A place the game picks at random**: nothing, until the player has been there.

`peek` shows a visited place as the player left it, another one as it was when read ahead, and the current one as `save` shows it. Arriving
always reads what stands there again.

**Stories** of a place are read with it, the first time: see [Stories](#stories). When they cannot be read `save.stories()` is empty, and the next visit
tries again.

**Every place in the contract.** Without a token the generator finds a place only when a navigation item leads to it, and
names the ones it missed. With the token of any signed-in player it reads all of them:

```sh
MULTIBIT_TOKEN=... npx --no-install multibit contract <gameId> --out src/multibit.contract.ts
```

A page that uses this SDK keeps its guest's token in `localStorage`, under `multibit:<API root>:<gameId>:token`. Treat it
like a password: it is that player's session. The generator only reads with it, and never prints or saves it.

## Stories

A story is a scene that the designer made in MultiBit: pictures, text, voices and sound, and sometimes choices at its end. A choice gives something, goes on
to another story, or takes the player to another place. `playStory` shows one in your page, with all that its choices lead to, and tells the game what was
begun, chosen and seen.

```ts
import { createClient, type ActionKey, type Story } from '@multibit/sdk';
import { playStory } from '@multibit/sdk/story';

const client = createClient({ contract, arrivalMarker: 'arrivalMarker' });  // the option only when the game has such an item
await client.players.guest();
const save = await client.saves.latestOrNew();

/** What waits to be told: what is not finished, and what plays on arrival here. */
function waiting(): Story<typeof contract>[] {
  const open = save.openStories().filter(s => !s.loops);  // for those that repeat see below
  const here = save.stories().filter(s => !s.loops && !(s.once && s.seen));
  return [...open, ...here.filter(s => !open.some(o => o.resourceId === s.resourceId))];
}

async function tell(stories: readonly Story<typeof contract>[]): Promise<void> {
  if (!stories.length) return;
  pause(true);                                       // your own game: nobody walks, and no `enterPlace`
  mount.hidden = false;
  let hasTravelled = false;
  for (const story of stories) {
    const { changes, travel, error } = await playStory(save, story, { mount, onChoiceFailed: reason => say(reason.message) });
    if (error) say(error.message);                   // the game goes on without the story
    for (const { key, name, delta } of changes) {
      if (!key || !(key in contract.stories)) say(`${delta > 0 ? '+' : ''}${delta} ${name}`);  // a next story is in there too
    }
    if (travel?.reason) say(travel.reason.message);  // the trip was refused: the player is where they were
    else if (travel) {
      if (!travel.placeRead) await save.catchUp().catch(() => undefined);  // the new place could not be read: once more
      const spot = travel.spot ?? save.arrivalSpot() ?? { x: 0, y: 0 };
      putPlayer(spot);
      save.savePosition(spot);
      hasTravelled = true;
      break;                                         // the rest of the list was about the old place
    }
  }
  mount.hidden = true;
  pause(false);
  if (hasTravelled) await tell(waiting());
}

async function act(action: ActionKey<typeof contract>) {
  const result = await save.run(action);
  await tell(result.place ? waiting() : result.stories);
}

void tell(waiting());                                // after opening a save
```

(`mount`, `pause`, `putPlayer` and `say` are yours.)

**What your page does itself:**

- **Give `mount` a size**, such as `width: 100%; aspect-ratio: 16 / 9`. The stories fill it. Hide it when none plays, or it lies over your game.
- **Pause the game.** Nothing stops it for you. Make no `enterPlace` meanwhile: the player must be where the story began when a choice takes them away.
- **After `travel`, put the player at `spot`**, tell that to `save.savePosition`, and in a game with walking call `reset(save.place)` of `trackPlaces`. See
  [Walking from place to place](#walking-from-place-to-place). `playStory` has made the trip, but knows nothing of your player.
- Start the first story after a click or a key: browsers keep a page silent before that.

**What the outcome holds.** `playStory` waits until everything is over, and does not throw because of a story.

| | |
|---|---|
| `ended` | `complete`, `skip` (the player ended the last story with the skip button), `aborted` (by your `signal`, or see `reason`) or `error` |
| `reason` | With `aborted`: `{ code: 'mount_removed', message }` when the page took `mount`, or what is in it, away while a story played. |
| `played` | The stories that were shown: the first, and each one it led to. |
| `changes` | What the stories and their choices gave, and what the trip cost and gave. It is in the inventory already. Each story that the player got is in there too, as "+1" of a thing, also a next story that was just played. So leave out what is in `contract.stories` when you show a list. |
| `changesUnknown` | Set when an answer was lost: something was given, but not known what. Draw from `save`. |
| `ungranted` | The choices that gave nothing or led nowhere, each with its `story` and `pick`: that story was not open. Not set when there are none. See [Limits](#limits-of-stories). |
| `travel` | Set when a choice led to a place: `{ place, spot, placeRead, stories, reason }`. With a `reason` the player is still where they were. |
| `error` | `{ code, message }`. The game goes on without the story. |

- `travel.stories` are those that the player got with the trip. They are in `save.openStories()` too, as is a story that a choice gave as a reward, so
  `waiting` above finds them. Do not play them twice.
- `travel.reason.code` is `aborted` when you closed the story after such a choice and before the trip. The game has finished the story, so make the trip
  yourself: `save.travelTo(travel.place)`.
- Codes of `error`: `story_playing` (one plays in this `mount` already), `player_not_loaded`, `story_not_supported` (made for another player),
  `story_not_started`, `story_failed`, `no_browser`, `story_changed` (the designer edited it meanwhile), or that of a call that failed.
- Options: `volume` from 0 to 1, `showSkip` to show or hide the skip button, `signal`, an `AbortSignal` that closes the story, and `onChoiceFailed`.
- **When a choice fails** because the save is busy or no proper answer came (`SaveBusy`, `unconfirmed`, `unreachable`, `server`, `invalid-response`), the
  player can make it again, and `onChoiceFailed(reason, story)` is called. Show the message: a player cannot skip a choice, so without a connection they
  are held there until you abort `signal`. After any other failure, such as `auth` or a target that was deleted, another try is of no use: the story ends
  with that `error`. So does a story that goes on by itself and cannot.
- Taking `mount` off the page ends the story within a second, as `aborted`. Moving it in one go does not. A story has no size of its own: without a
  shape set by the designer it takes that of the game's screen, inside `mount`.

### Which story, and when

| When | Play |
|---|---|
| After opening a save | `save.openStories()`, the ones a reload cut off, then those of `save.stories()` that the player has not seen |
| After an arrival (the result has `place`, or the outcome has `travel`) | The same |
| After an action | `result.stories` |

`save.stories()` lists what plays on arrival at the current place, each with:

- `once`: it plays on the first visit only. Skip it when it is `seen`. The SDK does not do that for you.
- `seen`: the player has finished it. The game keeps this for stories that are `once` or were given to the player. For one that plays on every visit it
  is false for ever, however often it was played.
- `loops`: it repeats, as a rule in the background. Do not `await` one that repeats for ever: it ends only by `signal`. Play it in a `mount` of its
  own, and abort it when the player leaves:

  ```ts
  const leaving = new AbortController();
  for (const s of [...save.openStories(), ...save.stories()]) if (s.loops) void playStory(save, s, { mount: background, signal: leaving.signal });
  ```

  One `mount` shows one story at a time. A story that an action gave can repeat too. `loops` is set on every `Story` that was read already, and those
  that play in the current place are. When it is `undefined`, `(await save.storyDocument(s))?.meta.loopMode` is 1 for one that repeats for ever.

A `once` story that was begun and not finished is in both `openStories()` and `stories()`. Do not play it twice: `waiting` above sees to that.

### Where the player arrives

A choice leads to a place, not to a spot in it. For the spot the designer puts one marker in each place that a story can lead to, and you name it:
`createClient({ contract, arrivalMarker: 'arrivalMarker' })`. A key that is not in the contract throws at once.

- **Making one:** an ordinary item of the game, such as "Arrival Marker", placed once in each of those places, with a position and a turn. It should not
  be something the player can pick up or use up: then it is gone, or somewhere else, the next time.
- `save.arrivalSpot()` is its `placement`: `x`, `y`, `z` and `yaw`, in the place. In a 3D game convert it with `toThree`. `travel.spot` is the same.
- It is in `save.inventory.list('place')` and in `peek` like any other item. Do not draw it: skip its `key`.
- **Undefined** means that there is no marker, or that the place could not be read. `save.placeRead()` tells the two apart: when it is false,
  `await save.catchUp()` and ask again. Without a marker choose a spot of your own.
- One marker for each place, for now. Of several the one that was placed first counts, and the console says so.

It works after any arrival, also with `save.travel`.

### Drawing stories yourself

A page that has its own way to tell a story uses the core calls instead. They do nothing on the screen. **The order matters:**

```ts
import { storyHasChoices, type Story, type StoryPick } from '@multibit/sdk';

async function tellByHand(story: Story<typeof contract>): Promise<void> {
  const read = await save.storyDocument(story);
  if (!read) return void (await save.markStorySeen(story));  // nobody wrote it yet
  await save.beginStory(story);                      // 1. before the first picture
  const pick = await draw(read.doc, read.meta);      // 2. yours: the choice that the player made, if any
  if (!storyHasChoices(read.doc)) return void (await save.markStorySeen(story));  // 3a. played to its end
  if (!pick) return;                                 // closed without a choice: it stays in `openStories`
  const result = await save.chooseStory(story, pick);  // 3b. finishes the story on the server
  if (result.status === 'failed') return say(result.reason!.message);
  const { next, travelTo, replay, resent } = result;
  if (next && !next.empty) return tellByHand(next);
  if (next) await save.markStorySeen(next);          // there is nothing in it to show
  if (travelTo && (!replay || resent)) {             // 4. the choice alone moves nobody
    const trip = await save.travelTo(travelTo);
    if (trip.status === 'failed') return say(trip.reason!.message);
    // Now put the player at `save.arrivalSpot()`, as above.
  }
}

/** The choices of a story, as `chooseStory` takes them. */
function picksOf(doc: any): StoryPick[] {
  const kinds = ['award', 'nextStory', 'travel'] as const;
  return doc.layers.flatMap((layer: any, layerIndex: number) =>
    layer.type !== 2 || ![1, 4].includes(layer.text?.actionsType ?? 1)   // 1: the player chooses. 4: it goes on by itself at its end
      ? []
      : (layer.actions ?? []).map((action: any, actionIndex: number) => {
          const kind = kinds[action.kind ?? 0];
          return { layerIndex, actionIndex, kind, targetId: kind === 'travel' ? action.locationNodeId : action.resourceLvlId };
        }),
  );
}
```

(`draw` and `say` are yours. Each of these calls can throw a `BackendError`: see [Errors](#errors).)

1. **`beginStory` before the first picture.** It records a `once` story of the current place. The game gives what a choice gives only for a story that
   is recorded, so without this call the choices of such a story give nothing. It also runs the action that a story can have of its own; the result
   has what that gave. When it is `failed`, show the story all the same. Calling it twice does no harm.
2. **Show it,** from `doc` and `meta` of `storyDocument`. `doc` is the story as the editor saved it.
3. **Finish it, in one of two ways.** A story with choices, or one that goes on to the next by itself, is finished by the server when `chooseStory`
   is called. Any other is finished by `markStorySeen`. `storyHasChoices(doc)` tells which. Never call `markStorySeen` for one with choices: what
   they give would be lost. It throws when the save has read the document.
4. **`travelTo` after a choice that leads to a place.** `chooseStory` moves nobody.

- With `replay` the story was finished before, or never recorded. Nothing is given then; `next` and `travelTo` are set all the same. `playStory` shows
  the next story and makes no trip. With `resent` as well the choice did count, but its first answer was lost: treat it as the first time.
- `chooseStory` is sent again by itself for about half a minute, also without `optimistic`. A choice counts once, however often it is sent.
  When it still throws `unconfirmed`, let the player make the same choice again: `resent` is set then too, if it had counted. The `save` object remembers
  that, so not after a reload of the page.
- `next.empty` means nothing to show. One with only sound is `empty` too as long as it was not read; `storyDocument` tells for sure. `playStory` plays it.
- `markStorySeen` makes no request when there is nothing to finish, so call it also when `next.granted` is false.
- `result.next` is in `result.stories` too when the player got it. Play it once.

Do not mix the two ways for one story: `playStory` makes all these calls itself.

### What it costs

| | Requests |
|---|---|
| Reading a story that was read with its place, or one that its choices lead to | 0 |
| Reading another one | 1, the first time |
| Beginning it | 1 for a `once` story on its first time, and 1 when the story has an action of its own and is not finished; else 0 |
| A choice | 1 |
| Finishing a story without choices | 1 when it was recorded or given; else 0 |
| The trip of a choice | 1, and what an arrival reads: 1, or 3 for a place that is new |
| `openStories`, `arrivalSpot`, `placeRead` | 0 |

`@multibit/sdk` is about 33.7 KB (gzip) and has none of the story player. `@multibit/sdk/story` adds 3.1 KB, and loads the player, 72 KB, with the first
story that plays. The pictures and sounds of a story come on top. Those that MultiBit keeps are fetched through the API.

### Without a bundler

Copy `story.global.js`, `mb-timeline-player.js` and `THIRD-PARTY-NOTICES.md` from `dist` next to `multibit.global.js`, all from the same build:

```html
<script src="./lib/multibit.global.js"></script>
<script src="./lib/story.global.js"></script>
```

Then call `MultiBitStory.playStory(save, story, { mount })`. The player file has to be in the same folder as `story.global.js`, under its own name: it is
loaded from there with the first story. When that folder is on another host, the host has to allow your page (`Access-Control-Allow-Origin`).

[`examples/story`](../../examples/story/README.md) is a page that does this and writes down what each call gave.

### Limits of stories

- **A story that plays on every visit gives nothing.** Only one that is `once`, or that was given by an action or a choice, is recorded. The choices of
  any other give nothing, and one that leads to a place does not take the player there. A choice of a next story still shows it. The player sees no
  difference, so look at `ungranted` of the outcome, and tell the designer.
- **No trip and no gifts on a repeat.** When the player has finished a story, playing it again shows it, and no more.
- A trip needs a way: see `travelTo` in [Travel](#travel). Connect the places in the game, or the player stays, with a `travel.reason`.
- A story that repeats for ever ends only by `signal`.
- One arrival marker for each place.
- After 12 stories in a row that went on by themselves `playStory` stops, as they could go round in a circle.

## Remembering the page's own data

Some things only your page knows: where the player stands, how much air is left, which hints were shown. Two calls keep them with the save:

```ts
setInterval(() => {
  save.saveClientData({ air, hints });
  save.savePosition({ x, y });          // a spot in `save.place`, as for `drop`; in a 2D game pixels of the scene
}, 1000);
```

After loading they are in `save.clientData` and `save.position`.

- **Call them about once a second,** not in each frame. The SDK sends the newest at most every 5 seconds, only what changed, and once more
  when the page is hidden or closed. Do not write code of your own for that.
- They return nothing and are no actions: nothing waits for them, `save.pending` does not count them, and no error tells that one did not get
  through. The SDK tries again by itself. A mistake in the call throws `precondition` at once.
- What was never sent is lost: at most about a second of play. It is more when the page closes while the player is offline, and about 5 seconds when
  the browser is killed or crashes, as the page is not told then.
- `save.position` is undefined when nothing was saved, or when the player is in another place now, as after a defeat. Start at 0, 0 of the place then.
- **Check `save.clientData`:** it can come from an older version of your page, and a player can change it. Treat it as untrusted text when you draw it, and
  never let it decide what the player owns: that is what the game's own resources are for.
- Client data is any JSON of up to 16,384 bytes and 32 levels. `NaN` and `Infinity` are refused, as they would come back as `null`, and so is
  half a character: `name.slice(0, 4)` can cut an emoji in two. Cut with `[...name].slice(0, 4).join('')`.
- With two tabs on one save the last one to save wins.
- `client.saves.load(save.id)` waits up to 3 seconds for what the open save still has to send, so the new one has it.
- After an error of kind `auth` open the save with `client.saves.latestOrNew()`, not with `load(save.id)`: `load` first sends the last values, and with
  a token that the server has refused they are lost.
- A new save, also after `reset`, has neither.
- A server that is older than this feature keeps neither, and nothing tells: both are undefined after a reload.

**Data of one item.** What your page draws of a single thing, such as the colour of a lamp or the seed of a plant, goes with that item:

```ts
save.saveItemClientData(lamp, { colour: '#ffcc00', on: true });   // the whole value each time; null forgets it
const { colour = 'white' } = (lamp.clientData ?? {}) as { colour?: string };
```

- It is `clientData` on the item, wherever you get the item from, `save.peek` included. It is frozen: make a new value to change it.
- It stays with the item when that is dropped, moved, carried, worn or put in a chest, and goes when the item is used up.
- **Only for what does not stack.** A stack is many things with one id, so for one the call throws `precondition`. In the game's editor that is "unique".
- Up to 2,048 bytes and 8 levels for each item, else it throws. The other rules above hold here too: how often it is sent, page hide, checking what you read.
- For how it looks only. The game never reads it, so no action can ask for it. Where a thing stands is `placement` (see `save.move`): do not repeat it.
- When the game refuses a value after all, `item.clientData` is what it was before, and `change` tells.
- An older server keeps none, and nothing tells.

## 3D

In a 3D game (`save.is3d`) places and what stands in them are in metres, with a height. MultiBit's z points up; Three.js has y up. Never
convert by hand: `@multibit/sdk/coords` does it, in both directions. It is a file of its own that needs neither Three.js nor the rest of
the SDK.

```ts
import { fromThree, toThree } from '@multibit/sdk/coords';

const layout = await save.layout();                        // every place, with where it is; one read for as long as the save is open
const here = () => layout.find(p => p.id === save.place?.id);   // look it up at each use: a trip changes it

function draw() {                                          // at the start, on 'change', and after an arrival
  const place = here();
  if (!place) return;                                      // newer than `layout`: open the save again, see below
  for (const item of save.inventory.list('place')) {
    if (!item.placement) continue;                         // it lies here, but nowhere in particular: see below
    const { x, y, z, rotationY } = toThree(item.placement, place);
    const mesh = meshOf(item);
    mesh.position.set(x, y, z);
    mesh.rotation.y = rotationY;
    mesh.scale.setScalar(item.placement.scale);
  }
}

function putDown(item: Item<typeof contract>, hit: { point: Vector3 }) {      // from the bag
  const place = here();
  if (place) void save.drop(item, { at: fromThree({ ...hit.point, rotationY: player.rotation.y }, place) });
}
function push(item: Item<typeof contract>, hit: { point: Vector3 }) {         // it stands here already, and keeps its turn
  const place = here();
  if (place && item.canMove) void save.move(item, fromThree(hit.point, place));
}
```

(`meshOf` and `player` are yours; `Item` is a type of the SDK, `Vector3` one of Three.js. `void` is for a page with
[`optimistic`](#showing-results-at-once), which a 3D game will want; without it, `await` the call and catch its error.)

- **Always convert with the place that `save.place` is**, found by its `id`. A spot in `drop` and `move` is relative to that place, as
  `placement` is. The frame of a room that the player only sees, or has walked into without the game knowing, puts the thing metres
  away. Do not look a place up by `key`: two places can be the same location, and one that is newer than the contract has no key.
- **A place can be missing from `layout`:** one that the designer added after it was read, as it is read once for as long as the save is
  open. Then `toThree` and `fromThree` throw when they are given `undefined` for it, and do not compile with what may be undefined. Draw
  and drop nothing there. When `save.pending` is 0, open the save again with `client.saves.load(save.id)`, and use the new one from then
  on: its listeners, its `layout()`, its items. Do that once for a place, not in a loop.
- **Never pass a vector or the result of `toThree` as a spot.** `save.move(item, hit.point)` is wrong: height and y would be swapped. TypeScript
  refuses a `Vector3` there, but not other objects with x, y and z. `fromThree` makes the spot.
- **Units.** `yaw` is always degrees, and positive turns +x toward +y. `rotationY` is always radians, for `rotation.y`. The
  `rotation.y` of a camera, or of anything turned by `lookAt` or a quaternion, is its whole turn only with
  `rotation.order = 'YXZ'`. `placement.mirror` is a negative `scale.x`.
- **A group for each place** works too: put it at `toThree({ x: 0, y: 0 }, place)` with its `rotationY`, and add things to it with
  `toThree(item.placement)`, without a place.
- **`layout`** gives `origin`, `yaw` and, when the designer set one, `size` of each place. The box of a room is
  `new BoxGeometry(size.x, size.z, size.y)`, with its middle `size.z / 2` above the origin, and it turns with the place: `rotation.y` is the
  `rotationY` of `toThree({ x: 0, y: 0 }, place)`. When all your places are at 0, 0, 0, the designer has not set them. `layout()` throws a `BackendError` when it cannot be read, and the next call tries again.
- **Other rooms** come from `save.peek(place)` with an entry of `layout`. Its `items` have a `placement` too: convert those with the frame of *their* place,
  which is that entry. Have them read ahead with `places: within(30)`, and draw them on `placeRead` as well as on `change`.

**Something without a `placement` needs a spot.** A reward that the game puts at the place, or a `drop` without `at`, lies there
without a position, and is lost to the player if the page only draws what has one. Show it in a list with a Pick up button, or give it a spot, for example next
to the player: `save.move(item, spot)`. Nearly all of these have `canMove`, also what should not be drawn, such as a quest or a token. So
`canMove` does not mean "draw this": go by the `key`. Once it has a spot, only what the game lets the player drag can be moved again.

| Call | What it does |
|---|---|
| `drop(item, { quantity, at })` | From the bag to the spot. It is always a thing of its own there: three drops of one stack are three things. Without a `yaw` it is not turned. Without `at` it has no position, and joins others like it that have none. |
| `move(item, at)` | To another spot at the same place, all of the stack. Without a `yaw` it keeps its turn. For what has `canMove`; else `not_movable`. |
| `unplace(item)` | Takes the position away. It stays at the place. |

- A spot needs `x` and `y`; `z` is 0 when left out. The SDK rounds it to millimetres, and a turn under half a degree is none. The game does not check how
  far away a spot is, or whether something is in the way: that is up to your page.
- To move something the player may pick up but not push, `pickUp` it and `drop` it with `at`.
- The result of `move` and `unplace` has no `changes`: read the new `placement` from `save`.
- **A `drop` is not safe to make again** after a lost answer (`unconfirmed`): two things could lie there. `move` and `unplace` are, as they say how it
  should be. In rare cases one that was held up in the network arrives late and undoes a later one; the page shows that when the save is next read.
- Keep meshes by `id`, and remove those that are not listed any more or have no `placement` now, as after `unplace`. The id of something that is gone can come back for another thing.
- Make no call per frame: move the mesh while the player drags it, and call `move` once when it is let go.
- In a 2D game `move`, `unplace` and a `drop` with `at` throw `precondition`, and `layout()` is empty. `placement` is there as well, in pixels of the
  scene, with `z` 0.

### Walking from place to place

The player walks through a door on your screen, and the game has to know: what is dropped lies in `save.place`. `trackPlaces` tells which place the
player is in, and `save.enterPlace` tells the game. Both work from the `size` that the designer gave each place.

```ts
import { createClient, type Spot } from '@multibit/sdk';
import { fromThree, toThree } from '@multibit/sdk/coords';
import { trackPlaces, within } from '@multibit/sdk/walk';

const client = createClient({ contract, optimistic: true, places: within(30) });
await client.players.guest();
const save = await client.saves.latestOrNew();
const layout = await save.layout();
const here = () => layout.find(p => p.id === save.place?.id);

const walk = trackPlaces(layout, save.place);
const spots = new Map<string, Spot>();                       // where the player stood last, by place
const kept = save.clientData as { air?: unknown } | undefined;  // can be from an older version of the page: check it
let air = typeof kept?.air === 'number' ? kept.air : 90;

function putPlayer() {                                        // after loading, and when the game moved the player
  const place = here();
  if (!place) return;
  const { x, y, z, rotationY } = toThree(spots.get(place.id) ?? save.position ?? { x: 0, y: 0 }, place);
  player.position.set(x, y, z);
  player.rotation.y = rotationY;
  walk.reset(place);
}

function drawRooms() {                                        // every room that is loaded, in the world
  for (const place of layout)
    for (const item of save.peek(place)?.items ?? [])
      if (item.placement) scene.put(item, toThree(item.placement, place));
}

save.on('change', drawRooms);
save.on('placeRead', drawRooms);
save.on('rollback', ({ reason }) => hud.say(reason.message));

function frame(seconds: number) {                             // no request in here, but for a new place
  movePlayer(Math.min(seconds, 0.1));                         // a long pause must not carry the player through a room
  air = Math.max(0, air - seconds * leak);
  const entered = walk.step(player.position);                 // where the feet are, not the camera
  if (entered) void save.enterPlace(entered);                 // things dropped on the next line lie in the new place
  // The game has the last word on where the player is: after a trip, a defeat or a refused step. Look here and not in a
  // listener: when the last call that waits is over, nothing need have changed, and then no listener is told.
  else if (save.pending === 0 && walk.place?.id !== save.place?.id) putPlayer();
}

setInterval(() => {                                           // once a second; the SDK decides what is sent, also at page hide
  save.saveClientData({ air });                               // first: it does not depend on the place
  const place = here();
  if (!place || walk.place?.id !== place.id) return;          // the game does not have the player there yet
  const spot = fromThree({ ...player.position, rotationY: player.rotation.y }, place);
  spots.set(place.id, spot);
  save.savePosition(spot);
}, 1000);

putPlayer();
drawRooms();
```

(`player`, `scene`, `hud`, `movePlayer` and `leak` are yours.)

**What `enterPlace` shows at once,** with `optimistic`:

| What is known of the new place | `save.place` on the next line |
|---|---|
| It was read ahead, or visited | The new place with its things |
| Its map was entered before and read since, its things were not | The new place, without things until the answer |
| Its map was never entered, or was entered just now | Still the old place. `await` the call before you use a spot in the new one |

After the first arrival on a map the SDK reads it in the background. `await save.whenPrefetched()` waits for that.

- **The game refuses a way that does not exist:** the call is `failed` with `place_not_connected` when the designer did not connect the two places, and
  `place_not_found` when it is gone. The page shows the old place again, and what was dropped in the new one is taken back. `place_changed` means that
  the player was somewhere else by its turn, as after a trip or a defeat.
- After a refusal, keep that way closed for a while, with a wall or a pause: a player who holds the key against it sends a request each time.
- **Compare `save.place` with `walk.place` in the loop,** as `frame` does, and not only in a listener. When a step is refused while other calls
  wait, or was not accepted because too many wait, no listener need be told at the moment the last call is over.
- **During a story** stop the loop, or at least the calls in it. When a choice of the story led to another place, give the player its spot:

  ```ts
  function arrive(travel: NonNullable<StoryOutcome<typeof contract>['travel']>) {   // when it has no `reason`
    const place = here();
    if (!place) return;                                // newer than `layout`: open the save again
    const spot = travel.spot ?? { x: 0, y: 0 };
    spots.set(place.id, spot);
    putPlayer();                                       // as above: it converts the spot, and calls `walk.reset(place)`
    save.savePosition(spot);
  }
  ```

  Call it with the `travel` of the outcome, when that has no `reason`. (`StoryOutcome` is a type of `@multibit/sdk/story`.)
- Being there already is `awarded`, without a `place` in the result. Steps are sent in order and none is skipped, so walking on before an answer works.
- A beaten player wakes with the next `enterPlace`. It can be for the place they are in: `save.enterPlace(here())` after a defeat plays its
  arrival, and the result has `place`. Without it they wake when they walk on.
- `enterPlace` also takes a key, when no other place has it. `layout()` must have been read.

`trackPlaces(layout, save.place)`:

- Call `walk.step(player.position)` in each frame, with where the feet are, not the camera, which is at the height of the eyes. The same point goes to
  `savePosition`. It gives a place only in the frame the player enters it. After the game has moved the player, call `walk.reset(save.place)`.
- Always pass `save.place` as the start. Without it the first step looks at the places of all maps, and maps can overlap in their numbers.
- A place is entered 0.25 m behind its walls (the third argument changes that, in x and y only). The smallest place wins: a cabin in a hall. In a gap
  the last place stays.
- Feet up to 0.1 m below a floor enter that room, and up to 0.25 m below it they stay in it; the room below ends there. Ground that is uneven by
  more than that counts as outside.
- Places on another map and places without a size are never entered this way: call `enterPlace` yourself.
- Limit the time step (0.1 s), or a fast player jumps over a thin place.

A position in a place that the game has not confirmed yet is sent when it has.

**For the designer of the game:** a world one walks through without a break is one map. Give every place a size and connect every place one can walk
into. Where four rooms meet, a diagonal step goes straight into the opposite one: connect it or put a wall there. No foe starts a fight by itself when
the player walks in, so give each foe an `Attack` action.

### A 3D client in short

**No request at all** for what happens in each frame:

- looking around: draw `save.inventory.list('place')` with `toThree(item.placement, place)`
- walking: `walk.step(player.position)`
- breathing: the page counts the air down itself, up to `save.player?.stats?.air?.max`
- opening a chest: `save.inventory.contents(chest)`
- finding where the player arrives: `save.arrivalSpot()`

One request for each thing the player does, also for a choice in a story, a few on entering a place, and for position and page data at most one every 5 seconds, only when
something changed.

**A story** goes over the canvas, in an element of its own: stop your loop, `await playStory(save, story, { mount })`, and after its `travel` put the player
at the `spot`. See [Stories](#stories).

**A story flag is a token.** Let the action give one, and ask `save.inventory.count('radioWorking') > 0`. It is on the server, so a reload has it. Do
not keep flags that decide something in client data: a player can change that.

[`examples/slice3d`](../../examples/slice3d/slice.mjs) plays a small game from start to reload against a running engine, without a screen, and counts
the requests. When the game has them it also plays stories, with the core calls. It needs a game with the content that is named at its top.

## Errors

A refusal (not enough gold, on cooldown, server says no) is a normal result: `status: 'failed'`. Calls throw a
`BackendError` only when the call itself went wrong. Branch on `kind`:

| `kind` | Meaning |
|---|---|
| `unreachable` | No answer, half an answer, or none within 30 seconds. |
| `auth` | Not signed in. Call `players.guest()`, or ask a player with an email to sign in again. |
| `rejected` | The server refused something other than an action, such as opening a save. With `optimistic` also a save that stayed busy (`code: 'SaveBusy'`). |
| `not-found` | No such game or save. |
| `server` | The server failed. |
| `invalid-response` | The answer was not what the SDK expects. |
| `precondition` | A mistake in the calling code: unknown action, bad quantity, a save that is no longer open. |

**When the error has the `code` `unconfirmed`, it is not known whether the call happened:** its answer was lost
(`unreachable`, `server`, `invalid-response`; also when it could not be sent at all, which the SDK cannot tell apart), or the server failed while it moved a thing or changed a slot. The save has been read again, or is before
its next use, so draw and look there first.

- **These could happen twice, so do not make them again by yourself:** `run`, `travel`, `pickUp`, `drop`, `put`, `take`, `endTurn` and
  `foeTurn`. A `run` could be paid twice, a `pickUp` of 2 could move 4, and a `drop` could leave two things at the spot.
- **These are safe to make again:** `enterPlace`, `travelTo`, `equip`, `unequip`, `move`, `unplace`, `beginStory`, `chooseStory`, `markStorySeen`, `catchUp`, and `collect` for as long as the process is in `save.processes`. So go on
  collecting what is due.

An `unreachable`, `server` or `invalid-response` without that code comes from signing in or opening a save, or from reading the save before
a call was sent. That can be tried again.

## Not in this version

A map to click on (`travelTo` goes to a place that your page names, but nothing lists the places of a 2D game), more than one arrival marker for a place,
dressing other characters than the player's, sounds and music outside stories, sign-in with a password or a social account, merging a guest's saves into an existing account, and live updates from the server.

`@multibit/sdk/rules` exports the pure rule functions behind `run` and `available`, for tools and tests.
