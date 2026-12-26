# Building a front end on @multibit/sdk

For AI coding agents. The README has the full example and the table of calls.

- The server owns the rules. Never compute prices, rewards, odds or timers yourself, and never change
  inventory in the UI before a call has answered.
- Take every name from the contract file. Do not invent action or resource keys, and do not edit the file:
  regenerate it with `npx --no-install multibit contract <gameId> --out <file>`.
- Start with `await client.players.guest()` and then `await client.saves.latestOrNew()`.
- `save.run` and `save.collect` return `status: 'failed'` with a `reason` for a refusal. Show
  `reason.message`. They throw a `BackendError` only when the call itself failed.
- Draw from `save` after every call. It has no events.
- While `save.processes` is not empty, draw every second. Collect a process with `due && !needsCollect` at once,
  and give the player a button when `due && needsCollect`.
- To move the player, draw a button for each entry of `save.navs()` and call `save.travel(entry)`. Never make up a
  destination. When the result has `place`, draw the whole screen again: the place and its items are new.
- Disable buttons while a call is running.
- Read `save.inventory.list('place')` as well as the bag: actions can leave things at the place.
- Not available: travel by map, pickup and drop, playing stories (`result.stories` has their names), sounds, e-mail accounts. Do not fake them; tell the user.
- Develop on `http://localhost:5173`. Other addresses are blocked by the API until the server allows them.
