# Building a front end on @multibit/sdk

For AI coding agents. The README has the full example and the table of calls.

- The server owns the rules. Never compute prices, rewards, odds or timers yourself, and never change
  inventory in the UI before a call has answered. A game that must react at once (3D, drag and drop) uses
  `createClient({ contract, optimistic: true })`; the SDK then shows the expected result. Never predict anything yourself.
- Take every name from the contract file. Do not invent action or resource keys, and do not edit the file:
  regenerate it with `npx --no-install multibit contract <gameId> --out <file>`. If it warns about places it could not
  read, tell the user; never ask for a token in chat, they can set `MULTIBIT_TOKEN` themselves.
- Start with `await client.players.guest()` and then `await client.saves.latestOrNew()`.
- Sign-in by email, only when the user asks for it: draw a form, call `players.requestEmailCode(email)`, then
  `players.signInWithCode(email, code)` (false means a wrong or expired code), then open the save again. Call
  `players.guest()` first so a new address keeps the guest's saves. An address that already has an account signs
  that account in and leaves the guest's saves behind: warn the player. Never store the email or code yourself.
- `save.run` and `save.collect` return `status: 'failed'` with a `reason` for a refusal. Show
  `reason.message`. They throw a `BackendError` only when the call itself failed.
- Draw from `save` after every call, or from `save.on('change', draw)`, which is told once per answer. It is not told of time passing
  or of refusals.
- With `optimistic`: draw from `save` in `save.on('change', ...)`, and show `reason.message` in `save.on('rollback', ...)`. Keep scene objects by item id
  and move them over with `renamed` from the `change` listener. What an action gives is not shown early: `await` it before using it.
  See "Showing results at once" in the README.
- A reason or error with code `unconfirmed` means nobody knows whether the call happened: its answer was lost, or it could not be sent, also without
  `optimistic`. Show its message and draw `save`, which is read again. Never repeat `run`, `travel`, `pickUp`, `drop`, `put`, `take`, `endTurn` or
  `foeTurn` automatically: they could happen twice. `enterPlace`, `travelTo`, `beginStory`, `chooseStory`, `markStorySeen`, `equip`, `unequip`, `move`, `unplace` and `catchUp` can be repeated, and `collect` while the process is in `save.processes`.
- While `save.processes` is not empty, draw every second. Collect a process with `due && !needsCollect` at once,
  and give the player a button when `due && needsCollect`.
- To move the player, draw a button for each entry of `save.navs()` and call `save.travel(entry)`; for walking in 3D see below. Never make up a
  destination. When the result has `place`, draw the whole screen again: the place and its items are new.
- Places load when the player arrives. Leave `places` in `createClient` at its default unless the user wants places read
  ahead; then use `'neighbors'`, in 3D `within(30)` of `@multibit/sdk/walk`, and `'all'` only for a small game. `save.peek(place)` can be undefined: handle that.
- Stories: play them with `playStory(save, story, { mount })` of `@multibit/sdk/story`. Never write a story player of your own, show the text of `doc`, or make
  buttons for choices, unless the user asks for a page that draws stories itself. Copy the example of "Stories" in the README.
  - Which: after opening a save and after each arrival `save.openStories()`, then those of `save.stories()` without the ones that are `once` and `seen`; after an
    action `result.stories`. Never one twice in a row: a story can be in two of these lists. Never `await` one with `loops`: end it with `signal`. `loops` is
    undefined for one that was not read yet: then look at `(await save.storyDocument(s))?.meta.loopMode`, 1 is for ever.
  - Give `mount` a size, hide it when nothing plays, and pause the game meanwhile: no `enterPlace` and no other calls.
  - After an outcome with `travel` and no `travel.reason`: put the player at `travel.spot`, `save.savePosition(spot)`, and `walk.reset(save.place)` where
    `trackPlaces` is used. `playStory` made the trip already: do not call `travelTo`. With a `reason` show its message; the player did not move.
  - Pass `onChoiceFailed: reason => ...` and show its message: the player can try again, and cannot skip a choice. Other failures end the story with `error`.
    Taking `mount` off the page ends it as `aborted` with `reason.code` `mount_removed`: abort `signal` yourself when a component unmounts.
  - `changes` of the outcome also has each story that the player got: leave out the keys in `contract.stories`. `travel.stories` are in `openStories()` too.
  - Do not call `beginStory`, `chooseStory` or `markStorySeen` beside `playStory`. Only for a page that draws stories itself, and then in this order: `storyDocument`,
    `beginStory` before the first picture (else the choices of a `once` story give nothing), then `chooseStory` when `storyHasChoices(doc)`, else `markStorySeen` at
    the end, and `travelTo` when the result has it and no `replay`, or has `resent`.
  - A story that plays on every visit gives nothing by its choices, and a repeat neither. That is a rule of the game: do not make up for it, tell the user.
    `ungranted` of the outcome lists such choices. `seen` stays false for ever for a story that plays on every visit.
  - The arrival marker is one item of the game in each place that a story leads to. Pass its key as `arrivalMarker` to `createClient` only when the contract has it.
    Do not draw it or offer it to the player. When there is none, choose a spot, and tell the user how to add one.
- Without `optimistic`, disable buttons while a call is running. The same action twice at once is refused (`in_progress`), so for a stream of
  events keep a list and send one `save.run` at a time; `quantity` cannot batch them (it is capped by what the target holds).
- After a `failed` result with code `nothing_done`, call `save.catchUp()` and draw: the page's numbers were stale.
- The same after a move the server refused (such as `none_left`: another tab took it). With `optimistic` the save has been read again already.
- Show prices and rewards from the contract's `inputs` and `outputs`, not from numbers typed into the code.
- A game without a bundler: see `docs/static-site-guide.md` in the repository (one script file, a JSON contract; three more files for stories).
- Read `save.inventory.list('place')` as well as the bag: actions can leave things at the place.
- For each `inventory.list('place')` item with `canPickUp`, draw a Pick up button (`save.pickUp(item)`); `save.drop(item)` for bag items
  with `canDrop`. Many games leave a needed tool lying at the start place: without the button the player can get stuck.
- For each item with `chest` (at the place or in the bag), draw `save.inventory.contents(item)` with a Take button (`save.take(it)`) on what
  has `canTake`, and a Put button (`save.put(it, chest)`) on bag items with `canPut`. When the contract has an `Open` action on that chest, run it
  first and show the contents after `awarded`. Something in a chest must be taken before `save.run` can use it.
- When `save.slots()` is not empty, draw each slot with what is `worn` (button: `save.unequip(it)`) and what `fits` (button: `save.equip(it)`).
  A full slot is not swapped: `await save.unequip(old)`, then `save.equip(item)`. Never add up bonuses yourself: read `max` in
  `save.player.stats` after the call. The result of an equip has no `changes`. Show `reason.message` for any code, also an unknown one.
- In a 3D game (`save.is3d`, or `is3d` in the contract) follow "3D" in the README:
  - Draw from `item.placement`, and never convert by hand: use `toThree` and `fromThree` of `@multibit/sdk/coords`, always with the frame of
    `save.place`. Find that by `id` at each use: `layout.find(p => p.id === save.place?.id)`, with `layout` from `await save.layout()`.
    Check that it was found: a place added since is not in there until the save is opened again (`client.saves.load(save.id)`), and an undefined place throws.
  - Always give `save.drop` a spot: `{ at }`. Something at the place without a `placement` needs one: `save.move(item, at)` when it has `canMove`, or show it in a
    list. `canMove` does not mean that it should be drawn: a quest or a token can have it.
  - Make no call per frame. Move the mesh while the player drags it, and call `save.move` once at the end.
  - Walking: use `trackPlaces(layout, save.place)` of `@multibit/sdk/walk`; never test volumes by hand. Call `walk.step(feet)` in each frame and
    `save.enterPlace(place)` only when it gives a place. Copy the loop of "Walking from place to place" in the README.
  - In the loop: when `save.pending === 0` and `walk.place?.id !== save.place?.id`, put the player at `save.place` and call `walk.reset`. Not only in a listener.
  - Once a second, not per frame: `save.saveClientData(...)` first, then `save.savePosition(fromThree(..., place))` when `walk.place` is `save.place`. After loading start at
    `save.position ?? { x: 0, y: 0 }`. Write no `pagehide` or `visibilitychange` code: the SDK sends the last values.
  - Draw rooms that were read ahead on `placeRead`, from `save.peek(place)` with the frame of that place.
- For data of the page that must survive a reload (air, hints, settings) use `save.saveClientData(data)`, up to 16 KB of JSON, and check `save.clientData`
  after loading. Not for what the player owns or has achieved: that belongs in the game. Never cut text with `slice` before saving it, as half an emoji is refused.
- For how one item looks (colour, seed, on or off) use `save.saveItemClientData(item, data)`, up to 2 KB, and read `item.clientData`, which is frozen. It throws
  for an item that stacks. Do not repeat the position or turn in it, and never let it decide what the player can do.
- For a number the page counts down itself, such as air, follow "A countdown of your own" in the README.
- The SDK sends one call at a time, in order, so a "take all" button can start every `take` at once. `await` a call only when the next one
  needs what it brings, and catch the errors of each. Show all of `changes`: a move can set off a reward.
  `at: 'place'` is not always the current place. With `changesUnknown` it happened, but nobody knows what it brought: draw `save`.
- Not available: a list of the places of a 2D game for a map, equipping companions, sounds outside stories, more than one arrival marker for a place, password or social sign-in. Do not fake them; tell the user.
- Develop on `http://localhost:5173`. Other addresses are blocked by the API until the server allows them.
